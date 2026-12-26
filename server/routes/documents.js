const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { db } = require('../db');
const { requireAuth } = require('../auth');
const { logActivity, logAudit } = require('../activity');
const { upload, uploadsBase, saveUploadedFile, saveBufferFile, removeStoredFile } = require('../upload');
const { normalizeOutcomeMapping } = require('../utils/outcomeMapping');

const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

// Helper: Scan placeholders in DOCX / PPTX / PDF files
function scanPlaceholdersFromFile(filePath, ext) {
  const placeholders = new Set();
  try {
    const fileBuffer = fs.readFileSync(filePath);
    if (ext === 'docx' || ext === 'pptx') {
      const zip = new PizZip(fileBuffer);
      Object.keys(zip.files).forEach(fileName => {
        if (fileName.endsWith('.xml') || fileName.endsWith('.rels')) {
          const content = zip.files[fileName].asText();
          const cleanText = content.replace(/<[^>]+>/g, '');
          const matches = [...cleanText.matchAll(/\{\{\s*([A-Za-z0-9_\-\.]+)\s*\}\}/g)];
          matches.forEach(m => {
            if (m[1]) placeholders.add(m[1].trim());
          });
        }
      });
    } else if (ext === 'pdf') {
      const rawText = fileBuffer.toString('binary');
      const matches = [...rawText.matchAll(/\{\{\s*([A-Za-z0-9_\-\.]+)\s*\}\}/g)];
      matches.forEach(m => {
        if (m[1]) placeholders.add(m[1].trim());
      });
    }
  } catch (err) {
    console.error('[PLACEHOLDER SCAN ERROR]', err);
  }

  const list = Array.from(placeholders);
  if (list.length === 0) {
    return ['EVENT_NAME', 'DATE', 'VENUE', 'ORGANIZER', 'DESCRIPTION'];
  }
  return list;
}

// Helper: Resolve full disk path for uploaded custom template (checking templates, documents, or uploads base)
async function resolveTemplateDiskPath(template) {
  if (!template || !template.file_path) return null;

  if (/^https?:\/\//i.test(template.file_path)) {
    const filename = path.basename(new URL(template.file_path).pathname) || `tpl_${template.id || Date.now()}.${template.file_type || 'docx'}`;
    const cacheDir = path.join(uploadsBase, 'templates');
    if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
    const cachePath = path.join(cacheDir, filename);
    if (fs.existsSync(cachePath)) return cachePath;
    try {
      const res = await fetch(template.file_path);
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        fs.writeFileSync(cachePath, buf);
        return cachePath;
      }
    } catch (e) {
      console.error('[TEMPLATE CLOUD FETCH ERROR]', e.message);
    }
    return null;
  }

  const rel = template.file_path.replace('/uploads/', '');
  const primaryPath = path.join(uploadsBase, rel);
  if (fs.existsSync(primaryPath)) return primaryPath;

  const filename = path.basename(rel);
  const altTemplates = path.join(uploadsBase, 'templates', filename);
  if (fs.existsSync(altTemplates)) return altTemplates;

  const altDocs = path.join(uploadsBase, 'documents', filename);
  if (fs.existsSync(altDocs)) return altDocs;

  const altRoot = path.join(uploadsBase, filename);
  if (fs.existsSync(altRoot)) return altRoot;

  return null;
}

// Helper: Generate document by replacing placeholders while preserving design, layout, fonts & tables
function generateDocumentFromTemplate(filePath, ext, inputs = {}, freeformMatter = '') {
  const fileBuffer = fs.readFileSync(filePath);
  const matterText = freeformMatter || inputs.matter || inputs.MATTER || inputs.DESCRIPTION || '';

  if (ext === 'docx') {
    try {
      const zip = new PizZip(fileBuffer);
      const doc = new Docxtemplater(zip, {
        paragraphLoop: true,
        linebreaks: true
      });

      const templateData = { ...inputs };
      if (matterText) {
        templateData.MATTER = matterText;
        templateData.CONTENT = matterText;
        templateData.BODY = matterText;
        templateData.DESCRIPTION = matterText;
        templateData.TEXT = matterText;
      }

      doc.render(templateData);
      return doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' });
    } catch (err) {
      console.warn('[DOCXTEMPLATER FALLBACK TO PIZZIP XML REPLACEMENT]', err.message);
      const zip = new PizZip(fileBuffer);
      const xmlMatter = matterText
        ? matterText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<w:br/>')
        : '';

      Object.keys(zip.files).forEach(fileName => {
        if (fileName.startsWith('word/') && fileName.endsWith('.xml')) {
          let content = zip.files[fileName].asText();
          Object.keys(inputs).forEach(key => {
            const val = String(inputs[key] || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<w:br/>');
            const regex = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'gi');
            content = content.replace(regex, val);
          });

          if (xmlMatter) {
            content = content.replace(/\{\{\s*MATTER\s*\}\}/gi, xmlMatter);
            content = content.replace(/\{\{\s*CONTENT\s*\}\}/gi, xmlMatter);
            content = content.replace(/\{\{\s*BODY\s*\}\}/gi, xmlMatter);
            content = content.replace(/\{\{\s*DESCRIPTION\s*\}\}/gi, xmlMatter);
            content = content.replace(/\{\{\s*TEXT\s*\}\}/gi, xmlMatter);
          }
          zip.file(fileName, content);
        }
      });
      return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
    }
  } else if (ext === 'pptx') {
    const zip = new PizZip(fileBuffer);
    const xmlMatter = matterText
      ? matterText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<a:br/>')
      : '';
    Object.keys(zip.files).forEach(fileName => {
      if (fileName.startsWith('ppt/') && (fileName.endsWith('.xml') || fileName.endsWith('.rels'))) {
        let content = zip.files[fileName].asText();
        Object.keys(inputs).forEach(key => {
          const val = String(inputs[key] || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          const regex = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'gi');
          content = content.replace(regex, val);
        });
        if (xmlMatter) {
          content = content.replace(/\{\{\s*MATTER\s*\}\}/gi, xmlMatter);
          content = content.replace(/\{\{\s*CONTENT\s*\}\}/gi, xmlMatter);
          content = content.replace(/\{\{\s*BODY\s*\}\}/gi, xmlMatter);
          content = content.replace(/\{\{\s*DESCRIPTION\s*\}\}/gi, xmlMatter);
        }
        zip.file(fileName, content);
      }
    });
    return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
  } else if (ext === 'pdf') {
    return fileBuffer;
  }
  return fileBuffer;
}

