const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { PDFDocument } = require('pdf-lib');
const { db, clearDemoData, seedInitialDemoData } = require('../db');
const { requireAuth, checkPermission } = require('../auth');
const { logActivity } = require('../activity');
const { upload, saveUploadedFile, removeStoredFile } = require('../upload');

// GET /api/settings (get all club settings)
router.get('/', requireAuth, async (req, res) => {
  try {
    const rows = await db.prepare('SELECT key, value FROM club_settings').all();
    const settings = {};
    rows.forEach(r => {
      if (!/api_key|secret|token|password/i.test(r.key)) {
        settings[r.key] = r.value;
      }
    });

    // Count demo records
    const demoMembers = (await db.prepare('SELECT COUNT(*) as count FROM club_members WHERE is_demo = 1').get()).count;
    const demoPrograms = (await db.prepare('SELECT COUNT(*) as count FROM programs WHERE is_demo = 1').get()).count;
    const demoTransactions = (await db.prepare('SELECT COUNT(*) as count FROM transactions WHERE is_demo = 1').get()).count;
    const demoPhotos = (await db.prepare('SELECT COUNT(*) as count FROM photos WHERE is_demo = 1').get()).count;
    const demoSponsors = (await db.prepare('SELECT COUNT(*) as count FROM sponsors WHERE is_demo = 1').get()).count;

    const totalDemoCount = demoMembers + demoPrograms + demoTransactions + demoPhotos + demoSponsors;

    return res.json({
      success: true,
      data: {
        settings,
        demo_stats: {
          has_demo_data: totalDemoCount > 0,
          total_demo_records: totalDemoCount,
          members: demoMembers,
          programs: demoPrograms,
          transactions: demoTransactions,
          photos: demoPhotos,
          sponsors: demoSponsors
        }
      }
    });
  } catch (err) {
    console.error('[SETTINGS GET ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve settings.' });
  }
});

// PUT /api/settings (update club settings)
router.put('/', requireAuth, upload.single('club_logo'), async (req, res) => {
  try {
    const updates = req.body;
    const updateStmt = db.prepare(`
      INSERT INTO club_settings (key, value, updated_at)
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
    `);

    if (req.file) {
      const logoUrl = await saveUploadedFile(req.file, 'posters');
      await updateStmt.run('club_logo_url', logoUrl);
    }

    const allowedKeys = [
      'club_name', 'club_full_name', 'club_tagline', 'club_description',
      'college_name', 'club_email', 'club_phone', 'club_address',
      'academic_year', 'club_logo_url', 'gallery_dp_url', 'video_dp_url'
    ];

    for (const key of allowedKeys) {
      if (updates[key] !== undefined) {
        await updateStmt.run(key, updates[key]);
      }
    }

    logActivity(req, {
      department: 'Settings & Security',
      action: 'Updated',
      change: 'Updated club profile, contact information, and institutional branding',
      new_value: updates
    });

    const rows = await db.prepare('SELECT key, value FROM club_settings').all();
    const settings = {};
    rows.forEach(r => {
      if (!/api_key|secret|token|password/i.test(r.key)) {
        settings[r.key] = r.value;
      }
    });

    return res.json({
      success: true,
      message: 'Club settings updated successfully.',
      data: settings
    });
  } catch (err) {
    console.error('[SETTINGS UPDATE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to update settings.' });
  }
});

// GET /api/settings/permissions (retrieve STIC Website Handler configurable permissions)
router.get('/permissions', requireAuth, async (req, res) => {
  try {
    const { getRolePermissions, PERMISSION_DEFINITIONS } = require('../auth');
    const permissions = await getRolePermissions('STIC Website Handler', db);
    return res.json({
      success: true,
      data: {
        role: 'STIC Website Handler',
        permissions,
        definitions: PERMISSION_DEFINITIONS
      }
    });
  } catch (err) {
    console.error('[PERMISSIONS GET ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve permissions.' });
  }
});

