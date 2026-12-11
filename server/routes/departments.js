const express = require('express');
const router = express.Router();
const { db } = require('../db');
const { requireAuth } = require('../auth');
const { logActivity } = require('../activity');

// GET /api/departments (all departments with lead & 2 co-leads details & member count)
router.get('/', requireAuth, async (req, res) => {
  try {
    const departments = await db.prepare(`
      SELECT 
        d.*,
        m.full_name as lead_name,
        m.email as lead_email,
        m.phone as lead_phone,
        m.profile_photo as lead_photo,
        m.college_id as lead_college_id,
        cm1.full_name as co_lead_1_name,
        cm1.full_name as co_lead_name,
        cm1.email as co_lead_1_email,
        cm1.email as co_lead_email,
        cm1.phone as co_lead_1_phone,
        cm1.phone as co_lead_phone,
        cm1.profile_photo as co_lead_1_photo,
        cm1.profile_photo as co_lead_photo,
        cm1.college_id as co_lead_1_college_id,
        cm1.college_id as co_lead_college_id,
        cm2.full_name as co_lead_2_name,
        cm2.email as co_lead_2_email,
        cm2.phone as co_lead_2_phone,
        cm2.profile_photo as co_lead_2_photo,
        cm2.college_id as co_lead_2_college_id,
        (SELECT COUNT(*) FROM club_members mem WHERE mem.department_id = d.id) as member_count
      FROM departments d
      LEFT JOIN club_members m ON d.lead_member_id = m.id
      LEFT JOIN club_members cm1 ON COALESCE(d.co_lead_1_member_id, d.co_lead_member_id) = cm1.id
      LEFT JOIN club_members cm2 ON d.co_lead_2_member_id = cm2.id
      ORDER BY d.id ASC
    `).all();

    return res.json({ success: true, count: departments.length, data: departments });
  } catch (err) {
    console.error('[DEPARTMENTS GET ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve departments.' });
  }
});

// GET /api/departments/:id (single department with lead, 2 co-leads & all its members)
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const deptId = Number(req.params.id);
    const department = await db.prepare(`
      SELECT 
        d.*,
        m.full_name as lead_name,
        m.email as lead_email,
        m.phone as lead_phone,
        m.profile_photo as lead_photo,
        m.college_id as lead_college_id,
        cm1.full_name as co_lead_1_name,
        cm1.full_name as co_lead_name,
        cm1.email as co_lead_1_email,
        cm1.email as co_lead_email,
        cm1.phone as co_lead_1_phone,
        cm1.phone as co_lead_phone,
        cm1.profile_photo as co_lead_1_photo,
        cm1.profile_photo as co_lead_photo,
        cm1.college_id as co_lead_1_college_id,
        cm1.college_id as co_lead_college_id,
        cm2.full_name as co_lead_2_name,
        cm2.email as co_lead_2_email,
        cm2.phone as co_lead_2_phone,
        cm2.profile_photo as co_lead_2_photo,
        cm2.college_id as co_lead_2_college_id
      FROM departments d
      LEFT JOIN club_members m ON d.lead_member_id = m.id
      LEFT JOIN club_members cm1 ON COALESCE(d.co_lead_1_member_id, d.co_lead_member_id) = cm1.id
      LEFT JOIN club_members cm2 ON d.co_lead_2_member_id = cm2.id
      WHERE d.id = ?
    `).get(deptId);

    if (!department) {
      return res.status(404).json({ success: false, message: 'Department not found.' });
    }

    const members = await db.prepare(`
      SELECT * FROM club_members
      WHERE department_id = ?
      ORDER BY full_name ASC
    `).all(deptId);

    return res.json({
      success: true,
      data: {
        ...department,
        members,
        member_count: members.length
      }
    });
  } catch (err) {
    console.error('[DEPARTMENT GET ID ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve department details.' });
  }
});