// ==========================================
// OFFICIAL UPLOADED SRIT MASTER TEMPLATE PDF
// ==========================================

const MASTER_SRIT_TEMPLATE_PDF = path.join(__dirname, '..', 'assets', 'Copy_of_REPORT_STIC.pdf');

// GET /api/documents/master-template-pdf
router.get('/master-template-pdf', requireAuth, async (req, res) => {
  try {
    if (!fs.existsSync(MASTER_SRIT_TEMPLATE_PDF)) {
      return res.status(404).json({ success: false, message: 'Official SRIT Master Template PDF not found.' });
    }
    const buf = fs.readFileSync(MASTER_SRIT_TEMPLATE_PDF);
    const isDownload = req.query.download === '1' || req.query.download === 'true';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Content-Disposition', `${isDownload ? 'attachment' : 'inline'}; filename="Copy of REPORT_STIC.pdf"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.send(buf);
  } catch (err) {
    console.error('[MASTER TEMPLATE PDF ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to load Official SRIT Master Template PDF.' });
  }
});

// ==========================================
// CUSTOM UPLOADED TEMPLATES ENDPOINTS
// ==========================================

// GET /api/documents/custom-templates
router.get('/custom-templates', requireAuth, async (req, res) => {
  try {
    const list = await db.prepare('SELECT * FROM custom_templates ORDER BY id DESC').all();
    const formatted = list.map(t => ({
      ...t,
      detected_placeholders: JSON.parse(t.detected_placeholders || '[]')
    }));
    return res.json({ success: true, count: formatted.length, data: formatted });
  } catch (err) {
    console.error('[CUSTOM TEMPLATES GET ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve custom templates.' });
  }
});

// GET /api/documents/custom-templates/:id
router.get('/custom-templates/:id', requireAuth, async (req, res) => {
  try {
    const template = await db.prepare('SELECT * FROM custom_templates WHERE id = ?').get(req.params.id);
    if (!template) {
      return res.status(404).json({ success: false, message: 'Custom template not found.' });
    }
    template.detected_placeholders = JSON.parse(template.detected_placeholders || '[]');
    return res.json({ success: true, data: template });
  } catch (err) {
    console.error('[CUSTOM TEMPLATE SINGLE GET ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve custom template.' });
  }
});

// GET /api/documents/custom-templates/:id/open
router.get('/custom-templates/:id/open', requireAuth, async (req, res) => {
  try {
    const template = await db.prepare('SELECT * FROM custom_templates WHERE id = ?').get(req.params.id);
    if (!template) {
      return res.status(404).json({ success: false, message: 'Custom template not found.' });
    }
    const diskPath = await resolveTemplateDiskPath(template);
    if (!diskPath || !fs.existsSync(diskPath)) {
      return res.status(404).json({ success: false, message: 'Custom template file not found on storage.' });
    }
    const buf = fs.readFileSync(diskPath);
    const mimeType = getMimeType(template.file_type || template.original_filename);
    const safeName = (template.original_filename || `${template.name}.${template.file_type}`).replace(/[^a-zA-Z0-9._ -]/g, '_');
    const isDownload = req.query.download === '1' || req.query.download === 'true';
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Content-Disposition', `${isDownload ? 'attachment' : 'inline'}; filename="${safeName}"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.send(buf);
  } catch (err) {
    console.error('[CUSTOM TEMPLATE OPEN ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to open custom template file.' });
  }
});

