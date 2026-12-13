const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { db } = require('../db');
const { requireAuth } = require('../auth');
const { logActivity } = require('../activity');
const { upload, saveUploadedFile, removeStoredFile } = require('../upload');

// GET /api/videos (list with optional program_id filter)
router.get('/', requireAuth, async (req, res) => {
  try {
    const { program_id } = req.query;
    let query = `
      SELECT v.*, p.name as program_name, p.program_code
      FROM videos v
      LEFT JOIN programs p ON v.program_id = p.id
    `;
    const params = [];

    if (program_id) {
      query += ` WHERE v.program_id = ?`;
      params.push(Number(program_id));
    }

    query += ` ORDER BY v.id DESC`;
    const videos = await db.prepare(query).all(...params);
    return res.json({ success: true, count: videos.length, data: videos });
  } catch (err) {
    console.error('[VIDEOS GET ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve videos.' });
  }
});

// POST /api/videos (create video via URL or file upload; title may be skipped)
router.post('/', requireAuth, upload.single('video'), async (req, res) => {
  try {
    const { title, description, video_url, program_id } = req.body;
    const cleanTitle = typeof title === 'string' ? title.trim() : '';

    let finalUrl = '';
    let videoType = 'link';

    if (req.file) {
      finalUrl = await saveUploadedFile(req.file, 'videos');
      videoType = 'file';
    } else if (video_url && video_url.trim()) {
      finalUrl = video_url.trim();
      videoType = /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(finalUrl) ? 'file' : 'link';
    } else {
      return res.status(400).json({ success: false, message: 'Please provide either an MP4/video file or a video link.' });
    }

    const progId = program_id ? Number(program_id) : null;

    const result = await db.prepare(`
      INSERT INTO videos (program_id, title, description, video_url, video_type, uploaded_by, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, 0)
    `).run(
      progId,
      cleanTitle,
      description ? description.trim() : null,
      finalUrl,
      videoType,
      req.user.username
    );

    const videoId = result.lastInsertRowid;
    const created = await db.prepare(`
      SELECT v.*, p.name as program_name, p.program_code
      FROM videos v
      LEFT JOIN programs p ON v.program_id = p.id
      WHERE v.id = ?
    `).get(videoId);

    logActivity(req, {
      department: 'Videos Archive',
      action: 'Created',
      change: `Added video "${cleanTitle || 'Untitled Video'}" (${videoType})`,
      new_value: {
        title: cleanTitle,
        video_type: videoType,
        video_url: finalUrl,
        program_id: progId,
        description
      }
    });

    return res.status(201).json({
      success: true,
      message: 'Video added successfully.',
      data: created
    });
  } catch (err) {
    console.error('[VIDEO CREATE ERROR]', err);
    return res.status(500).json({ success: false, message: err.message || 'Failed to add video.' });
  }
});

// PUT /api/videos/:id (edit video details)
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const videoId = Number(req.params.id);
    const existing = await db.prepare('SELECT * FROM videos WHERE id = ?').get(videoId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Video not found.' });
    }

    const { title, description, video_url, program_id } = req.body;

    await db.prepare(`
      UPDATE videos SET
        title = COALESCE(?, title),
        description = ?,
        video_url = COALESCE(?, video_url),
        program_id = ?
      WHERE id = ?
    `).run(
      title ? title.trim() : null,
      description !== undefined ? description : existing.description,
      video_url ? video_url.trim() : null,
      program_id !== undefined ? (program_id ? Number(program_id) : null) : existing.program_id,
      videoId
    );

    const updated = await db.prepare('SELECT * FROM videos WHERE id = ?').get(videoId);

    logActivity(req, {
      department: 'Videos Archive',
      action: 'Updated',
      change: `Updated video #${videoId} ("${updated.title}")`,
      previous_value: {
        title: existing.title,
        description: existing.description,
        video_url: existing.video_url,
        program_id: existing.program_id
      },
      new_value: {
        title: updated.title,
        description: updated.description,
        video_url: updated.video_url,
        program_id: updated.program_id
      }
    });

    return res.json({ success: true, message: 'Video updated successfully.', data: updated });
  } catch (err) {
    console.error('[VIDEO UPDATE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to update video.' });
  }
});

// DELETE /api/videos/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const videoId = Number(req.params.id);
    const existing = await db.prepare('SELECT * FROM videos WHERE id = ?').get(videoId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Video not found.' });
    }

    await removeStoredFile(existing.video_url);

    await db.prepare('DELETE FROM videos WHERE id = ?').run(videoId);

    logActivity(req, {
      department: 'Videos Archive',
      action: 'Deleted',
      change: `Deleted video #${videoId} ("${existing.title}")`,
      previous_value: existing
    });

    return res.json({ success: true, message: 'Video deleted successfully.' });
  } catch (err) {
    console.error('[VIDEO DELETE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to delete video.' });
  }
});

module.exports = router;