// POST /api/departments (create new department)
router.post('/', requireAuth, async (req, res) => {
  try {
    const { name, description, lead_member_id, co_lead_member_id, icon } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Department name is required.' });
    }

    const trimmedName = name.trim();
    const existing = await db.prepare('SELECT id FROM departments WHERE name = ?').get(trimmedName);
    if (existing) {
      return res.status(400).json({ success: false, message: 'A department with this name already exists.' });
    }

    const result = await db.prepare(`
      INSERT INTO departments (name, description, lead_member_id, co_lead_member_id, icon, is_demo)
      VALUES (?, ?, ?, ?, ?, 0)
    `).run(
      trimmedName,
      description || null,
      lead_member_id ? Number(lead_member_id) : null,
      co_lead_member_id ? Number(co_lead_member_id) : null,
      icon || 'Lightbulb'
    );

    const deptId = result.lastInsertRowid;
    if (lead_member_id) {
      await db.prepare('UPDATE club_members SET department_id = ? WHERE id = ?').run(deptId, Number(lead_member_id));
    }
    if (co_lead_member_id) {
      await db.prepare('UPDATE club_members SET department_id = ? WHERE id = ?').run(deptId, Number(co_lead_member_id));
    }

    const created = await db.prepare(`
      SELECT 
        d.*,
        m.full_name as lead_name,
        m.email as lead_email,
        m.phone as lead_phone,
        m.profile_photo as lead_photo,
        m.college_id as lead_college_id,
        cm.full_name as co_lead_name,
        cm.email as co_lead_email,
        cm.phone as co_lead_phone,
        cm.profile_photo as co_lead_photo,
        cm.college_id as co_lead_college_id,
        (SELECT COUNT(*) FROM club_members mem WHERE mem.department_id = d.id) as member_count
      FROM departments d
      LEFT JOIN club_members m ON d.lead_member_id = m.id
      LEFT JOIN club_members cm ON d.co_lead_member_id = cm.id
      WHERE d.id = ?
    `).get(deptId);

    logActivity(req, {
      department: 'Departments & Teams',
      action: 'Created',
      change: `Created new department "${created.name}"`,
      new_value: created
    });

    return res.json({
      success: true,
      message: 'Department created successfully.',
      data: created
    });
  } catch (err) {
    console.error('[DEPARTMENT CREATE ERROR]', err);
    return res.status(500).json({ success: false, message: err.message || 'Failed to create department.' });
  }
});