// POST /api/documents/custom-templates/upload
router.post('/custom-templates/upload', requireAuth, upload.single('file'), async (req, res) => {
  try {
    const { name, description, category } = req.body;
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please select a template file (.docx, .pptx, .pdf).' });
    }

    const ext = path.extname(req.file.originalname).replace('.', '').toLowerCase();
    const allowed = ['docx', 'pptx', 'pdf'];
    if (!allowed.includes(ext)) {
      try { fs.unlinkSync(req.file.path); } catch (e) {}
      return res.status(400).json({ success: false, message: `Unsupported template format (.${ext}). Only DOCX, PPTX, and PDF templates are supported.` });
    }

    const templateName = name && name.trim() ? name.trim() : path.basename(req.file.originalname, `.${ext}`).replace(/_/g, ' ');
    const fullDiskPath = req.file.path;
    const fileSize = req.file.size;

    const detectedPlaceholders = scanPlaceholdersFromFile(fullDiskPath, ext);
    const filePath = await saveUploadedFile(req.file, 'templates', { keepLocal: true });

    const insert = db.prepare(`
      INSERT INTO custom_templates (
        name, file_type, original_filename, file_path, file_size,
        detected_placeholders, category, description, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = await insert.run(
      templateName,
      ext,
      req.file.originalname,
      filePath,
      fileSize,
      JSON.stringify(detectedPlaceholders),
      category || 'Custom Template',
      description ? description.trim() : '',
      req.user.username || 'admin'
    );

    const created = await db.prepare('SELECT * FROM custom_templates WHERE id = ?').get(result.lastInsertRowid);
    created.detected_placeholders = JSON.parse(created.detected_placeholders || '[]');

    logActivity(req, {
      department: 'Content & Documentation',
      action: 'Created',
      change: `Uploaded template "${templateName}" (${ext.toUpperCase()})`,
      new_value: created
    });

    return res.status(201).json({
      success: true,
      message: `Template "${templateName}" uploaded successfully. ${created.detected_placeholders.length} placeholders detected.`,
      data: created
    });
  } catch (err) {
    console.error('[CUSTOM TEMPLATE UPLOAD ERROR]', err);
    return res.status(500).json({ success: false, message: err.message || 'Failed to upload template file.' });
  }
});

// DELETE /api/documents/custom-templates/:id
router.delete('/custom-templates/:id', requireAuth, async (req, res) => {
  try {
    const templateId = Number(req.params.id);
    const existing = await db.prepare('SELECT * FROM custom_templates WHERE id = ?').get(templateId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Custom template not found.' });
    }

    await removeStoredFile(existing.file_path);

    await db.prepare('DELETE FROM custom_templates WHERE id = ?').run(templateId);

    logActivity(req, {
      department: 'Content & Documentation',
      action: 'Deleted',
      change: `Deleted custom template "${existing.name}"`,
      previous_value: existing
    });

    return res.json({ success: true, message: 'Custom template deleted successfully.' });
  } catch (err) {
    console.error('[CUSTOM TEMPLATE DELETE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to delete custom template.' });
  }
});

// POST /api/documents/custom-templates/:id/detect-placeholders
router.post('/custom-templates/:id/detect-placeholders', requireAuth, async (req, res) => {
  try {
    const templateId = Number(req.params.id);
    const template = await db.prepare('SELECT * FROM custom_templates WHERE id = ?').get(templateId);
    if (!template) {
      return res.status(404).json({ success: false, message: 'Template not found.' });
    }

    const fullDiskPath = await resolveTemplateDiskPath(template);
    if (!fullDiskPath) {
      return res.status(404).json({ success: false, message: 'Template file not found on disk.' });
    }

    const detected = scanPlaceholdersFromFile(fullDiskPath, template.file_type);
    await db.prepare('UPDATE custom_templates SET detected_placeholders = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(JSON.stringify(detected), templateId);

    return res.json({
      success: true,
      message: `Detected ${detected.length} placeholders in template.`,
      detected_placeholders: detected
    });
  } catch (err) {
    console.error('[DETECT PLACEHOLDERS ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to detect placeholders.' });
  }
});

// POST /api/documents/custom-templates/:id/generate
router.post('/custom-templates/:id/generate', requireAuth, async (req, res) => {
  try {
    const templateId = Number(req.params.id);
    const template = await db.prepare('SELECT * FROM custom_templates WHERE id = ?').get(templateId);
    if (!template) {
      return res.status(404).json({ success: false, message: 'Template not found.' });
    }

    const { inputs = {}, freeform_matter = '', title = '' } = req.body;
    const fullDiskPath = await resolveTemplateDiskPath(template);

    if (!fullDiskPath) {
      return res.status(404).json({ success: false, message: 'Original template file missing from server storage.' });
    }

    const generatedBuffer = generateDocumentFromTemplate(fullDiskPath, template.file_type, inputs, freeform_matter);

    const outputFilename = `STIC_Generated_${templateId}_${Date.now()}.${template.file_type}`;
    const generatedUrl = await saveBufferFile(generatedBuffer, outputFilename, 'generated');

    const docTitle = title && title.trim() ? title.trim() : `${template.name} - ${inputs.EVENT_NAME || inputs.TITLE || 'Generated Output'}`;
    const resultDoc = await db.prepare(`
      INSERT INTO documents (
        title, description, file_url, file_name, file_size, file_type, category, uploaded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      docTitle,
      `Generated using template "${template.name}"`,
      generatedUrl,
      outputFilename,
      generatedBuffer.length,
      template.file_type,
      'Generated Document',
      req.user.username || 'admin'
    );

    logAudit(req.user.id, 'GENERATE_DOCUMENT', 'custom_templates', templateId, `Generated document from template "${template.name}"`);

    return res.json({
      success: true,
      message: 'Document generated successfully preserving template design and layout!',
      data: {
        document_id: resultDoc.lastInsertRowid,
        download_url: generatedUrl,
        file_name: outputFilename,
        file_size: generatedBuffer.length,
        file_type: template.file_type,
        template_name: template.name,
        inputs
      }
    });
  } catch (err) {
    console.error('[CUSTOM TEMPLATE GENERATE ERROR]', err);
    return res.status(500).json({ success: false, message: err.message || 'Failed to generate document from template.' });
  }
});

// ==========================================
// TEMPLATE GENERATOR ENDPOINTS
// ==========================================

// GET /api/documents/templates (list all templates)
router.get('/templates', requireAuth, async (req, res) => {
  try {
    const templates = await db.prepare('SELECT * FROM document_templates ORDER BY id ASC').all();
    return res.json({ success: true, count: templates.length, data: templates });
  } catch (err) {
    console.error('[TEMPLATES GET ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve templates.' });
  }
});

// GET /api/documents/templates/:id (get single template)
router.get('/templates/:id', requireAuth, async (req, res) => {
  try {
    const template = await db.prepare('SELECT * FROM document_templates WHERE id = ?').get(req.params.id);
    if (!template) {
      return res.status(404).json({ success: false, message: 'Template not found.' });
    }
    return res.json({ success: true, data: template });
  } catch (err) {
    console.error('[TEMPLATE GET SINGLE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve template.' });
  }
});

