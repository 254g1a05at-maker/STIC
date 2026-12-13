const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { db } = require('../db');
const { requireAuth } = require('../auth');
const { logActivity } = require('../activity');
const { upload, saveBufferFile } = require('../upload');

const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
const OPENAI_MODEL = 'gpt-4o-mini';

async function resolveOpenAiKey() {
  const envKey = (process.env.OPENAI_API_KEY || '').trim();
  if (envKey) return { key: envKey, source: 'environment' };
  try {
    const row = await db.prepare("SELECT value FROM club_settings WHERE key = 'stic_ai_api_key'").get();
    const dbKey = row?.value ? String(row.value).trim() : '';
    if (dbKey) return { key: dbKey, source: 'database' };
  } catch (err) {
    console.warn('[STIC AI] Failed reading DB key:', err.message);
  }
  return { key: '', source: null };
}

async function callChatGpt({ systemPrompt, userPrompt, jsonMode = true, maxTokens = 2000, temperature = 0.45 }) {
  const { key } = await resolveOpenAiKey();
  if (!key) {
    const err = new Error('Stic AI API key is not configured yet. Please configure your OpenAI API key.');
    err.status = 400;
    err.code = 'MISSING_API_KEY';
    throw err;
  }

  const body = {
    model: OPENAI_MODEL,
    temperature,
    max_tokens: maxTokens,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ]
  };
  if (jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const response = await fetch(OPENAI_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`
    },
    body: JSON.stringify(body)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const apiMsg = data?.error?.message || `OpenAI API returned status ${response.status}`;
    const err = new Error(apiMsg);
    err.status = response.status === 401 ? 401 : response.status === 429 ? 429 : 502;
    err.code = response.status === 401 ? 'INVALID_API_KEY' : 'OPENAI_ERROR';
    throw err;
  }

  const rawText = data?.choices?.[0]?.message?.content || '';
  if (!jsonMode) return rawText;

  try {
    return JSON.parse(rawText);
  } catch {
    const start = rawText.indexOf('{');
    const end = rawText.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(rawText.slice(start, end + 1));
    }
    throw new Error('Stic AI returned an unexpected response format. Please try again.');
  }
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function extractTemplateContext(filePath, ext) {
  const result = { placeholders: [], textSnippet: '', hasPlaceholders: false };
  try {
    const buf = fs.readFileSync(filePath);
    const placeholderSet = new Set();

    if (ext === 'docx' || ext === 'pptx') {
      const zip = new PizZip(buf);
      const chunks = [];
      Object.keys(zip.files).forEach((name) => {
        if ((name.startsWith('word/') || name.startsWith('ppt/')) && name.endsWith('.xml')) {
          const xml = zip.files[name].asText();
          const stripped = xml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          if (stripped) chunks.push(stripped);

          for (const m of stripped.matchAll(/\{\{\s*([A-Za-z0-9_.\-]+)\s*\}\}/g)) {
            if (m[1]) placeholderSet.add(m[1].trim());
          }
          for (const m of stripped.matchAll(/\[\[\s*([A-Za-z0-9_.\- ]+)\s*\]\]/g)) {
            if (m[1]) placeholderSet.add(m[1].trim());
          }
        }
      });
      result.textSnippet = chunks.join('\n').slice(0, 2600);
    } else if (ext === 'txt' || ext === 'md' || ext === 'html' || ext === 'rtf') {
      const text = buf.toString('utf8');
      result.textSnippet = text.slice(0, 2600);
      for (const m of text.matchAll(/\{\{\s*([A-Za-z0-9_.\-]+)\s*\}\}/g)) {
        if (m[1]) placeholderSet.add(m[1].trim());
      }
    } else if (ext === 'pdf') {
      const raw = buf.toString('latin1');
      for (const m of raw.matchAll(/\{\{\s*([A-Za-z0-9_.\-]+)\s*\}\}/g)) {
        if (m[1]) placeholderSet.add(m[1].trim());
      }
      result.textSnippet = 'Uploaded PDF Template file (preserve uploaded template pages and append formatted AI content).';
    }

    result.placeholders = Array.from(placeholderSet);
    result.hasPlaceholders = result.placeholders.length > 0;
  } catch (err) {
    console.warn('[STIC AI TEMPLATE INSPECT WARN]', err.message);
  }
  return result;
}

function buildFreshDocxBuffer({ title, content, programLabel }) {
  const zip = new PizZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );
  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`
  );

  const lines = String(content || '').split(/\r?\n/);
  const paraXml = [
    `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="EA580C"/><w:sz w:val="28"/></w:rPr><w:t>CSE – STIC · SRIT (Autonomous)</w:t></w:r></w:p>`,
    `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="0F172A"/><w:sz w:val="32"/></w:rPr><w:t>${escapeXml(title)}</w:t></w:r></w:p>`,
    programLabel
      ? `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:i/><w:color w:val="475569"/><w:sz w:val="20"/></w:rPr><w:t>Program: ${escapeXml(programLabel)} • Date: ${escapeXml(new Date().toLocaleDateString('en-IN'))}</w:t></w:r></w:p>`
      : '',
    `<w:p><w:r><w:t></w:t></w:r></w:p>`
  ];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      paraXml.push(`<w:p><w:r><w:t></w:t></w:r></w:p>`);
    } else if (/^#{1,3}\s+/.test(trimmed) || (/^[A-Z0-9\s:&/\-]{4,60}$/.test(trimmed) && !trimmed.endsWith('.'))) {
      const cleanHeading = trimmed.replace(/^#{1,3}\s+/, '');
      paraXml.push(
        `<w:p><w:pPr><w:spacing w:before="160" w:after="60"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="C2410C"/><w:sz w:val="24"/></w:rPr><w:t>${escapeXml(cleanHeading)}</w:t></w:r></w:p>`
      );
    } else {
      paraXml.push(
        `<w:p><w:pPr><w:spacing w:after="80"/></w:pPr><w:r><w:rPr><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`
      );
    }
  }

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paraXml.filter(Boolean).join('\n    ')}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>`
  );

  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function injectIntoExistingDocx(fileBuffer, { title, formattedContent, placeholderValues = {}, hasPlaceholders }) {
  const templateData = {
    ...placeholderValues,
    TITLE: title,
    EVENT_NAME: placeholderValues.EVENT_NAME || title,
    MATTER: formattedContent,
    CONTENT: formattedContent,
    BODY: formattedContent,
    DESCRIPTION: formattedContent,
    TEXT: formattedContent,
    DATE: placeholderValues.DATE || new Date().toLocaleDateString('en-IN')
  };

  if (hasPlaceholders) {
    try {
      const zip = new PizZip(fileBuffer);
      const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true });
      doc.render(templateData);
      return doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' });
    } catch (err) {
      console.warn('[DOCXTEMPLATER RENDER FALLBACK]', err.message);
    }
  }

  const zip = new PizZip(fileBuffer);
  let replacedAny = false;

  Object.keys(zip.files).forEach((fileName) => {
    if (fileName.startsWith('word/') && fileName.endsWith('.xml')) {
      let xml = zip.files[fileName].asText();
      Object.entries(templateData).forEach(([k, v]) => {
        const safe = escapeXml(String(v || '')).replace(/\r?\n/g, '<w:br/>');
        const reDouble = new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, 'gi');
        const reBracket = new RegExp(`\\[\\[\\s*${k}\\s*\\]\\]`, 'gi');
        if (reDouble.test(xml) || reBracket.test(xml)) replacedAny = true;
        xml = xml.replace(reDouble, safe).replace(reBracket, safe);
      });
      zip.file(fileName, xml);
    }
  });

  // If the uploaded DOCX had no explicit template placeholders, preserve its template layout/header and append the AI content cleanly
  if (!replacedAny && zip.files['word/document.xml']) {
    let docXml = zip.files['word/document.xml'].asText();
    const paragraphs = String(formattedContent || '')
      .split(/\r?\n/)
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return '<w:p><w:r><w:t></w:t></w:r></w:p>';
        if (/^#{1,3}\s+/.test(trimmed)) {
          return `<w:p><w:r><w:rPr><w:b/><w:color w:val="C2410C"/></w:rPr><w:t>${escapeXml(trimmed.replace(/^#{1,3}\s+/, ''))}</w:t></w:r></w:p>`;
        }
        return `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`;
      })
      .join('');

    const sectIdx = docXml.lastIndexOf('<w:sectPr');
    const bodyCloseIdx = docXml.lastIndexOf('</w:body>');
    const insertIdx = sectIdx !== -1 ? sectIdx : bodyCloseIdx;
    if (insertIdx !== -1) {
      const headingXml = `<w:p><w:r><w:rPr><w:b/><w:sz w:val="28"/></w:rPr><w:t>${escapeXml(title)}</w:t></w:r></w:p>`;
      docXml = docXml.slice(0, insertIdx) + headingXml + paragraphs + docXml.slice(insertIdx);
      zip.file('word/document.xml', docXml);
    }
  }

  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function injectIntoExistingPptx(fileBuffer, { title, formattedContent, placeholderValues = {} }) {
  const zip = new PizZip(fileBuffer);
  const templateData = {
    ...placeholderValues,
    TITLE: title,
    MATTER: formattedContent,
    CONTENT: formattedContent,
    BODY: formattedContent,
    DATE: placeholderValues.DATE || new Date().toLocaleDateString('en-IN')
  };

  Object.keys(zip.files).forEach((fileName) => {
    if (fileName.startsWith('ppt/') && (fileName.endsWith('.xml') || fileName.endsWith('.rels'))) {
      let content = zip.files[fileName].asText();
      Object.entries(templateData).forEach(([key, value]) => {
        const val = escapeXml(String(value || '')).replace(/\r?\n/g, '<a:br/>');
        const re = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'gi');
        content = content.replace(re, val);
      });
      zip.file(fileName, content);
    }
  });

  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