// PUT /api/departments/:id (update name, description, lead, 2 co-leads, icon)
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const deptId = Number(req.params.id);
    const existing = await db.prepare('SELECT * FROM departments WHERE id = ?').get(deptId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Department not found.' });
    }

    const { name, description, lead_member_id, co_lead_member_id, co_lead_1_member_id, co_lead_2_member_id, icon } = req.body;

    let leadId = existing.lead_member_id;
    if (lead_member_id !== undefined) {
      if (lead_member_id !== null && lead_member_id !== '') {
        leadId = Number(lead_member_id);
        const leadMember = await db.prepare('SELECT id FROM club_members WHERE id = ?').get(leadId);
        if (!leadMember) {
          return res.status(400).json({ success: false, message: 'Selected lead member does not exist.' });
        }
        await db.prepare('UPDATE club_members SET department_id = ?, position = ? WHERE id = ?').run(
          deptId,
          `${(name || existing.name).trim()} Lead`,
          leadId
        );
      } else {
        leadId = null;
      }
    }

    // Co-Lead 1
    const rawCoLead1 = co_lead_1_member_id !== undefined ? co_lead_1_member_id : co_lead_member_id;
    let coLead1Id = existing.co_lead_1_member_id || existing.co_lead_member_id;
    if (rawCoLead1 !== undefined) {
      if (rawCoLead1 !== null && rawCoLead1 !== '') {
        coLead1Id = Number(rawCoLead1);
        const m1 = await db.prepare('SELECT id FROM club_members WHERE id = ?').get(coLead1Id);
        if (!m1) {
          return res.status(400).json({ success: false, message: 'Selected Co-Lead 1 member does not exist.' });
        }
        await db.prepare('UPDATE club_members SET department_id = ?, position = ? WHERE id = ?').run(
          deptId,
          `${(name || existing.name).trim()} Co-Lead 1`,
          coLead1Id
        );
      } else {
        coLead1Id = null;
      }
    }

    // Co-Lead 2
    let coLead2Id = existing.co_lead_2_member_id;
    if (co_lead_2_member_id !== undefined) {
      if (co_lead_2_member_id !== null && co_lead_2_member_id !== '') {
        coLead2Id = Number(co_lead_2_member_id);
        const m2 = await db.prepare('SELECT id FROM club_members WHERE id = ?').get(coLead2Id);
        if (!m2) {
          return res.status(400).json({ success: false, message: 'Selected Co-Lead 2 member does not exist.' });
        }
        await db.prepare('UPDATE club_members SET department_id = ?, position = ? WHERE id = ?').run(
          deptId,
          `${(name || existing.name).trim()} Co-Lead 2`,
          coLead2Id
        );
      } else {
        coLead2Id = null;
      }
    }

    await db.prepare(`
      UPDATE departments SET
        name = COALESCE(?, name),
        description = COALESCE(?, description),
        lead_member_id = ?,
        co_lead_member_id = ?,
        co_lead_1_member_id = ?,
        co_lead_2_member_id = ?,
        icon = COALESCE(?, icon),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      name ? name.trim() : null,
      description !== undefined ? description : null,
      leadId,
      coLead1Id,
      coLead1Id,
      coLead2Id,
      icon || null,
      deptId
    );

    const updated = await db.prepare(`
      SELECT 
        d.*,
        m.full_name as lead_name,
        m.email as lead_email,
        m.phone as lead_phone,
        m.profile_photo as lead_photo,
        m.college_id as lead_college_id,
        cm1.full_name as co_lead_1_name,
        cm1.full_name as co_lead_name,
        cm1.email as co_lead_1_email,
        cm1.email as co_lead_email,
        cm1.phone as co_lead_1_phone,
        cm1.phone as co_lead_phone,
        cm1.profile_photo as co_lead_1_photo,
        cm1.profile_photo as co_lead_photo,
        cm1.college_id as co_lead_1_college_id,
        cm1.college_id as co_lead_college_id,
        cm2.full_name as co_lead_2_name,
        cm2.email as co_lead_2_email,
        cm2.phone as co_lead_2_phone,
        cm2.profile_photo as co_lead_2_photo,
        cm2.college_id as co_lead_2_college_id,
        (SELECT COUNT(*) FROM club_members mem WHERE mem.department_id = d.id) as member_count
      FROM departments d
      LEFT JOIN club_members m ON d.lead_member_id = m.id
      LEFT JOIN club_members cm1 ON COALESCE(d.co_lead_1_member_id, d.co_lead_member_id) = cm1.id
      LEFT JOIN club_members cm2 ON d.co_lead_2_member_id = cm2.id
      WHERE d.id = ?
    `).get(deptId);

    logActivity(req, {
      department: 'Departments & Teams',
      action: 'Updated',
      change: `Updated department "${updated.name}" details (Lead & Co-Lead)`,
      previous_value: existing,
      new_value: updated
    });

    return res.json({
      success: true,
      message: 'Department updated successfully.',
      data: updated
    });
  } catch (err) {
    console.error('[DEPARTMENT UPDATE ERROR]', err);
    return res.status(500).json({ success: false, message: err.message || 'Failed to update department.' });
  }
});

// POST /api/departments/:id/members (assign member to department)
router.post('/:id/members', requireAuth, async (req, res) => {
  try {
    const deptId = Number(req.params.id);
    const { member_id } = req.body;

    if (!member_id) {
      return res.status(400).json({ success: false, message: 'Member ID is required.' });
    }

    const member = await db.prepare('SELECT * FROM club_members WHERE id = ?').get(Number(member_id));
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found.' });
    }

    await db.prepare('UPDATE club_members SET department_id = ? WHERE id = ?').run(deptId, Number(member_id));

    logActivity(req, {
      department: 'Departments & Teams',
      action: 'Updated',
      change: `Assigned member "${member.full_name}" to department ID ${deptId}`,
      new_value: { department_id: deptId, member_id: member.id, member_name: member.full_name }
    });

    return res.json({
      success: true,
      message: `Assigned ${member.full_name} to department successfully.`
    });
  } catch (err) {
    console.error('[DEPT ASSIGN MEMBER ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to assign member.' });
  }
});

// DELETE /api/departments/:id/members/:memberId (remove member from department)
router.delete('/:id/members/:memberId', requireAuth, async (req, res) => {
  try {
    const deptId = Number(req.params.id);
    const memberId = Number(req.params.memberId);

    const member = await db.prepare('SELECT * FROM club_members WHERE id = ? AND department_id = ?').get(memberId, deptId);
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found in this department.' });
    }

    // If this member was the department lead, unset lead
    await db.prepare('UPDATE departments SET lead_member_id = NULL WHERE id = ? AND lead_member_id = ?').run(deptId, memberId);

    // If this member was the department co-lead, unset co-lead
    await db.prepare('UPDATE departments SET co_lead_member_id = NULL WHERE id = ? AND co_lead_member_id = ?').run(deptId, memberId);

    // Unassign department
    await db.prepare('UPDATE club_members SET department_id = NULL WHERE id = ?').run(memberId);

    logActivity(req, {
      department: 'Departments & Teams',
      action: 'Updated',
      change: `Removed member "${member.full_name}" from department ID ${deptId}`,
      previous_value: { department_id: deptId, member_id: member.id, member_name: member.full_name }
    });

    return res.json({
      success: true,
      message: `Removed ${member.full_name} from department.`
    });
  } catch (err) {
    console.error('[DEPT REMOVE MEMBER ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to remove member.' });
  }
});

module.exports = router;