// POST /api/documents/templates (create reusable template)
router.post('/templates', requireAuth, async (req, res) => {
  try {
    const {
      name,
      type = 'Event Report',
      design_layout = 'centered_report',
      header_title = 'EVENT REPORT',
      header_subtitle = 'CSE – STIC · Innovate • Sustain • Impact',
      show_logo = 1,
      logo_align = 'center',
      show_date = 1,
      default_date_label = 'Date:',
      show_recipient = 1,
      default_recipient = '',
      show_subject = 1,
      default_subject = '',
      default_matter = '',
      show_signature = 1,
      signature_salutation = 'Regards,',
      signature_name = 'CSE – STIC',
      signature_title = 'Sustainable Technology & Innovation Club',
      footer_text = 'CSE – STIC · Department of Computer Science & Engineering · Innovate • Sustain • Impact'
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Template name is required.' });
    }

    const insert = db.prepare(`
      INSERT INTO document_templates (
        name, type, design_layout, header_title, header_subtitle,
        show_logo, logo_align, show_date, default_date_label,
        show_recipient, default_recipient, show_subject, default_subject,
        default_matter, show_signature, signature_salutation, signature_name, signature_title,
        footer_text, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = await insert.run(
      name.trim(),
      type,
      design_layout,
      header_title,
      header_subtitle,
      show_logo ? 1 : 0,
      logo_align,
      show_date ? 1 : 0,
      default_date_label,
      show_recipient ? 1 : 0,
      default_recipient,
      show_subject ? 1 : 0,
      default_subject,
      default_matter,
      show_signature ? 1 : 0,
      signature_salutation,
      signature_name,
      signature_title,
      footer_text,
      req.user.username || 'admin'
    );

    const created = await db.prepare('SELECT * FROM document_templates WHERE id = ?').get(result.lastInsertRowid);
    logActivity(req, {
      department: 'Content & Documentation',
      action: 'Created',
      change: `Created document template "${name}" (${type})`,
      new_value: { name, type, design_layout, header_title }
    });

    return res.status(201).json({ success: true, message: 'Template created successfully.', data: created });
  } catch (err) {
    console.error('[TEMPLATE CREATE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to create template.' });
  }
});

// PUT /api/documents/templates/:id (edit template)
router.put('/templates/:id', requireAuth, async (req, res) => {
  try {
    const templateId = req.params.id;
    const existing = await db.prepare('SELECT * FROM document_templates WHERE id = ?').get(templateId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Template not found.' });
    }

    const {
      name,
      type,
      design_layout,
      header_title,
      header_subtitle,
      show_logo,
      logo_align,
      show_date,
      default_date_label,
      show_recipient,
      default_recipient,
      show_subject,
      default_subject,
      default_matter,
      show_signature,
      signature_salutation,
      signature_name,
      signature_title,
      footer_text
    } = req.body;

    const update = db.prepare(`
      UPDATE document_templates SET
        name = COALESCE(?, name),
        type = COALESCE(?, type),
        design_layout = COALESCE(?, design_layout),
        header_title = COALESCE(?, header_title),
        header_subtitle = COALESCE(?, header_subtitle),
        show_logo = COALESCE(?, show_logo),
        logo_align = COALESCE(?, logo_align),
        show_date = COALESCE(?, show_date),
        default_date_label = COALESCE(?, default_date_label),
        show_recipient = COALESCE(?, show_recipient),
        default_recipient = COALESCE(?, default_recipient),
        show_subject = COALESCE(?, show_subject),
        default_subject = COALESCE(?, default_subject),
        default_matter = COALESCE(?, default_matter),
        show_signature = COALESCE(?, show_signature),
        signature_salutation = COALESCE(?, signature_salutation),
        signature_name = COALESCE(?, signature_name),
        signature_title = COALESCE(?, signature_title),
        footer_text = COALESCE(?, footer_text),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);

    await update.run(
      name !== undefined ? name.trim() : null,
      type !== undefined ? type : null,
      design_layout !== undefined ? design_layout : null,
      header_title !== undefined ? header_title : null,
      header_subtitle !== undefined ? header_subtitle : null,
      show_logo !== undefined ? (show_logo ? 1 : 0) : null,
      logo_align !== undefined ? logo_align : null,
      show_date !== undefined ? (show_date ? 1 : 0) : null,
      default_date_label !== undefined ? default_date_label : null,
      show_recipient !== undefined ? (show_recipient ? 1 : 0) : null,
      default_recipient !== undefined ? default_recipient : null,
      show_subject !== undefined ? (show_subject ? 1 : 0) : null,
      default_subject !== undefined ? default_subject : null,
      default_matter !== undefined ? default_matter : null,
      show_signature !== undefined ? (show_signature ? 1 : 0) : null,
      signature_salutation !== undefined ? signature_salutation : null,
      signature_name !== undefined ? signature_name : null,
      signature_title !== undefined ? signature_title : null,
      footer_text !== undefined ? footer_text : null,
      templateId
    );

    const updated = await db.prepare('SELECT * FROM document_templates WHERE id = ?').get(templateId);

    logActivity(req, {
      department: 'Content & Documentation',
      action: 'Updated',
      change: `Updated document template "${updated.name}"`,
      previous_value: existing,
      new_value: updated
    });

    return res.json({ success: true, message: 'Template updated successfully.', data: updated });
  } catch (err) {
    console.error('[TEMPLATE UPDATE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to update template.' });
  }
});

// DELETE /api/documents/templates/:id (delete template)
router.delete('/templates/:id', requireAuth, async (req, res) => {
  try {
    const templateId = req.params.id;
    const existing = await db.prepare('SELECT * FROM document_templates WHERE id = ?').get(templateId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Template not found.' });
    }
    if (Number(existing.is_default) === 1) {
      return res.status(403).json({ success: false, message: 'Protected default template cannot be deleted.' });
    }

    await db.prepare('DELETE FROM document_templates WHERE id = ?').run(templateId);

    logActivity(req, {
      department: 'Content & Documentation',
      action: 'Deleted',
      change: `Deleted document template "${existing.name}"`,
      previous_value: existing
    });

    return res.json({ success: true, message: 'Template deleted successfully.' });
  } catch (err) {
    console.error('[TEMPLATE DELETE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to delete template.' });
  }
});

function parseDraftRow(row) {
  if (!row) return null;
  let parsedResult = null;
  let parsedReportData = null;
  if (row.generated_result) {
    try {
      parsedResult = typeof row.generated_result === 'string' ? JSON.parse(row.generated_result) : row.generated_result;
    } catch {
      parsedResult = null;
    }
  }
  if (row.report_data) {
    try {
      parsedReportData = typeof row.report_data === 'string' ? JSON.parse(row.report_data) : row.report_data;
    } catch {
      parsedReportData = null;
    }
  }
  return {
    ...row,
    outcome_mapping: normalizeOutcomeMapping(row.outcome_mapping),
    report_data: parsedReportData,
    generated_result: parsedResult
  };
}

// ============================================================
// DOCUMENT DRAFTS (PERSIST REPORT STATE + OUTCOME MAPPING)
// ============================================================
router.get('/drafts', requireAuth, async (req, res) => {
  try {
    const { program_id } = req.query;
    let query = `
      SELECT dd.*, p.name as program_name, p.program_code
      FROM document_drafts dd
      LEFT JOIN programs p ON dd.program_id = p.id
    `;
    const params = [];
    if (program_id && program_id !== '__general__') {
      query += ' WHERE dd.program_id = ?';
      params.push(Number(program_id));
    }
    query += ' ORDER BY dd.updated_at DESC, dd.id DESC';
    const rows = await db.prepare(query).all(...params);
    return res.json({ success: true, count: rows.length, data: rows.map(parseDraftRow) });
  } catch (err) {
    console.error('[DOCUMENT DRAFTS GET ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to load document drafts.' });
  }
});

