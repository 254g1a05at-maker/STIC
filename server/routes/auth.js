const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { db } = require('../db');
const {
  OFFICIAL_ROLES,
  generateToken,
  hashPassword,
  comparePassword,
  requireAuth,
  getRolePermissions
} = require('../auth');
const { upload, saveUploadedFile } = require('../upload');
const { logActivity, logAudit } = require('../activity');

// GET /api/auth/roles (Return the exact 8 official roles and their metadata)
router.get('/roles', (req, res) => {
  const roles = OFFICIAL_ROLES.map(r => ({
    role: r.role,
    title: r.full_name,
    email: r.email,
    description: r.description,
    is_representative: r.isRepresentative,
    defaultPassword: r.defaultPassword
  }));
  return res.json({ success: true, roles });
});

// POST /api/auth/login
// MEMBER LOGIN — 8 AVAILABLE ROLES
// The member selects their role from dropdown and enters their personal password.
// The selected role and password are checked together.
// Selecting one role with another role's password will fail.
router.post('/login', async (req, res) => {
  const { role, username, password } = req.body;
  const targetRole = (role || username || '').trim();

  if (!targetRole) {
    return res.status(400).json({
      success: false,
      message: 'Please select your role from the 8 available roles.'
    });
  }

  if (!password) {
    return res.status(400).json({
      success: false,
      message: 'Please enter your personal password.'
    });
  }

  // Look up user specifically by role or username
  const user = await db.prepare('SELECT * FROM users WHERE role = ? OR username = ?').get(targetRole, targetRole);

  if (!user) {
    return res.status(401).json({
      success: false,
      message: `Account for role "${targetRole}" is not recognized or not initialized.`
    });
  }

  // Check the selected role and password TOGETHER
  const isValid = comparePassword(password, user.password_hash);
  if (!isValid) {
    return res.status(401).json({
      success: false,
      message: `Invalid password for role "${user.role}". Each role has its own independent password.`
    });
  }

  const permissions = await getRolePermissions(user.role, db);
  const token = generateToken(user);
  logAudit(user.id, 'LOGIN', 'user', user.id, `Role [${user.role}] logged in successfully.`);

  const isWebsiteHandler = user.role === 'STIC Website Handler';

  return res.json({
    success: true,
    message: 'Login successful.',
    token,
    user: {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      avatar_url: user.avatar_url || (user.role === 'HOD' ? '/hod_salute.png' : null),
      is_website_handler: isWebsiteHandler,
      is_representative: !isWebsiteHandler,
      permissions
    }
  });
});

// ==========================================================
// FORGOT PASSWORD VIA @srit.ac.in 6-DIGIT VERIFICATION CODE
// ==========================================================
function isValidSritEmail(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  return /^[a-z0-9._%+-]+@srit\.ac\.in$/i.test(email);
}

async function sendResetOtpViaWebhook({ to, code, role }) {
  const webhookUrl = String(process.env.EMAIL_WEBHOOK_URL || '').trim();
  if (!webhookUrl) {
    const err = new Error('Email verification service is not configured yet by the administrator (EMAIL_WEBHOOK_URL missing).');
    err.status = 503;
    throw err;
  }

  const secret = String(process.env.EMAIL_WEBHOOK_SECRET || '').trim();
  const payload = {
    to,
    code,
    role,
    expiresMinutes: 10,
    subject: `CSE - STIC Portal: Your 6-Digit Password Reset Code (${code})`,
    appName: 'CSE - STIC Portal (SRIT)',
    ...(secret ? { secret } : {})
  };

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'STIC-Portal/1.0'
    },
    redirect: 'follow',
    body: JSON.stringify(payload)
  });

  const text = await res.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {}

  const looksLikeHtmlLogin = /<html|<!doctype|accounts\.google\.com/i.test(text);
  if (!res.ok || !parsed || parsed.ok === false || parsed.success === false) {
    console.error('[FORGOT PASSWORD EMAIL ERROR]', res.status, text.slice(0, 350));
    if (looksLikeHtmlLogin) {
      throw new Error('Google Apps Script returned a login page instead of sending email. Ensure Web app access is set to "Anyone" and use the /exec URL.');
    }
    throw new Error(parsed?.message || parsed?.error || 'Could not deliver verification email. Please check EMAIL_WEBHOOK_URL deployment.');
  }
}