async function appendContentToPdf(existingBuffer, { title, formattedContent, programLabel }) {
  const pdfDoc = existingBuffer ? await PDFDocument.load(existingBuffer, { ignoreEncryption: true }) : await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 52;
  const maxLineWidth = pageWidth - margin * 2;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const drawWrapped = (text, size, isBold, colorRgb) => {
    const activeFont = isBold ? fontBold : font;
    const words = String(text || '').replace(/[^\x20-\x7E]/g, ' ').split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      y -= size * 0.8;
      return;
    }

    let line = '';
    const flushLine = (ln) => {
      if (y < margin + 24) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
      page.drawText(ln, { x: margin, y, size, font: activeFont, color: colorRgb });
      y -= size + 5;
    };

    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (activeFont.widthOfTextAtSize(test, size) > maxLineWidth && line) {
        flushLine(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) flushLine(line);
  };

  drawWrapped('CSE - STIC | SRINIVASA RAMANUJAN INSTITUTE OF TECHNOLOGY', 10, true, rgb(0.92, 0.35, 0.05));
  drawWrapped(title || 'STIC Official Document', 16, true, rgb(0.06, 0.09, 0.16));
  if (programLabel) {
    drawWrapped(`Program: ${programLabel} | Generated via Stic AI`, 10, false, rgb(0.35, 0.42, 0.52));
  }
  y -= 10;

  for (const rawLine of String(formattedContent || '').split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      y -= 8;
    } else if (/^#{1,3}\s+/.test(trimmed)) {
      y -= 4;
      drawWrapped(trimmed.replace(/^#{1,3}\s+/, ''), 12, true, rgb(0.76, 0.25, 0.05));
    } else {
      drawWrapped(trimmed, 10.5, false, rgb(0.12, 0.16, 0.23));
    }
  }

  return Buffer.from(await pdfDoc.save());
}

// GET /api/ai/status
router.get('/status', requireAuth, async (req, res) => {
  const { key, source } = await resolveOpenAiKey();
  return res.json({
    success: true,
    configured: Boolean(key),
    source,
    model: OPENAI_MODEL,
    name: 'Stic AI'
  });
});

// POST /api/ai/config — allow saving OpenAI API key into DB settings
router.post('/config', requireAuth, async (req, res) => {
  try {
    const apiKey = String(req.body?.api_key || '').trim();
    if (!apiKey || !apiKey.startsWith('sk-')) {
      return res.status(400).json({ success: false, message: 'Please provide a valid OpenAI API key starting with sk-...' });
    }

    await db.prepare(`
      INSERT INTO club_settings (key, value, updated_at)
      VALUES ('stic_ai_api_key', ?, CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
    `).run(apiKey);

    logActivity(req, {
      department: 'Settings & Security',
      action: 'Updated',
      change: 'Configured Stic AI OpenAI API Key'
    });

    return res.json({ success: true, configured: true, message: 'Stic AI key saved and activated!' });
  } catch (err) {
    console.error('[STIC AI CONFIG ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to save Stic AI configuration.' });
  }
});