router.post('/drafts', requireAuth, async (req, res) => {
  try {
    const {
      program_id = null,
      title = '',
      category = 'Report',
      output_format = 'docx',
      matter = '',
      outcome_mapping = null,
      report_data = null,
      generated_result = null
    } = req.body || {};

    const cleanProgId = program_id && program_id !== '__general__' ? Number(program_id) : null;
    const cleanMapping = normalizeOutcomeMapping(outcome_mapping);
    const cleanFormat = String(output_format || 'docx').toLowerCase() === 'pdf' ? 'pdf' : 'docx';
    const cleanTitle = String(title || '').trim() || 'Untitled Event Report';
    const userLabel = req.user?.username || 'admin';

    const result = await db.prepare(`
      INSERT INTO document_drafts (
        program_id, title, category, output_format, matter,
        outcome_mapping, report_data, generated_result, created_by, updated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      cleanProgId,
      cleanTitle,
      String(category || 'Report').trim(),
      cleanFormat,
      String(matter || ''),
      JSON.stringify(cleanMapping),
      report_data ? JSON.stringify(report_data) : null,
      generated_result ? JSON.stringify(generated_result) : null,
      userLabel,
      userLabel
    );

    const created = await db.prepare(`
      SELECT dd.*, p.name as program_name, p.program_code
      FROM document_drafts dd
      LEFT JOIN programs p ON dd.program_id = p.id
      WHERE dd.id = ?
    `).get(result.lastInsertRowid);

    logActivity(req, {
      department: 'Content & Documentation',
      action: 'Created',
      change: `Saved document draft "${cleanTitle}"`,
      new_value: { id: result.lastInsertRowid, title: cleanTitle, program_id: cleanProgId }
    });

    return res.status(201).json({ success: true, message: 'Document draft saved.', data: parseDraftRow(created) });
  } catch (err) {
    console.error('[DOCUMENT DRAFT CREATE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to save document draft.' });
  }
});

router.put('/drafts/:id', requireAuth, async (req, res) => {
  try {
    const draftId = Number(req.params.id);
    const existing = await db.prepare('SELECT * FROM document_drafts WHERE id = ?').get(draftId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Draft not found.' });
    }

    const {
      program_id,
      title,
      category,
      output_format,
      matter,
      outcome_mapping,
      report_data,
      generated_result
    } = req.body || {};

    const cleanProgId = program_id !== undefined
      ? (program_id && program_id !== '__general__' ? Number(program_id) : null)
      : existing.program_id;
    const cleanMapping = outcome_mapping !== undefined
      ? normalizeOutcomeMapping(outcome_mapping)
      : normalizeOutcomeMapping(existing.outcome_mapping);
    const cleanFormat = output_format !== undefined
      ? (String(output_format).toLowerCase() === 'pdf' ? 'pdf' : 'docx')
      : (existing.output_format || 'docx');
    const cleanTitle = title !== undefined ? (String(title).trim() || existing.title || 'Untitled Event Report') : existing.title;
    const cleanMatter = matter !== undefined ? String(matter) : (existing.matter || '');
    const cleanCategory = category !== undefined ? String(category || 'Report').trim() : (existing.category || 'Report');
    const serializedReportData = report_data !== undefined
      ? (report_data ? JSON.stringify(report_data) : null)
      : existing.report_data;
    const serializedResult = generated_result !== undefined
      ? (generated_result ? JSON.stringify(generated_result) : null)
      : existing.generated_result;

    await db.prepare(`
      UPDATE document_drafts SET
        program_id = ?,
        title = ?,
        category = ?,
        output_format = ?,
        matter = ?,
        outcome_mapping = ?,
        report_data = ?,
        generated_result = ?,
        updated_by = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      cleanProgId,
      cleanTitle,
      cleanCategory,
      cleanFormat,
      cleanMatter,
      JSON.stringify(cleanMapping),
      serializedReportData,
      serializedResult,
      req.user?.username || 'admin',
      draftId
    );

    const updated = await db.prepare(`
      SELECT dd.*, p.name as program_name, p.program_code
      FROM document_drafts dd
      LEFT JOIN programs p ON dd.program_id = p.id
      WHERE dd.id = ?
    `).get(draftId);

    return res.json({ success: true, message: 'Document draft updated.', data: parseDraftRow(updated) });
  } catch (err) {
    console.error('[DOCUMENT DRAFT UPDATE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to update document draft.' });
  }
});

router.delete('/drafts/:id', requireAuth, async (req, res) => {
  try {
    const draftId = Number(req.params.id);
    const existing = await db.prepare('SELECT * FROM document_drafts WHERE id = ?').get(draftId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Draft not found.' });
    }
    await db.prepare('DELETE FROM document_drafts WHERE id = ?').run(draftId);
    return res.json({ success: true, message: 'Document draft deleted.' });
  } catch (err) {
    console.error('[DOCUMENT DRAFT DELETE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to delete document draft.' });
  }
});

// GET /api/documents (list with filters)
router.get('/', requireAuth, async (req, res) => {
  try {
    const { program_id, category, search, file_type } = req.query;

    let query = `
      SELECT d.*, p.name as program_name, p.program_code
      FROM documents d
      LEFT JOIN programs p ON d.program_id = p.id
      WHERE 1=1
    `;
    const params = [];

    if (program_id) {
      if (program_id === 'global') {
        query += ` AND d.program_id IS NULL`;
      } else {
        query += ` AND d.program_id = ?`;
        params.push(Number(program_id));
      }
    }

    if (category) {
      query += ` AND d.category = ?`;
      params.push(category);
    }

    if (file_type) {
      query += ` AND d.file_type = ?`;
      params.push(file_type);
    }

    if (search && search.trim()) {
      query += ` AND (d.title LIKE ? OR d.description LIKE ? OR d.file_name LIKE ? OR d.category LIKE ?)`;
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }

    query += ` ORDER BY d.id DESC`;

    const docs = await db.prepare(query).all(...params);
    return res.json({ success: true, count: docs.length, data: docs });
  } catch (err) {
    console.error('[DOCUMENTS GET ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve documents.' });
  }
});