// POST /api/auth/forgot-password/send-code
router.post('/forgot-password/send-code', async (req, res) => {
  try {
    const role = String(req.body?.role || '').trim();
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();

    if (!role) {
      return res.status(400).json({ success: false, message: 'Please select your role first.' });
    }

    if (!isValidSritEmail(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Only official SRIT college emails ending with @srit.ac.in are allowed.'
      });
    }

    const user = await db.prepare('SELECT id, username, role FROM users WHERE role = ? OR username = ?').get(role, role);
    if (!user) {
      return res.status(404).json({ success: false, message: `Selected role "${role}" was not found.` });
    }

    const now = Date.now();
    const recent = await db.prepare(`
      SELECT id, created_at_ms FROM password_reset_codes
      WHERE role = ? AND email = ? AND used = 0
      ORDER BY id DESC LIMIT 1
    `).get(user.role, cleanEmail);

    if (recent && now - Number(recent.created_at_ms) < 30 * 1000) {
      const waitSec = Math.ceil((30 * 1000 - (now - Number(recent.created_at_ms))) / 1000);
      return res.status(429).json({
        success: false,
        message: `Please wait ${waitSec}s before requesting another 6-digit code.`
      });
    }

    await db.prepare('UPDATE password_reset_codes SET used = 1 WHERE role = ? AND email = ? AND used = 0')
      .run(user.role, cleanEmail);

    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAtMs = now + 10 * 60 * 1000;

    const inserted = await db.prepare(`
      INSERT INTO password_reset_codes (role, email, code, expires_at_ms, created_at_ms, attempts, used)
      VALUES (?, ?, ?, ?, ?, 0, 0)
    `).run(user.role, cleanEmail, code, expiresAtMs, now);

    try {
      await sendResetOtpViaWebhook({ to: cleanEmail, code, role: user.role });
    } catch (emailErr) {
      await db.prepare('UPDATE password_reset_codes SET used = 1 WHERE id = ?').run(inserted.lastInsertRowid);
      return res.status(emailErr.status || 502).json({
        success: false,
        message: emailErr.message
      });
    }

    return res.json({
      success: true,
      message: `A 6-digit verification code has been sent to ${cleanEmail}. It expires in 10 minutes.`
    });
  } catch (err) {
    console.error('[FORGOT PASSWORD SEND ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to send verification code.' });
  }
});

// POST /api/auth/forgot-password/verify-code
router.post('/forgot-password/verify-code', async (req, res) => {
  try {
    const role = String(req.body?.role || '').trim();
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();

    if (!role || !isValidSritEmail(cleanEmail)) {
      return res.status(400).json({ success: false, message: 'Valid role and @srit.ac.in email are required.' });
    }
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ success: false, message: 'Please enter the exact 6-digit code sent to your email.' });
    }

    const record = await db.prepare(`
      SELECT * FROM password_reset_codes
      WHERE role = ? AND email = ? AND used = 0
      ORDER BY id DESC LIMIT 1
    `).get(role, cleanEmail);

    if (!record) {
      return res.status(400).json({ success: false, message: 'No active verification code found. Please request a new code.' });
    }
    if (Date.now() > Number(record.expires_at_ms)) {
      await db.prepare('UPDATE password_reset_codes SET used = 1 WHERE id = ?').run(record.id);
      return res.status(400).json({ success: false, message: 'Verification code has expired. Please request a new code.' });
    }
    if (Number(record.attempts) >= 5) {
      await db.prepare('UPDATE password_reset_codes SET used = 1 WHERE id = ?').run(record.id);
      return res.status(429).json({ success: false, message: 'Too many wrong attempts. Please request a new 6-digit code.' });
    }

    if (String(record.code) !== code) {
      await db.prepare('UPDATE password_reset_codes SET attempts = attempts + 1 WHERE id = ?').run(record.id);
      const remaining = Math.max(0, 4 - Number(record.attempts));
      return res.status(400).json({
        success: false,
        message: `Incorrect 6-digit code. ${remaining} attempt(s) remaining.`
      });
    }

    return res.json({
      success: true,
      verified: true,
      message: 'Code verified! Enter your new password below.'
    });
  } catch (err) {
    console.error('[FORGOT PASSWORD VERIFY ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to verify code.' });
  }
});