// POST /api/ai/evaluate-event — Stic AI Dashboard Event Summary & Alignment Evaluator
router.post('/evaluate-event', requireAuth, async (req, res) => {
  try {
    const eventTitle = String(req.body?.eventTitle || '').trim();
    const eventSummary = String(req.body?.eventSummary || '').trim();

    if (!eventSummary || eventSummary.length < 10) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a meaningful event summary (at least a short sentence) for Stic AI to evaluate.'
      });
    }

    const systemPrompt = `You are "Stic AI", the official executive advisor and alignment auditor for CSE - STIC (Sustainable Technology & Innovation Club) at Srinivasa Ramanujan Institute of Technology (SRIT).

Evaluate the submitted event strictly against these exact CSE-STIC rules:
1. Club Vision: "To empower Computer Science students to design technology-driven solutions that address real-world problems aligned with the United Nations Sustainable Development Goals (SDGs)."
2. Objective 1: "Promote socially responsible computing"
3. Objective 2: "Encourage innovation, research, and entrepreneurship"
4. Objective 3: "Apply AI, Data Analytics, IoT, and Software Engineering to societal challenges"
5. Objective 4: "Align student projects with global sustainability goals"

Be honest, analytical, and accurate: if an event summary is vague, missing UN SDGs, missing CS technology depth, or lacking real-world social/environmental deliverables, score those pillars realistically lower and give concrete improvements tailored directly to this specific event.

Respond strictly with valid JSON matching this exact structure:
{
  "visionPct": <integer 0-100>,
  "obj1Pct": <integer 0-100>,
  "obj2Pct": <integer 0-100>,
  "obj3Pct": <integer 0-100>,
  "obj4Pct": <integer 0-100>,
  "pillarReasons": {
    "vision": "<1 concise sentence explaining why>",
    "obj1": "<1 concise sentence explaining why>",
    "obj2": "<1 concise sentence explaining why>",
    "obj3": "<1 concise sentence explaining why>",
    "obj4": "<1 concise sentence explaining why>"
  },
  "aiSummary": "<3-4 clear executive sentences summarizing what the event gets right, applicable UN SDG numbers (e.g. SDG 4, SDG 9, SDG 13), and the biggest alignment opportunity>",
  "improvedSummary": "<A polished, compelling 3-5 sentence upgraded version of this exact event's summary rewritten by Stic AI to maximize alignment with Club Vision and all 4 Objectives>",
  "improvementPoints": [
    {
      "number": "01",
      "title": "<short specific improvement title>",
      "category": "<e.g. UN SDG Mapping | Core Tech Stack | Socially Responsible Computing | Research & Startup | Sustainability Execution | Pre-Event Prep>",
      "status": "<e.g. High-Priority (+12% Match) | Action Needed (+8% Match) | Strong -> Next Level>",
      "description": "<2-3 concrete, specific sentences telling the organizers exactly what to add or improve in THIS event>"
    }
  ]
}
Include 6 specific improvementPoints numbered "01" through "06".`;

    const userPrompt = `Event Title: ${eventTitle || 'Untitled Event'}\nEvent Summary:\n${eventSummary}`;

    const ai = await callChatGpt({ systemPrompt, userPrompt, jsonMode: true, maxTokens: 1800, temperature: 0.35 });

    const clamp = (n) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
    const visionPct = clamp(ai.visionPct);
    const obj1Pct = clamp(ai.obj1Pct);
    const obj2Pct = clamp(ai.obj2Pct);
    const obj3Pct = clamp(ai.obj3Pct);
    const obj4Pct = clamp(ai.obj4Pct);

    const overallMatchPct = Math.round(
      visionPct * 0.28 +
      obj1Pct * 0.18 +
      obj2Pct * 0.18 +
      obj3Pct * 0.18 +
      obj4Pct * 0.18
    );
    const gapPct = Math.max(0, 100 - overallMatchPct);

    const reasons = ai.pillarReasons || {};
    const pillars = [
      { label: 'Club Vision (Tech Solutions, Real-World Problems & UN SDGs)', pct: visionPct, reason: reasons.vision || '', color: '#ea580c' },
      { label: 'Objective 1: Promote Socially Responsible Computing', pct: obj1Pct, reason: reasons.obj1 || '', color: '#38bdf8' },
      { label: 'Objective 2: Encourage Innovation, Research & Entrepreneurship', pct: obj2Pct, reason: reasons.obj2 || '', color: '#a855f7' },
      { label: 'Objective 3: Apply AI, Data Analytics, IoT & Software Eng.', pct: obj3Pct, reason: reasons.obj3 || '', color: '#f59e0b' },
      { label: 'Objective 4: Align Projects with Global Sustainability Goals', pct: obj4Pct, reason: reasons.obj4 || '', color: '#10b981' }
    ];

    const improvementPoints = Array.isArray(ai.improvementPoints)
      ? ai.improvementPoints.map((pt, idx) => ({
          number: pt.number || String(idx + 1).padStart(2, '0'),
          title: pt.title || 'Event Alignment Improvement',
          category: pt.category || 'STIC Strategy',
          status: pt.status || 'Recommended Improvement',
          description: pt.description || ''
        }))
      : [];

    logActivity(req, {
      department: 'Dashboard · Stic AI',
      action: 'Evaluated',
      change: `Stic AI evaluated event "${eventTitle || 'Untitled Event'}" (${overallMatchPct}% match)`
    });

    return res.json({
      success: true,
      data: {
        engine: 'Stic AI (ChatGPT)',
        overallMatchPct,
        gapPct,
        aiSummary: ai.aiSummary || '',
        improvedSummary: ai.improvedSummary || '',
        pillars,
        improvementPoints
      }
    });
  } catch (err) {
    console.error('[STIC AI EVALUATE ERROR]', err);
    return res.status(err.status || 500).json({
      success: false,
      code: err.code || 'AI_ERROR',
      message: err.message || 'Stic AI failed to evaluate summary.'
    });
  }
});