// POST /api/documents (upload document file; title optional -> defaults cleanly to filename)
router.post('/', requireAuth, upload.single('file'), async (req, res) => {
  try {
    const { title, description, category, program_id } = req.body;
    const cleanTitle = (title && title.trim())
      ? title.trim()
      : (req.file ? req.file.originalname.replace(/\.[^/.]+$/, '') : 'Program Document');

    let fileUrl = '';
    let fileName = '';
    let fileSize = 0;
    let fileType = 'unknown';

    if (req.file) {
      fileName = req.file.originalname;
      fileSize = req.file.size;
      const ext = path.extname(req.file.originalname).replace('.', '').toLowerCase();
      fileType = ext;
      fileUrl = await saveUploadedFile(req.file, 'documents');
    } else if (req.body.file_url) {
      fileUrl = req.body.file_url.trim();
      fileName = path.basename(fileUrl);
      fileType = path.extname(fileUrl).replace('.', '').toLowerCase() || 'link';
    } else {
      return res.status(400).json({ success: false, message: 'Please select a document file to upload.' });
    }

    const progId = program_id ? Number(program_id) : null;
    const cat = category || 'Report';

    const result = await db.prepare(`
      INSERT INTO documents (
        program_id, title, description, file_url, file_name, 
        file_size, file_type, category, uploaded_by, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(
      progId,
      cleanTitle,
      description ? description.trim() : null,
      fileUrl,
      fileName,
      fileSize,
      fileType,
      cat,
      req.user.username
    );

    const docId = result.lastInsertRowid;
    const created = await db.prepare('SELECT * FROM documents WHERE id = ?').get(docId);

    logActivity(req, {
      department: 'Content & Documentation',
      action: 'Created',
      change: `Uploaded document "${cleanTitle}" (${fileName})`,
      new_value: { title: cleanTitle, fileName, category: cat, program_id: progId }
    });

    return res.status(201).json({
      success: true,
      message: 'Document uploaded successfully.',
      data: created
    });
  } catch (err) {
    console.error('[DOCUMENT CREATE ERROR]', err);
    return res.status(500).json({ success: false, message: err.message || 'Failed to upload document.' });
  }
});

// PUT /api/documents/:id (edit document metadata)
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const docId = Number(req.params.id);
    const existing = await db.prepare('SELECT * FROM documents WHERE id = ?').get(docId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Document not found.' });
    }

    const { title, description, category, program_id } = req.body;

    await db.prepare(`
      UPDATE documents SET
        title = COALESCE(?, title),
        description = ?,
        category = COALESCE(?, category),
        program_id = ?
      WHERE id = ?
    `).run(
      title ? title.trim() : null,
      description !== undefined ? description : existing.description,
      category || null,
      program_id !== undefined ? (program_id ? Number(program_id) : null) : existing.program_id,
      docId
    );

    const updated = await db.prepare('SELECT * FROM documents WHERE id = ?').get(docId);

    logActivity(req, {
      department: 'Content & Documentation',
      action: 'Updated',
      change: `Updated document #${docId} ("${updated.title}")`,
      previous_value: existing,
      new_value: updated
    });

    return res.json({ success: true, message: 'Document updated successfully.', data: updated });
  } catch (err) {
    console.error('[DOCUMENT UPDATE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to update document.' });
  }
});

// Helper: Resolve document buffer from disk, cloud URL, or seeded charter fallback
async function resolveDocumentBuffer(doc) {
  if (!doc || !doc.file_url) return null;

  if (/^https?:\/\//i.test(doc.file_url)) {
    try {
      const res = await fetch(doc.file_url);
      if (res.ok) return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      console.error('[DOCUMENT CLOUD FETCH ERROR]', e.message);
    }
  } else if (doc.file_url.startsWith('/uploads/') || doc.file_url.includes('/api/ai/generated/')) {
    const rel = doc.file_url.startsWith('/uploads/')
      ? doc.file_url.replace('/uploads/', '')
      : `generated/${decodeURIComponent(doc.file_url.split('/api/ai/generated/')[1].split('?')[0])}`;
    const candidates = [
      path.join(uploadsBase, rel),
      path.join(uploadsBase, 'documents', path.basename(rel)),
      path.join(uploadsBase, 'generated', path.basename(rel)),
      path.join(uploadsBase, path.basename(rel))
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return fs.readFileSync(candidate);
      }
    }
  }

  // Fallback for seeded demo STIC Charter when local disk is fresh
  if (doc.file_name === 'STIC_Charter_2026.pdf' || (doc.title && doc.title.includes('STIC Club Official Charter'))) {
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595.28, 841.89]);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

    page.drawText('CSE - STIC | SRIT (AUTONOMOUS)', { x: 52, y: 780, size: 12, font: fontBold, color: rgb(0.92, 0.35, 0.05) });
    page.drawText('STIC Club Official Charter & Operational Guidelines 2026', { x: 52, y: 750, size: 18, font: fontBold, color: rgb(0.06, 0.09, 0.16) });
    const lines = [
      'Club Vision:',
      'To empower Computer Science students to design technology-driven solutions that address',
      'real-world problems aligned with the United Nations Sustainable Development Goals (SDGs).',
      '',
      'Core Objectives:',
      '1. Promote socially responsible computing across campus and community projects.',
      '2. Encourage innovation, research publications, and student entrepreneurship.',
      '3. Apply AI, Data Analytics, IoT, and Software Engineering to societal challenges.',
      '4. Align every club initiative and hackathon with global sustainability goals.',
      '',
      'Governance & Wings:',
      'Technical Wing | Operations & Logistics | Finance & Accounts | Media & Design | Outreach'
    ];
    let y = 705;
    for (const line of lines) {
      page.drawText(line, { x: 52, y, size: 11, font: line.endsWith(':') ? fontBold : font, color: rgb(0.15, 0.2, 0.28) });
      y -= 20;
    }
    return Buffer.from(await pdfDoc.save());
  }

  return null;
}