// POST /api/auth/forgot-password/reset
router.post('/forgot-password/reset', async (req, res) => {
  try {
    const role = String(req.body?.role || '').trim();
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '').trim();

    if (!role || !isValidSritEmail(cleanEmail)) {
      return res.status(400).json({ success: false, message: 'Valid role and @srit.ac.in email are required.' });
    }
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ success: false, message: 'Valid 6-digit verification code is required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters long.' });
    }

    const record = await db.prepare(`
      SELECT * FROM password_reset_codes
      WHERE role = ? AND email = ? AND used = 0
      ORDER BY id DESC LIMIT 1
    `).get(role, cleanEmail);

    if (!record || Date.now() > Number(record.expires_at_ms) || Number(record.attempts) >= 5) {
      return res.status(400).json({ success: false, message: 'Verification session expired. Please request a new 6-digit code.' });
    }
    if (String(record.code) !== code) {
      await db.prepare('UPDATE password_reset_codes SET attempts = attempts + 1 WHERE id = ?').run(record.id);
      return res.status(400).json({ success: false, message: 'Incorrect 6-digit verification code.' });
    }

    const user = await db.prepare('SELECT * FROM users WHERE role = ? OR username = ?').get(role, role);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Account not found.' });
    }

    const newHash = hashPassword(newPassword);
    await db.prepare('UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(newHash, user.id);
    await db.prepare('UPDATE password_reset_codes SET used = 1 WHERE id = ?').run(record.id);

    logAudit(user.id, 'FORGOT_PASSWORD_RESET', 'user', user.id, `Role [${user.role}] password reset via @srit.ac.in OTP (${cleanEmail})`);

    const permissions = await getRolePermissions(user.role, db);
    const token = generateToken(user);
    const isWebsiteHandler = user.role === 'STIC Website Handler';

    return res.json({
      success: true,
      message: 'Password updated successfully! Signing you in...',
      token,
      user: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
        avatar_url: user.avatar_url || (user.role === 'HOD' ? '/hod_salute.png' : null),
        is_website_handler: isWebsiteHandler,
        is_representative: !isWebsiteHandler,
        permissions
      }
    });
  } catch (err) {
    console.error('[FORGOT PASSWORD RESET ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to reset password.' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  const user = await db.prepare('SELECT id, username, full_name, email, role, avatar_url, created_at FROM users WHERE id = ?').get(req.user.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }

  const permissions = await getRolePermissions(user.role, db);
  const isWebsiteHandler = user.role === 'STIC Website Handler';

  return res.json({
    success: true,
    user: {
      ...user,
      avatar_url: user.avatar_url || (user.role === 'HOD' ? '/hod_salute.png' : null),
      is_website_handler: isWebsiteHandler,
      is_representative: !isWebsiteHandler,
      permissions
    }
  });
});