// POST /api/ai/generate-document — Stic AI Document Studio (replaces My Templates)
router.post('/generate-document', requireAuth, upload.single('template_file'), async (req, res) => {
  try {
    const matter = String(req.body?.matter || '').trim();
    const requestedTitle = String(req.body?.title || '').trim();
    const programId = req.body?.program_id ? Number(req.body.program_id) : null;
    const category = String(req.body?.category || 'Generated Document').trim();

    if (!matter || matter.length < 8) {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch {}
      }
      return res.status(400).json({
        success: false,
        message: 'Please enter your document matter, notes, or prompt for Stic AI.'
      });
    }

    let programInfo = null;
    if (programId) {
      programInfo = await db
        .prepare('SELECT id, name, program_code, event_date, venue, description FROM programs WHERE id = ?')
        .get(programId);
    }

    let ext = 'docx';
    let templateCtx = { placeholders: [], textSnippet: '', hasPlaceholders: false };
    let uploadedTemplateBuffer = null;

    if (req.file) {
      ext = path.extname(req.file.originalname).replace('.', '').toLowerCase() || 'docx';
      uploadedTemplateBuffer = fs.readFileSync(req.file.path);
      templateCtx = extractTemplateContext(req.file.path, ext);
    }

    const programLabel = programInfo ? `${programInfo.name} (${programInfo.program_code})` : 'General STIC';

    const systemPrompt = `You are "Stic AI", the official document writer & formatting assistant for CSE - STIC (Sustainable Technology & Innovation Club) at SRIT.
The user may have uploaded a template file and given rough notes or matter. Craft a complete, clean, formal, ready-to-submit document using proper headings, clean paragraphs, bullet points, and SRIT CSE-STIC context.
Respond strictly in valid JSON with this exact schema:
{
  "documentTitle": "<clear formal document title>",
  "formattedContent": "<full well-formatted document body text with clean headings using '# ' or '## ' and clear sections, including date/venue/objectives/outcomes where applicable>",
  "aiImprovements": "<2-3 concise bullet points or sentences explaining how Stic AI structured and improved the document>",
  "placeholderValues": {
    "<ANY_DETECTED_PLACEHOLDER_KEY>": "<exact value for that placeholder>"
  }
}`;

    const userPrompt = [
      `Requested Title: ${requestedTitle || '(auto-generate a strong official title)'}`,
      `Document Category: ${category}`,
      `Target Program: ${programLabel}`,
      programInfo ? `Program Details: Date=${programInfo.event_date || 'TBD'}, Venue=${programInfo.venue || 'SRIT'}, Summary=${programInfo.description || ''}` : '',
      req.file ? `Uploaded Template File: ${req.file.originalname} (.${ext.toUpperCase()})` : 'No external template uploaded (output clean formatted DOCX).',
      templateCtx.placeholders.length ? `Detected Placeholders in Template: ${templateCtx.placeholders.join(', ')}` : '',
      templateCtx.textSnippet ? `Uploaded Template Reference Content:\n${templateCtx.textSnippet}` : '',
      `User Notes / Matter:\n${matter}`
    ].filter(Boolean).join('\n\n');

    const ai = await callChatGpt({ systemPrompt, userPrompt, jsonMode: true, maxTokens: 2400, temperature: 0.4 });

    const finalTitle = requestedTitle || ai.documentTitle || `STIC_${category.replace(/\s+/g, '_')}`;
    const formattedContent = ai.formattedContent || matter;
    const placeholderValues = ai.placeholderValues && typeof ai.placeholderValues === 'object' ? ai.placeholderValues : {};

    let outputBuffer;
    let outExt = ext;

    if (req.file && uploadedTemplateBuffer) {
      if (ext === 'docx') {
        outputBuffer = injectIntoExistingDocx(uploadedTemplateBuffer, {
          title: finalTitle,
          formattedContent,
          placeholderValues,
          hasPlaceholders: templateCtx.hasPlaceholders
        });
      } else if (ext === 'pptx') {
        outputBuffer = injectIntoExistingPptx(uploadedTemplateBuffer, {
          title: finalTitle,
          formattedContent,
          placeholderValues
        });
      } else if (ext === 'pdf') {
        outputBuffer = await appendContentToPdf(uploadedTemplateBuffer, {
          title: finalTitle,
          formattedContent,
          programLabel
        });
      } else {
        outExt = 'docx';
        outputBuffer = buildFreshDocxBuffer({ title: finalTitle, content: formattedContent, programLabel });
      }
    } else {
      outExt = 'docx';
      outputBuffer = buildFreshDocxBuffer({ title: finalTitle, content: formattedContent, programLabel });
    }

    if (req.file?.path && fs.existsSync(req.file.path)) {
      try { fs.unlinkSync(req.file.path); } catch {}
    }

    const safeBase = finalTitle.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'STIC_Document';
    const outputFilename = `${safeBase}_SticAI_${Date.now()}.${outExt}`;
    const generatedUrl = await saveBufferFile(outputBuffer, outputFilename, 'generated');

    logActivity(req, {
      department: 'Content & Documentation',
      action: 'Generated',
      change: `Stic AI generated "${finalTitle}" (${outExt.toUpperCase()})`
    });

    return res.json({
      success: true,
      message: 'Stic AI generated your document successfully!',
      data: {
        title: finalTitle,
        formattedContent,
        aiImprovements: ai.aiImprovements || '',
        download_url: generatedUrl,
        file_name: outputFilename,
        file_size: outputBuffer.length,
        file_type: outExt,
        program_id: programId,
        program_name: programInfo ? `${programInfo.name} (${programInfo.program_code})` : null,
        category
      }
    });
  } catch (err) {
    if (req.file?.path && fs.existsSync(req.file.path)) {
      try { fs.unlinkSync(req.file.path); } catch {}
    }
    console.error('[STIC AI DOC GENERATE ERROR]', err);
    return res.status(err.status || 500).json({
      success: false,
      code: err.code || 'AI_ERROR',
      message: err.message || 'Stic AI failed to generate document.'
    });
  }
});