function getMimeType(extOrName) {
  const ext = String(extOrName || '').split('.').pop().toLowerCase();
  const map = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    jfif: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    bmp: 'image/bmp',
    avif: 'image/avif',
    svg: 'image/svg+xml',
    html: 'text/html; charset=utf-8',
    htm: 'text/html; charset=utf-8',
    txt: 'text/plain; charset=utf-8',
    md: 'text/plain; charset=utf-8',
    csv: 'text/csv; charset=utf-8',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  };
  return map[ext] || 'application/octet-stream';
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    });
}

function resolveZipEntryCaseInsensitive(zip, entryPath) {
  if (zip.files[entryPath]) return zip.files[entryPath];
  const lower = entryPath.toLowerCase();
  const matchedKey = Object.keys(zip.files).find((k) => k.toLowerCase() === lower);
  return matchedKey ? zip.files[matchedKey] : null;
}

function buildZipMediaMap(zip, relsPath, baseFolder) {
  const ridMap = {};
  const imageExts = new Set(['png', 'jpg', 'jpeg', 'jfif', 'webp', 'gif', 'bmp', 'avif', 'svg']);
  const relsFile = resolveZipEntryCaseInsensitive(zip, relsPath);
  if (!relsFile) return ridMap;

  const relsXml = relsFile.asText();
  for (const m of relsXml.matchAll(/<Relationship\b([^>]+?)\/?>/gi)) {
    const attrs = m[1] || '';
    const idMatch = attrs.match(/\bId=["']([^"']+)["']/i);
    const targetMatch = attrs.match(/\bTarget=["']([^"']+)["']/i);
    const typeMatch = attrs.match(/\bType=["']([^"']+)["']/i);
    const modeMatch = attrs.match(/\bTargetMode=["']([^"']+)["']/i);
    if (!idMatch || !targetMatch) continue;

    const rId = idMatch[1];
    const target = targetMatch[1];
    const relType = (typeMatch?.[1] || '').toLowerCase();
    if (relType && !relType.includes('/image') && !imageExts.has(path.extname(target).replace('.', '').toLowerCase())) {
      continue;
    }

    if (modeMatch?.[1]?.toLowerCase() === 'external') {
      if (/^https?:\/\//i.test(target)) {
        ridMap[rId] = { src: target, name: path.basename(target), zipPath: null };
      }
      continue;
    }

    const cleanTarget = target.startsWith('/')
      ? target.slice(1)
      : path.posix.normalize(`${baseFolder}/${target}`);
    const entry = resolveZipEntryCaseInsensitive(zip, cleanTarget);
    if (!entry || entry.dir) continue;

    const ext = path.extname(cleanTarget).replace('.', '').toLowerCase();
    if (!imageExts.has(ext)) continue;

    try {
      const imgBuf = entry.asNodeBuffer();
      const mime = getMimeType(ext);
      ridMap[rId] = {
        src: `data:${mime};base64,${imgBuf.toString('base64')}`,
        name: path.basename(cleanTarget),
        zipPath: entry.name.toLowerCase()
      };
    } catch {}
  }
  return ridMap;
}

function extractRichXmlParagraphs(xml, ridMap, usedZipPaths) {
  const blocks = [];
  const textLines = [];
  const cleanedXml = String(xml || '').replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/gi, '');
  const chunks = cleanedXml.split(/<\/w:p>/i);

  for (const chunk of chunks) {
    const seenParaRids = new Set();
    const paraImages = [];
    for (const imgMatch of chunk.matchAll(/\b(?:r:embed|r:id|r:link)=["'](rId[^"']+)["']/gi)) {
      const rId = imgMatch[1];
      if (!rId || seenParaRids.has(rId)) continue;
      const media = ridMap[rId];
      if (media?.src) {
        seenParaRids.add(rId);
        if (media.zipPath) usedZipPaths.add(media.zipPath);
        paraImages.push({ type: 'image', src: media.src, name: media.name });
      }
    }

    const isHeading =
      /<w:pStyle\b[^>]*w:val=["']Heading\d*["']/i.test(chunk) ||
      (/<w:b\b/i.test(chunk) && /<w:jc\b[^>]*w:val=["']center["']/i.test(chunk));

    const plainText = decodeXmlEntities(
      chunk
        .replace(/<w:instrText\b[^>]*>[\s\S]*?<\/w:instrText>/gi, ' ')
        .replace(/<w:br[^>]*\/>/gi, '\n')
        .replace(/<w:tab[^>]*\/>/gi, '  ')
        .replace(/<[^>]+>/g, '')
    )
      .replace(/[ \t]+\n/g, '\n')
      .trim();

    if (plainText) {
      textLines.push(plainText);
      blocks.push({
        type: isHeading && plainText.length <= 140 ? 'heading' : 'text',
        text: plainText
      });
    }
    for (const imgBlock of paraImages) {
      blocks.push(imgBlock);
    }
  }

  return { blocks, textLines };
}

function extractDocxRichPreview(buffer) {
  const zip = new PizZip(buffer);
  const ridMap = buildZipMediaMap(zip, 'word/_rels/document.xml.rels', 'word');
  const usedZipPaths = new Set();

  const docEntry = resolveZipEntryCaseInsensitive(zip, 'word/document.xml');
  const docXml = docEntry ? docEntry.asText() : '';
  const { blocks, textLines } = extractRichXmlParagraphs(docXml, ridMap, usedZipPaths);

  // Also capture any images in headers/footers or unreferenced word/media files
  const imageExts = new Set(['png', 'jpg', 'jpeg', 'jfif', 'webp', 'gif', 'bmp', 'avif', 'svg']);
  const extraImages = [];
  Object.keys(zip.files)
    .filter((f) => /^word\/media\//i.test(f) && !zip.files[f].dir)
    .sort()
    .forEach((f) => {
      const lower = f.toLowerCase();
      if (usedZipPaths.has(lower)) return;
      const ext = path.extname(f).replace('.', '').toLowerCase();
      if (!imageExts.has(ext)) return;
      try {
        const imgBuf = zip.files[f].asNodeBuffer();
        extraImages.push({
          type: 'image',
          src: `data:${getMimeType(ext)};base64,${imgBuf.toString('base64')}`,
          name: path.basename(f)
        });
      } catch {}
    });

  if (extraImages.length > 0) {
    if (blocks.length > 0) {
      blocks.push({ type: 'heading', text: 'Document Images & Embedded Pictures' });
    }
    blocks.push(...extraImages);
  }

  const extractedImages = blocks.filter((b) => b.type === 'image').map(({ src, name }) => ({ src, name }));
  return {
    blocks,
    extractedImages,
    extractedText: textLines.join('\n\n')
  };
}

function extractPptxRichPreview(buffer) {
  const zip = new PizZip(buffer);
  const blocks = [];
  const textLines = [];
  const slideNames = Object.keys(zip.files)
    .filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));

  slideNames.forEach((slidePath, i) => {
    const slideFileName = path.basename(slidePath);
    const relsPath = `ppt/slides/_rels/${slideFileName}.rels`;
    const ridMap = buildZipMediaMap(zip, relsPath, 'ppt/slides');
    const xml = zip.files[slidePath].asText();
    const slideHeading = `Slide ${i + 1}`;
    blocks.push({ type: 'heading', text: slideHeading });

    const lines = xml
      .split(/<\/a:p>/i)
      .map((p) => decodeXmlEntities(p.replace(/<[^>]+>/g, '')).trim())
      .filter(Boolean);
    if (lines.length > 0) {
      const bodyText = lines.join('\n');
      blocks.push({ type: 'text', text: bodyText });
      textLines.push(`--- ${slideHeading} ---\n${bodyText}`);
    } else {
      textLines.push(`--- ${slideHeading} ---`);
    }

    const seenRids = new Set();
    for (const imgMatch of xml.matchAll(/\b(?:r:embed|r:id|r:link)=["'](rId[^"']+)["']/gi)) {
      const rId = imgMatch[1];
      if (!rId || seenRids.has(rId)) continue;
      const media = ridMap[rId];
      if (media?.src) {
        seenRids.add(rId);
        blocks.push({ type: 'image', src: media.src, name: media.name });
      }
    }
  });

  const extractedImages = blocks.filter((b) => b.type === 'image').map(({ src, name }) => ({ src, name }));
  return {
    blocks,
    extractedImages,
    extractedText: textLines.join('\n\n')
  };
}

// GET /api/documents/:id/open — serve file inline or as attachment download
router.get('/:id/open', requireAuth, async (req, res) => {
  try {
    const docId = Number(req.params.id);
    const doc = await db.prepare('SELECT * FROM documents WHERE id = ?').get(docId);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Document not found.' });
    }

    const buffer = await resolveDocumentBuffer(doc);
    if (!buffer || buffer.length === 0) {
      return res.status(404).json({ success: false, message: 'Document file not found in storage.' });
    }

    const mimeType = getMimeType(doc.file_type || doc.file_name);
    const safeName = (doc.file_name || 'document').replace(/[^a-zA-Z0-9._ -]/g, '_');
    const isDownload = req.query.download === '1' || req.query.download === 'true';
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Content-Disposition', `${isDownload ? 'attachment' : 'inline'}; filename="${safeName}"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.send(buffer);
  } catch (err) {
    console.error('[DOCUMENT OPEN ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to open document.' });
  }
});