// POST /api/auth/change-credentials
router.post('/change-credentials', requireAuth, async (req, res) => {
  const { currentPassword, newUsername, newPassword, newEmail, newFullName } = req.body;

  if (!currentPassword) {
    return res.status(400).json({ success: false, message: 'Current password is required to make security changes.' });
  }

  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }

  if (!comparePassword(currentPassword, user.password_hash)) {
    return res.status(400).json({ success: false, message: 'Current password does not match.' });
  }

  let updatedUsername = user.username;
  let updatedPasswordHash = user.password_hash;
  let updatedFullName = newFullName && newFullName.trim() ? newFullName.trim() : user.full_name;
  let updatedEmail = newEmail && newEmail.trim() ? newEmail.trim() : user.email;

  if (newUsername && newUsername.trim() !== user.username) {
    const existing = await db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(newUsername.trim(), user.id);
    if (existing) {
      return res.status(400).json({ success: false, message: 'That username is already taken by another account.' });
    }
    updatedUsername = newUsername.trim();
  }

  if (newPassword && newPassword.trim()) {
    if (newPassword.trim().length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters long.' });
    }
    updatedPasswordHash = hashPassword(newPassword.trim());
  }

  let updatedAvatarUrl = req.body.avatar_url !== undefined ? req.body.avatar_url : user.avatar_url;

  await db.prepare(`
    UPDATE users 
    SET username = ?, full_name = ?, email = ?, password_hash = ?, avatar_url = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(updatedUsername, updatedFullName, updatedEmail, updatedPasswordHash, updatedAvatarUrl, user.id);

  logActivity(req, {
    department: 'Authentication & Security',
    action: 'Updated',
    change: `Updated credentials for role "${user.role}" (${updatedUsername})`,
    previous_value: { username: user.username, full_name: user.full_name, email: user.email },
    new_value: { username: updatedUsername, full_name: updatedFullName, email: updatedEmail }
  });

  const permissions = await getRolePermissions(user.role, db);
  const isWebsiteHandler = user.role === 'STIC Website Handler';

  const updatedUser = {
    id: user.id,
    username: updatedUsername,
    full_name: updatedFullName,
    email: updatedEmail,
    role: user.role,
    avatar_url: updatedAvatarUrl || (user.role === 'HOD' ? '/hod_salute.png' : null),
    is_website_handler: isWebsiteHandler,
    is_representative: !isWebsiteHandler,
    permissions
  };
  const newToken = generateToken(updatedUser);

  return res.json({
    success: true,
    message: 'Personal credentials updated successfully for your role.',
    token: newToken,
    user: updatedUser
  });
});

// POST /api/auth/profile-photo
// Allows ANY logged-in user / role to upload and set their personal Display Picture (DP)
router.post('/profile-photo', requireAuth, upload.single('avatar'), async (req, res) => {
  try {
    const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User account not found.' });
    }

    let newAvatarUrl = user.avatar_url;

    if (req.file) {
      newAvatarUrl = await saveUploadedFile(req.file, 'avatars');
    } else if (req.body.avatar_url !== undefined) {
      newAvatarUrl = req.body.avatar_url.trim() || null;
    } else if (req.body.remove === 'true' || req.body.remove === true) {
      newAvatarUrl = null;
    }

    await db.prepare('UPDATE users SET avatar_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(newAvatarUrl, user.id);

    // If there is a matching leadership position in club_members, also synchronize their member DP
    if (user.role) {
      try {
        await db.prepare('UPDATE club_members SET profile_photo = ?, updated_at = CURRENT_TIMESTAMP WHERE position = ?')
          .run(newAvatarUrl, user.role);
      } catch (err) {}
    }

    logActivity(req, {
      department: 'Authentication & Profile',
      action: 'Updated',
      change: `Updated profile display picture (DP) for role "${user.role}"`,
      previous_value: { avatar_url: user.avatar_url },
      new_value: { avatar_url: newAvatarUrl }
    });

    logAudit(user.id, 'UPDATE_DP', 'user', user.id, `Updated display picture (DP) for role ${user.role}`);

    const permissions = await getRolePermissions(user.role, db);
    const isWebsiteHandler = user.role === 'STIC Website Handler';

    const updatedUser = {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      avatar_url: newAvatarUrl || (user.role === 'HOD' ? '/hod_salute.png' : null),
      is_website_handler: isWebsiteHandler,
      is_representative: !isWebsiteHandler,
      permissions
    };

    const newToken = generateToken(updatedUser);

    return res.json({
      success: true,
      message: 'Display picture (DP) updated successfully!',
      avatar_url: newAvatarUrl,
      token: newToken,
      user: updatedUser
    });
  } catch (err) {
    console.error('Error updating profile photo:', err);
    return res.status(500).json({ success: false, message: 'Failed to update display picture: ' + err.message });
  }
});

// POST /api/auth/logout
router.post('/logout', requireAuth, (req, res) => {
  return res.json({ success: true, message: 'Logged out successfully.' });
});

module.exports = router;