// POST /api/ai/save-generated-document — Save Stic AI generated file straight into Program Documents
router.post('/save-generated-document', requireAuth, async (req, res) => {
  try {
    const {
      title,
      description,
      file_url,
      file_name,
      file_size = 0,
      file_type = 'docx',
      category = 'Generated Document',
      program_id = null
    } = req.body || {};

    if (!file_url || !file_name) {
      return res.status(400).json({ success: false, message: 'Generated file details are required.' });
    }

    const cleanTitle = (title && String(title).trim()) || file_name.replace(/\.[^/.]+$/, '');
    const progId = program_id ? Number(program_id) : null;

    const result = await db.prepare(`
      INSERT INTO documents (
        program_id, title, description, file_url, file_name,
        file_size, file_type, category, uploaded_by, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(
      progId,
      cleanTitle,
      description ? String(description).trim() : 'Generated using Stic AI',
      file_url,
      file_name,
      Number(file_size) || 0,
      file_type,
      category,
      req.user.username || 'admin'
    );

    const created = await db.prepare('SELECT * FROM documents WHERE id = ?').get(result.lastInsertRowid);

    logActivity(req, {
      department: 'Content & Documentation',
      action: 'Created',
      change: `Uploaded Stic AI document "${cleanTitle}" (${file_name})`,
      new_value: created
    });

    return res.status(201).json({
      success: true,
      message: 'Document uploaded to Program Documents successfully!',
      data: created
    });
  } catch (err) {
    console.error('[SAVE GENERATED DOC ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to save document to Program Documents.' });
  }
});

module.exports = router;