// GET /api/documents/:id/preview — extract structured preview for docx/pptx/txt or signal inline preview for pdf/image
router.get('/:id/preview', requireAuth, async (req, res) => {
  try {
    const docId = Number(req.params.id);
    const doc = await db.prepare(`
      SELECT d.*, p.name as program_name, p.program_code
      FROM documents d
      LEFT JOIN programs p ON d.program_id = p.id
      WHERE d.id = ?
    `).get(docId);

    if (!doc) {
      return res.status(404).json({ success: false, message: 'Document not found.' });
    }

    const ext = String(doc.file_type || path.extname(doc.file_name || '').replace('.', '')).toLowerCase();
    const inlineTypes = ['pdf', 'png', 'jpg', 'jpeg', 'jfif', 'webp', 'gif', 'bmp', 'avif', 'svg', 'html', 'htm'];

    if (inlineTypes.includes(ext)) {
      return res.json({
        success: true,
        data: {
          previewType: ext === 'pdf' ? 'pdf' : ext === 'html' || ext === 'htm' ? 'html' : 'image',
          ext,
          mimeType: getMimeType(ext),
          doc
        }
      });
    }

    const buffer = await resolveDocumentBuffer(doc);
    if (!buffer) {
      return res.status(404).json({ success: false, message: 'Document file not found in storage.' });
    }

    let extractedText = '';
    let blocks = [];
    let extractedImages = [];
    if (ext === 'docx') {
      const rich = extractDocxRichPreview(buffer);
      extractedText = rich.extractedText;
      blocks = rich.blocks;
      extractedImages = rich.extractedImages;
    } else if (ext === 'pptx') {
      const rich = extractPptxRichPreview(buffer);
      extractedText = rich.extractedText;
      blocks = rich.blocks;
      extractedImages = rich.extractedImages;
    } else {
      extractedText = buffer.toString('utf8');
      if (extractedText.trim()) {
        blocks = [{ type: 'text', text: extractedText }];
      }
    }

    return res.json({
      success: true,
      data: {
        previewType: 'text',
        ext,
        extractedText: extractedText || (extractedImages.length > 0 ? `${extractedImages.length} embedded picture(s) found.` : 'No readable text content found in this file. Click Download to open in desktop software.'),
        blocks,
        extractedImages,
        doc
      }
    });
  } catch (err) {
    console.error('[DOCUMENT PREVIEW ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to load document preview.' });
  }
});

// DELETE /api/documents/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const docId = Number(req.params.id);
    const existing = await db.prepare('SELECT * FROM documents WHERE id = ?').get(docId);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Document not found.' });
    }

    await removeStoredFile(existing.file_url);

    await db.prepare('DELETE FROM documents WHERE id = ?').run(docId);

    logActivity(req, {
      department: 'Content & Documentation',
      action: 'Deleted',
      change: `Deleted document #${docId} ("${existing.title}")`,
      previous_value: existing
    });

    return res.json({ success: true, message: 'Document deleted successfully.' });
  } catch (err) {
    console.error('[DOCUMENT DELETE ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to delete document.' });
  }
});

module.exports = router;