// PUT /api/settings/permissions (update STIC Website Handler configurable permissions)
router.put('/permissions', requireAuth, async (req, res) => {
  try {
    // Only leadership / representative accounts can update permissions
    if (req.user.role === 'STIC Website Handler') {
      return res.status(403).json({
        success: false,
        message: 'Access denied. The STIC Website Handler cannot alter their own permission set. Only Club Leadership can configure website handler permissions.'
      });
    }

    const { permissions } = req.body;
    if (!permissions || typeof permissions !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid permissions payload.' });
    }

    const { DEFAULT_HANDLER_PERMISSIONS, PERMISSION_DEFINITIONS } = require('../auth');
    const cleanPermissions = { ...DEFAULT_HANDLER_PERMISSIONS };

    PERMISSION_DEFINITIONS.forEach(def => {
      if (permissions[def.key] !== undefined) {
        cleanPermissions[def.key] = Boolean(permissions[def.key]);
      }
    });

    await db.prepare(`
      INSERT INTO role_permissions (role, permissions_json, updated_at)
      VALUES ('STIC Website Handler', ?, CURRENT_TIMESTAMP)
      ON CONFLICT(role) DO UPDATE SET permissions_json = excluded.permissions_json, updated_at = CURRENT_TIMESTAMP
    `).run(JSON.stringify(cleanPermissions));

    logActivity(req, {
      department: 'Website Handler Permissions',
      action: 'Updated',
      change: 'Updated configurable permissions matrix for STIC Website Handler',
      new_value: cleanPermissions
    });

    return res.json({
      success: true,
      message: 'STIC Website Handler permissions updated successfully.',
      data: {
        role: 'STIC Website Handler',
        permissions: cleanPermissions
      }
    });
  } catch (err) {
    console.error('[PERMISSIONS UPDATE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to update permissions.' });
  }
});

// POST /api/settings/gallery-dp
router.post('/gallery-dp', requireAuth, upload.single('dp'), async (req, res) => {
  try {
    let dpUrl = req.body.dp_url || null;
    if (req.file) {
      dpUrl = await saveUploadedFile(req.file, 'photos');
    }
    if (!dpUrl) {
      return res.status(400).json({ success: false, message: 'Please select or upload an image file.' });
    }

    await db.prepare(`
      INSERT INTO club_settings (key, value, updated_at)
      VALUES ('gallery_dp_url', ?, CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
    `).run(dpUrl);

    logActivity(req, {
      department: 'Settings & Security',
      action: 'Updated',
      change: 'Updated Gallery Display Photo',
      new_value: { gallery_dp_url: dpUrl }
    });

    return res.json({ success: true, message: 'Gallery DP updated successfully.', gallery_dp_url: dpUrl });
  } catch (err) {
    console.error('[GALLERY DP UPDATE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to update Gallery DP.' });
  }
});

// DELETE /api/settings/gallery-dp
router.delete('/gallery-dp', requireAuth, async (req, res) => {
  try {
    await db.prepare("DELETE FROM club_settings WHERE key = 'gallery_dp_url'").run();

    logActivity(req, {
      department: 'Settings & Security',
      action: 'Deleted',
      change: 'Removed Gallery Display Photo'
    });

    return res.json({ success: true, message: 'Gallery DP removed successfully.' });
  } catch (err) {
    console.error('[GALLERY DP DELETE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to remove Gallery DP.' });
  }
});

// POST /api/settings/video-dp
router.post('/video-dp', requireAuth, upload.single('dp'), async (req, res) => {
  try {
    let dpUrl = req.body.dp_url || null;
    if (req.file) {
      dpUrl = await saveUploadedFile(req.file, 'photos');
    }
    if (!dpUrl) {
      return res.status(400).json({ success: false, message: 'Please select or upload an image file.' });
    }

    await db.prepare(`
      INSERT INTO club_settings (key, value, updated_at)
      VALUES ('video_dp_url', ?, CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
    `).run(dpUrl);

    logActivity(req, {
      department: 'Settings & Security',
      action: 'Updated',
      change: 'Updated Video Archive Display Photo',
      new_value: { video_dp_url: dpUrl }
    });

    return res.json({ success: true, message: 'Video Archive DP updated successfully.', video_dp_url: dpUrl });
  } catch (err) {
    console.error('[VIDEO DP UPDATE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to update Video Archive DP.' });
  }
});

// DELETE /api/settings/video-dp
router.delete('/video-dp', requireAuth, async (req, res) => {
  try {
    await db.prepare("DELETE FROM club_settings WHERE key = 'video_dp_url'").run();

    logActivity(req, {
      department: 'Settings & Security',
      action: 'Deleted',
      change: 'Removed Video Archive Display Photo'
    });

    return res.json({ success: true, message: 'Video Archive DP removed successfully.' });
  } catch (err) {
    console.error('[VIDEO DP DELETE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to remove Video Archive DP.' });
  }
});

// POST /api/settings/clear-demo-data (delete all sample/demo records)
router.post('/clear-demo-data', requireAuth, checkPermission('manage_system_security'), async (req, res) => {
  try {
    const deletedCounts = await clearDemoData();

    logActivity(req, {
      department: 'Settings & Security',
      action: 'Deleted',
      change: `Cleared sample and demo data across all modules (${Object.values(deletedCounts).reduce((a, b) => a + b, 0)} records removed)`,
      previous_value: deletedCounts
    });

    return res.json({
      success: true,
      message: 'All demo records have been deleted successfully. The system now contains only genuine records.',
      deleted_counts: deletedCounts
    });
  } catch (err) {
    console.error('[CLEAR DEMO DATA ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to clear demo data.' });
  }
});

// POST /api/settings/reset-demo-data (re-seed demo records)
router.post('/reset-demo-data', requireAuth, checkPermission('manage_system_security'), async (req, res) => {
  try {
    await seedInitialDemoData();

    logActivity(req, {
      department: 'Settings & Security',
      action: 'Created',
      change: 'Restored initial sample and demo records for testing'
    });

    return res.json({
      success: true,
      message: 'Sample demo data has been restored for testing purposes.'
    });
  } catch (err) {
    console.error('[RESET DEMO DATA ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to reset demo data.' });
  }
});

// GET /api/settings/backup (download full JSON backup of the system)
router.get('/backup', requireAuth, checkPermission('manage_system_security'), async (req, res) => {
  try {
    const users = await db.prepare('SELECT id, username, full_name, email, role, created_at FROM users').all();
    const departments = await db.prepare('SELECT * FROM departments').all();
    const members = await db.prepare('SELECT * FROM club_members').all();
    const programs = await db.prepare('SELECT * FROM programs').all();
    const coordinators = await db.prepare('SELECT * FROM program_coordinators').all();
    const photos = await db.prepare('SELECT * FROM photos').all();
    const videos = await db.prepare('SELECT * FROM videos').all();
    const documents = await db.prepare('SELECT * FROM documents').all();
    const transactions = await db.prepare('SELECT * FROM transactions').all();
    const sponsors = await db.prepare('SELECT * FROM sponsors').all();
    const social = await db.prepare('SELECT * FROM social_media_posts').all();
    const rawSettings = await db.prepare('SELECT * FROM club_settings').all();
    const settings = rawSettings.filter(r => !/api_key|secret|token|password/i.test(r.key));
    const auditLogs = await db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 500').all();

    const backupData = {
      app: 'STIC – Innovate. Sustain. Impact.',
      version: '1.0.0',
      exported_at: new Date().toISOString(),
      exported_by: req.user.username,
      database: {
        users,
        departments,
        members,
        programs,
        coordinators,
        photos,
        videos,
        documents,
        transactions,
        sponsors,
        social,
        settings,
        auditLogs
      }
    };

    logAudit(req.user.id, 'BACKUP_EXPORT', 'system', 'json', 'Generated full JSON system backup');

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename=STIC_Backup_${Date.now()}.json`);
    return res.send(JSON.stringify(backupData, null, 2));
  } catch (err) {
    console.error('[BACKUP ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to generate backup.' });
  }
});

// ============================================================
// HOME PAGE SHOWCASE: PICTURES, ACHIEVEMENTS, ACTION PLAN, OUTCOMES & YEARLY TIMETABLE
// ============================================================

const DEFAULT_HOME_SHOWCASE = {
  achievements: [
    {
      id: 'ach-1',
      metric: 'UN SDG Aligned',
      title: 'Sustainable Campus Tech Leadership',
      subtitle: 'SDG 4, 9, 11 & 13 Integration',
      description: 'Positioned CSE–STIC at SRIT as an active hub connecting student software engineering, AI, and IoT prototypes directly to measurable United Nations Sustainable Development Goals.'
    },
    {
      id: 'ach-2',
      metric: '6 Technical Wings',
      title: 'Cross-Functional Innovation Structure',
      subtitle: 'Specialized Core Committees',
      description: 'Operating synchronized student leadership across Technical, Project & Innovation, Content & Documentation, Social Media, Event Management, and Finance wings.'
    },
    {
      id: 'ach-3',
      metric: 'AI-First Portal',
      title: 'Enterprise STIC–AI Ecosystem',
      subtitle: 'Automated Evaluation & Documentation',
      description: 'Deployed integrated STIC-AI event alignment auditing and intelligent documentation workflows for faculty oversight, program tracking, and transparent archives.'
    },
    {
      id: 'ach-4',
      metric: '100% Open Track',
      title: 'Student Hackathons & Ideathons',
      subtitle: 'Industry & Community Impact',
      description: 'Organized flagship technical workshops, smart-campus hackathons, coding sprints, and peer mentorship tracks empowering CSE students to build deployable solutions.'
    }
  ],
  action_plan: [
    {
      id: 'ap-1',
      phase: 'PHASE 01',
      timeline: 'Q1 · Foundation & Discovery',
      title: 'Ideation & SDG Problem Discovery',
      wing: 'Technical & Innovation Wings',
      status: 'Active',
      items: [
        'Identify real-world campus, community, and industry sustainability challenges.',
        'Form student problem-solving squads mentored by CSE faculty coordinators.',
        'Audit event & project ideas through STIC-AI Vision Alignment scoring.'
      ]
    },
    {
      id: 'ap-2',
      phase: 'PHASE 02',
      timeline: 'Q2 · Build & Prototype',
      title: 'AI, IoT & Software Engineering Sprints',
      wing: 'Technical & Project Leads',
      status: 'Active',
      items: [
        'Conduct hands-on coding bootcamps, AI/ML labs, and hardware-IoT prototyping.',
        'Build full-stack open-source MVPs targeting real-time social & energy impact.',
        'Host mid-semester technical reviews with faculty & external mentors.'
      ]
    },
    {
      id: 'ap-3',
      phase: 'PHASE 03',
      timeline: 'Q3 · Showcase & Scale',
      title: 'Flagship Hackathons & Campus Deployment',
      wing: 'Event Management & Media',
      status: 'Scheduled',
      items: [
        'Launch annual SRIT CSE–STIC Flagship Innovation Summit & EcoTech Hackathon.',
        'Publish complete visual archives, event outcomes, and STIC-AI reports.',
        'Expand corporate sponsorship partnerships & inter-college collaboration.'
      ]
    },
    {
      id: 'ap-4',
      phase: 'PHASE 04',
      timeline: 'Q4 · Research & Continuity',
      title: 'Research Papers, Patents & Incubation',
      wing: 'Executive Council & HOD',
      status: 'Planned',
      items: [
        'Convert top student prototypes into research publications & patent filings.',
        'Deliver annual department outcome dossier & transparent treasury audit.',
        'Onboard incoming student leadership batch for continuous yearly execution.'
      ]
    }
  ],
  outcomes: [
    {
      id: 'out-1',
      label: 'Socially Responsible Computing',
      score: 94,
      kpi: 'SDG 4 · SDG 9 · SDG 13',
      detail: 'Students consistently engineer software and hardware solutions grounded in ethical computing and environmental impact.'
    },
    {
      id: 'out-2',
      label: 'Applied AI, Data & IoT Readiness',
      score: 91,
      kpi: 'Hands-On Labs & MVPs',
      detail: 'Practical exposure across full-stack engineering, AI workflows, cloud deployment, and real-world problem solving.'
    },
    {
      id: 'out-3',
      label: 'Innovation, Research & Startups',
      score: 88,
      kpi: 'Prototypes & Paper Tracks',
      detail: 'Structured mentoring pipeline converting classroom concepts into hackathon winners, papers, and campus tools.'
    },
    {
      id: 'out-4',
      label: 'Governance, Docs & Transparency',
      score: 97,
      kpi: 'Digital Archive & Audit',
      detail: 'Every event, budget rupee, coordinator record, photo, and video is permanently preserved and review-ready for HOD & NAAC.'
    }
  ],
  yearly_timetable: [
    { id: 'tt-jan', month: 1, date_label: 'Week 3 · Jan', title: 'STIC Annual Kickoff & Member Onboarding Drive', wing: 'Executive Council', category: 'Orientation', status: 'Completed' },
    { id: 'tt-feb', month: 2, date_label: 'Week 2 · Feb', title: 'AI & Sustainable Engineering Bootcamp', wing: 'Technical Wing', category: 'Workshop', status: 'Completed' },
    { id: 'tt-mar', month: 3, date_label: 'Week 4 · Mar', title: 'Green Campus IoT Ideathon & Problem Pitch', wing: 'Project & Innovation', category: 'Ideathon', status: 'Completed' },
    { id: 'tt-apr', month: 4, date_label: 'Week 2 · Apr', title: 'Open-Source Sprint & GitHub Portfolio Lab', wing: 'Technical Wing', category: 'Coding Lab', status: 'Scheduled' },
    { id: 'tt-may', month: 5, date_label: 'Week 1 · May', title: 'Summer Project Incubation & Research Clinic', wing: 'Project & Innovation', category: 'Research', status: 'Planned' },
    { id: 'tt-jun', month: 6, date_label: 'Week 3 · Jun', title: 'World Environment Tech Challenge (Virtual)', wing: 'Social Media & Outreach', category: 'Challenge', status: 'Planned' },
    { id: 'tt-jul', month: 7, date_label: 'Week 4 · Jul', title: 'Freshman Tech Orientation & Club Expo', wing: 'Event Management', category: 'Orientation', status: 'Planned' },
    { id: 'tt-aug', month: 8, date_label: 'Week 3 · Aug', title: 'Full-Stack Cloud & Generative AI Workshop', wing: 'Technical Wing', category: 'Workshop', status: 'Planned' },
    { id: 'tt-sep', month: 9, date_label: 'Week 2 · Sep', title: 'SRIT EcoTech 24-Hr National Hackathon', wing: 'All Wings', category: 'Hackathon', status: 'Planned' },
    { id: 'tt-oct', month: 10, date_label: 'Week 3 · Oct', title: 'Industry Expert Talk & Patent Filing Seminar', wing: 'Project & Innovation', category: 'Seminar', status: 'Planned' },
    { id: 'tt-nov', month: 11, date_label: 'Week 2 · Nov', title: 'Student Prototype Expo & Department Demo Day', wing: 'All Wings', category: 'Showcase', status: 'Planned' },
    { id: 'tt-dec', month: 12, date_label: 'Week 2 · Dec', title: 'Annual STIC Impact Review, NAAC Archive & Awards', wing: 'HOD & Executive Council', category: 'Annual Review', status: 'Planned' }
  ],
  vision: 'To foster a multidisciplinary ecosystem in Computer Science & Engineering where students innovate sustainable, socially impactful, and globally competitive technological solutions aligned with the UN Sustainable Development Goals.',
  mission: [
    'Empower students through hands-on workshops, hackathons, and collaborative research labs focused on green computing, AI, and IoT.',
    'Bridge academia and industry mentorship to transform classroom knowledge into deployable prototypes, patents, and open-source innovations.',
    'Promote technical leadership, ethical engineering, and holistic documentation contributing directly to institutional excellence and NAAC / NBA outcomes.'
  ]
};

async function getSettingValue(key) {
  try {
    const row = await db.prepare('SELECT value FROM club_settings WHERE key = ?').get(key);
    return row ? row.value : null;
  } catch {
    return null;
  }
}

async function upsertSettingValue(key, value) {
  await db.prepare(`
    INSERT INTO club_settings (key, value, updated_at)
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
  `).run(key, value);
}

function safeParseJson(raw, fallback) {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

// GET /api/settings/home-showcase
router.get('/home-showcase', requireAuth, async (req, res) => {
  try {
    const [heroPic, galleryRaw, contentRaw] = await Promise.all([
      getSettingValue('home_hero_picture_url'),
      getSettingValue('home_gallery_items'),
      getSettingValue('home_showcase_content')
    ]);

    const parsedGallery = safeParseJson(galleryRaw, []);
    const parsedContent = safeParseJson(contentRaw, {});

    return res.json({
      success: true,
      data: {
        home_hero_picture: heroPic || null,
        home_gallery: Array.isArray(parsedGallery) ? parsedGallery : [],
        achievements: Array.isArray(parsedContent.achievements) ? parsedContent.achievements : DEFAULT_HOME_SHOWCASE.achievements,
        action_plan: Array.isArray(parsedContent.action_plan) ? parsedContent.action_plan : DEFAULT_HOME_SHOWCASE.action_plan,
        outcomes: Array.isArray(parsedContent.outcomes) ? parsedContent.outcomes : DEFAULT_HOME_SHOWCASE.outcomes,
        yearly_timetable: Array.isArray(parsedContent.yearly_timetable) ? parsedContent.yearly_timetable : DEFAULT_HOME_SHOWCASE.yearly_timetable,
        vision: typeof parsedContent.vision === 'string' && parsedContent.vision.trim() ? parsedContent.vision : DEFAULT_HOME_SHOWCASE.vision,
        mission: Array.isArray(parsedContent.mission) && parsedContent.mission.length > 0 ? parsedContent.mission : DEFAULT_HOME_SHOWCASE.mission
      }
    });
  } catch (err) {
    console.error('[HOME SHOWCASE GET ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to load home showcase.' });
  }
});

// POST /api/settings/home-picture (Post or replace main Home Page Spotlight Picture)
router.post('/home-picture', requireAuth, upload.single('picture'), async (req, res) => {
  try {
    let picUrl = req.body?.picture_url || null;
    if (req.file) {
      picUrl = await saveUploadedFile(req.file, 'photos');
    }
    if (!picUrl) {
      return res.status(400).json({ success: false, message: 'Please upload a picture file.' });
    }

    await upsertSettingValue('home_hero_picture_url', picUrl);
    logActivity(req, {
      department: 'Home Showcase',
      action: 'Updated',
      change: 'Posted / replaced Home Page spotlight picture',
      new_value: { home_hero_picture: picUrl }
    });

    return res.json({ success: true, message: 'Home spotlight picture saved.', home_hero_picture: picUrl });
  } catch (err) {
    console.error('[HOME PICTURE POST ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to save Home spotlight picture.' });
  }
});

// DELETE /api/settings/home-picture
router.delete('/home-picture', requireAuth, async (req, res) => {
  try {
    const oldUrl = await getSettingValue('home_hero_picture_url');
    if (oldUrl) {
      const { removeStoredFile } = require('../upload');
      await removeStoredFile(oldUrl);
    }
    await db.prepare("DELETE FROM club_settings WHERE key = 'home_hero_picture_url'").run();

    logActivity(req, {
      department: 'Home Showcase',
      action: 'Deleted',
      change: 'Deleted Home Page spotlight picture'
    });

    return res.json({ success: true, message: 'Home spotlight picture deleted.' });
  } catch (err) {
    console.error('[HOME PICTURE DELETE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to delete Home spotlight picture.' });
  }
});

// POST /api/settings/home-gallery (Post a new picture to Home Page Gallery)
router.post('/home-gallery', requireAuth, upload.single('picture'), async (req, res) => {
  try {
    let url = req.body?.picture_url || null;
    if (req.file) {
      url = await saveUploadedFile(req.file, 'photos');
    }
    if (!url) {
      return res.status(400).json({ success: false, message: 'Please select a picture to post.' });
    }

    const existing = safeParseJson(await getSettingValue('home_gallery_items'), []);
    const list = Array.isArray(existing) ? existing : [];

    const newItem = {
      id: `hg-${Date.now()}-${Math.round(Math.random() * 1e4)}`,
      url,
      title: (req.body?.title || '').trim() || 'CSE–STIC Spotlight Moment',
      caption: (req.body?.caption || '').trim() || 'SRIT Innovation & Sustainability Showcase',
      tag: (req.body?.tag || '').trim() || 'Featured',
      created_at: new Date().toISOString()
    };

    const updated = [newItem, ...list];
    await upsertSettingValue('home_gallery_items', JSON.stringify(updated));

    logActivity(req, {
      department: 'Home Showcase',
      action: 'Created',
      change: `Posted picture "${newItem.title}" on Home page`
    });

    return res.status(201).json({ success: true, message: 'Picture posted to Home Showcase.', data: newItem, gallery: updated });
  } catch (err) {
    console.error('[HOME GALLERY POST ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to post picture.' });
  }
});

// PUT /api/settings/home-gallery/:itemId (Replace picture and/or update caption)
router.put('/home-gallery/:itemId', requireAuth, upload.single('picture'), async (req, res) => {
  try {
    const { itemId } = req.params;
    const existing = safeParseJson(await getSettingValue('home_gallery_items'), []);
    const list = Array.isArray(existing) ? existing : [];
    const idx = list.findIndex((item) => item.id === itemId);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: 'Picture not found.' });
    }

    let nextUrl = list[idx].url;
    if (req.file) {
      const uploadedUrl = await saveUploadedFile(req.file, 'photos');
      const { removeStoredFile } = require('../upload');
      await removeStoredFile(list[idx].url);
      nextUrl = uploadedUrl;
    }

    list[idx] = {
      ...list[idx],
      url: nextUrl,
      title: req.body?.title !== undefined ? req.body.title.trim() || list[idx].title : list[idx].title,
      caption: req.body?.caption !== undefined ? req.body.caption.trim() : list[idx].caption,
      tag: req.body?.tag !== undefined ? req.body.tag.trim() || list[idx].tag : list[idx].tag,
      updated_at: new Date().toISOString()
    };

    await upsertSettingValue('home_gallery_items', JSON.stringify(list));

    logActivity(req, {
      department: 'Home Showcase',
      action: 'Updated',
      change: `Replaced / updated Home picture "${list[idx].title}"`
    });

    return res.json({ success: true, message: 'Picture replaced successfully.', data: list[idx], gallery: list });
  } catch (err) {
    console.error('[HOME GALLERY PUT ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to replace picture.' });
  }
});

// DELETE /api/settings/home-gallery/:itemId
router.delete('/home-gallery/:itemId', requireAuth, async (req, res) => {
  try {
    const { itemId } = req.params;
    const existing = safeParseJson(await getSettingValue('home_gallery_items'), []);
    const list = Array.isArray(existing) ? existing : [];
    const target = list.find((item) => item.id === itemId);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Picture not found.' });
    }

    const { removeStoredFile } = require('../upload');
    await removeStoredFile(target.url);

    const updated = list.filter((item) => item.id !== itemId);
    await upsertSettingValue('home_gallery_items', JSON.stringify(updated));

    logActivity(req, {
      department: 'Home Showcase',
      action: 'Deleted',
      change: `Deleted Home picture "${target.title}"`
    });

    return res.json({ success: true, message: 'Picture deleted successfully.', gallery: updated });
  } catch (err) {
    console.error('[HOME GALLERY DELETE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to delete picture.' });
  }
});

// PUT /api/settings/home-content (Save edited achievements, action plan, outcomes, yearly timetable)
router.put('/home-content', requireAuth, async (req, res) => {
  try {
    const currentRaw = safeParseJson(await getSettingValue('home_showcase_content'), {});
    const payload = req.body || {};

    const nextContent = {
      achievements: Array.isArray(payload.achievements) ? payload.achievements : (currentRaw.achievements || DEFAULT_HOME_SHOWCASE.achievements),
      action_plan: Array.isArray(payload.action_plan) ? payload.action_plan : (currentRaw.action_plan || DEFAULT_HOME_SHOWCASE.action_plan),
      outcomes: Array.isArray(payload.outcomes) ? payload.outcomes : (currentRaw.outcomes || DEFAULT_HOME_SHOWCASE.outcomes),
      yearly_timetable: Array.isArray(payload.yearly_timetable) ? payload.yearly_timetable : (currentRaw.yearly_timetable || DEFAULT_HOME_SHOWCASE.yearly_timetable),
      vision: typeof payload.vision === 'string' ? payload.vision.trim() : (currentRaw.vision || DEFAULT_HOME_SHOWCASE.vision),
      mission: Array.isArray(payload.mission) ? payload.mission.map((m) => String(m || '').trim()).filter(Boolean) : (currentRaw.mission || DEFAULT_HOME_SHOWCASE.mission)
    };

    await upsertSettingValue('home_showcase_content', JSON.stringify(nextContent));

    logActivity(req, {
      department: 'Home Showcase',
      action: 'Updated',
      change: 'Updated Home page vision, mission, achievements, action plan, outcomes & yearly timetable'
    });

    return res.json({ success: true, message: 'Home showcase content saved.', data: nextContent });
  } catch (err) {
    console.error('[HOME CONTENT PUT ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to save home showcase content.' });
  }
});

// ============================================================
// OFFICIAL STIC DOCUMENT MANAGEMENT (EMBEDDED HOMEPAGE PDF)
// ============================================================

function canManageOfficialDocument(user) {
  if (!user) return false;
  if (!user.is_website_handler) return true;
  return user.permissions?.manage_documents !== false || user.permissions?.manage_system_security === true;
}

// GET /api/settings/official-documents
router.get('/official-documents', requireAuth, async (req, res) => {
  try {
    const rows = await db
      .prepare('SELECT * FROM official_stic_documents ORDER BY updated_at DESC, id DESC')
      .all();
    const published = rows.filter((r) => Number(r.is_published) === 1);
    const latestPublished = published[0] || null;
    const isAdmin = canManageOfficialDocument(req.user);

    return res.json({
      success: true,
      data: {
        latest_published: latestPublished,
        documents: isAdmin ? rows : published
      }
    });
  } catch (err) {
    console.error('[OFFICIAL DOCS GET ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to load Official STIC Documents.' });
  }
});

// POST /api/settings/official-documents — Upload new Official STIC PDF document
router.post('/official-documents', requireAuth, upload.single('document'), async (req, res) => {
  try {
    if (!canManageOfficialDocument(req.user)) {
      return res.status(403).json({ success: false, message: 'Not authorized to manage Official STIC Document.' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please choose a PDF file to upload.' });
    }
    const ext = path.extname(req.file.originalname || '').toLowerCase();
    if (ext !== '.pdf' && req.file.mimetype !== 'application/pdf') {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ success: false, message: 'Only PDF files are supported for the Official STIC Document viewer.' });
    }

    let pageCount = 1;
    try {
      const pdfDoc = await PDFDocument.load(fs.readFileSync(req.file.path), { ignoreEncryption: true });
      pageCount = Math.max(1, pdfDoc.getPageCount());
    } catch {
      pageCount = 1;
    }

    const fileSize = req.file.size || fs.statSync(req.file.path).size || 0;
    const fileUrl = await saveUploadedFile(req.file, 'documents');
    const cleanTitle = String(req.body?.title || '').trim() || req.file.originalname.replace(/\.pdf$/i, '') || 'Official STIC Document';
    const isPublished = req.body?.is_published === '0' || req.body?.is_published === 'false' || req.body?.is_published === false ? 0 : 1;

    const result = await db.prepare(`
      INSERT INTO official_stic_documents (title, file_url, file_name, file_size, page_count, is_published, uploaded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(cleanTitle, fileUrl, req.file.originalname, fileSize, pageCount, isPublished, req.user?.username || 'admin');

    const created = await db.prepare('SELECT * FROM official_stic_documents WHERE id = ?').get(result.lastInsertRowid);

    logActivity(req, {
      department: 'Home Showcase',
      action: 'Uploaded',
      change: `Uploaded Official STIC Document "${cleanTitle}" (${pageCount} pages)`
    });

    return res.status(201).json({ success: true, message: 'Official STIC Document uploaded.', data: created });
  } catch (err) {
    console.error('[OFFICIAL DOC POST ERROR]', err);
    return res.status(500).json({ success: false, message: err.message || 'Failed to upload Official STIC Document.' });
  }
});

// PUT /api/settings/official-documents/:id — Replace PDF, Edit Title, or Publish/Unpublish
router.put('/official-documents/:id', requireAuth, upload.single('document'), async (req, res) => {
  try {
    if (!canManageOfficialDocument(req.user)) {
      return res.status(403).json({ success: false, message: 'Not authorized to update Official STIC Document.' });
    }
    const docId = Number(req.params.id);
    const existing = await db.prepare('SELECT * FROM official_stic_documents WHERE id = ?').get(docId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Official STIC Document not found.' });
    }

    let nextUrl = existing.file_url;
    let nextName = existing.file_name;
    let nextSize = existing.file_size;
    let nextPages = existing.page_count || 1;

    if (req.file) {
      const ext = path.extname(req.file.originalname || '').toLowerCase();
      if (ext !== '.pdf' && req.file.mimetype !== 'application/pdf') {
        fs.unlink(req.file.path, () => {});
        return res.status(400).json({ success: false, message: 'Replacement file must be a valid PDF.' });
      }
      try {
        const pdfDoc = await PDFDocument.load(fs.readFileSync(req.file.path), { ignoreEncryption: true });
        nextPages = Math.max(1, pdfDoc.getPageCount());
      } catch {
        nextPages = 1;
      }
      nextName = req.file.originalname;
      nextSize = req.file.size || fs.statSync(req.file.path).size || 0;
      nextUrl = await saveUploadedFile(req.file, 'documents');
      if (existing.file_url && existing.file_url !== nextUrl) {
        await removeStoredFile(existing.file_url).catch(() => {});
      }
    }

    const nextTitle = req.body?.title !== undefined ? (String(req.body.title).trim() || existing.title) : existing.title;
    const nextPublished = req.body?.is_published !== undefined
      ? (req.body.is_published === '1' || req.body.is_published === 'true' || req.body.is_published === true || req.body.is_published === 1 ? 1 : 0)
      : existing.is_published;

    await db.prepare(`
      UPDATE official_stic_documents SET
        title = ?,
        file_url = ?,
        file_name = ?,
        file_size = ?,
        page_count = ?,
        is_published = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(nextTitle, nextUrl, nextName, nextSize, nextPages, nextPublished, docId);

    const updated = await db.prepare('SELECT * FROM official_stic_documents WHERE id = ?').get(docId);

    logActivity(req, {
      department: 'Home Showcase',
      action: 'Updated',
      change: `Updated Official STIC Document "${nextTitle}" (published=${nextPublished})`
    });

    return res.json({ success: true, message: 'Official STIC Document updated.', data: updated });
  } catch (err) {
    console.error('[OFFICIAL DOC PUT ERROR]', err);
    return res.status(500).json({ success: false, message: err.message || 'Failed to update Official STIC Document.' });
  }
});

// DELETE /api/settings/official-documents/:id
router.delete('/official-documents/:id', requireAuth, async (req, res) => {
  try {
    if (!canManageOfficialDocument(req.user)) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete Official STIC Document.' });
    }
    const docId = Number(req.params.id);
    const existing = await db.prepare('SELECT * FROM official_stic_documents WHERE id = ?').get(docId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Official STIC Document not found.' });
    }

    if (existing.file_url) {
      await removeStoredFile(existing.file_url).catch(() => {});
    }
    await db.prepare('DELETE FROM official_stic_documents WHERE id = ?').run(docId);

    logActivity(req, {
      department: 'Home Showcase',
      action: 'Deleted',
      change: `Deleted Official STIC Document "${existing.title}"`
    });

    return res.json({ success: true, message: 'Official STIC Document deleted.' });
  } catch (err) {
    console.error('[OFFICIAL DOC DELETE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to delete Official STIC Document.' });
  }
});

module.exports = router;
