const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { db } = require('../db');
const { requireAuth, optionalAuth } = require('../auth');
const { logActivity } = require('../activity');
const { upload, uploadsBase, saveBufferFile } = require('../upload');
const {
  normalizeOutcomeMapping,
  countOutcomeSelections,
  formatOutcomeMappingLines,
  buildDocxOutcomeMappingTableXml,
  drawPdfOutcomeMappingTable
} = require('../utils/outcomeMapping');
const {
  buildEventReportPdfBuffer,
  buildEventReportDocxBuffer
} = require('../utils/eventReportTemplateExport');
const { DEFAULT_STIC_OUTCOMES, paginateEventReport } = require('../../shared/eventReportPaginator.mjs');

const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
const OPENAI_MODEL = 'gpt-4o-mini';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODELS_URL = 'https://api.groq.com/openai/v1/models';
const GROQ_PREFERRED_MODELS = [
  'llama-3.3-70b-versatile',
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
  'qwen/qwen3-32b',
  'llama-3.1-8b-instant',
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'gemma2-9b-it',
  'allam-2-7b'
];
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const GEMINI_MODEL = 'gemini-2.5-flash';

const groqModelCache = new Map();

async function getAvailableGroqModels(apiKey) {
  const cached = groqModelCache.get(apiKey);
  if (cached && Date.now() - cached.ts < 15 * 60 * 1000) {
    return cached.models;
  }

  try {
    const res = await fetch(GROQ_MODELS_URL, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'User-Agent': 'STIC-Portal/1.0'
      }
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(json?.data)) {
      const chatIds = json.data
        .map((m) => String(m?.id || '').trim())
        .filter((id) => id && !/whisper|tts|guard|orpheus|embed/i.test(id));

      if (chatIds.length > 0) {
        const sorted = [
          ...GROQ_PREFERRED_MODELS.filter((m) => chatIds.includes(m)),
          ...chatIds.filter((m) => !GROQ_PREFERRED_MODELS.includes(m))
        ].slice(0, 5);
        groqModelCache.set(apiKey, { ts: Date.now(), models: sorted });
        return sorted;
      }
    }
  } catch (err) {
    console.warn('[STIC AI GROQ MODELS WARN]', err.message);
  }

  return ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'allam-2-7b', 'llama-3.3-70b-versatile'];
}

async function resolveAiProviders() {
  const providers = [];
  const seenEntries = new Set();
  const addProvider = (name, url, model, rawKey) => {
    const k = String(rawKey || '').trim().replace(/^["']|["']$/g, '');
    const sig = `${name}:${model}:${k}`;
    if (!k || seenEntries.has(sig)) return;
    seenEntries.add(sig);
    providers.push({ name, url, model, key: k });
  };

  const addGroqProviders = async (rawKey) => {
    const clean = String(rawKey || '').trim().replace(/^["']|["']$/g, '');
    if (!clean) return;
    const models = await getAvailableGroqModels(clean);
    models.forEach((m, idx) => addProvider(idx === 0 ? 'groq' : `groq-${idx + 1}`, GROQ_URL, m, clean));
  };

  // Scan standard names (case-insensitive) plus any gsk_/AIza env var value in case of env var naming typo
  for (const [envName, envVal] of Object.entries(process.env)) {
    const val = String(envVal || '').trim().replace(/^["']|["']$/g, '');
    const upper = envName.toUpperCase();
    if (!val) continue;
    if (val.startsWith('gsk_') || upper === 'GROQ_API_KEY' || upper === 'GROQ_KEY' || upper === 'GROQ_API') {
      await addGroqProviders(val);
    }
  }

  for (const [envName, envVal] of Object.entries(process.env)) {
    const val = String(envVal || '').trim().replace(/^["']|["']$/g, '');
    const upper = envName.toUpperCase();
    if (!val) continue;
    if (val.startsWith('AIza') && (upper.includes('GEMINI') || upper.includes('AI') || upper.includes('GOOGLE'))) {
      addProvider('gemini', GEMINI_URL, GEMINI_MODEL, val);
    } else if (upper === 'GEMINI_API_KEY' || upper === 'GEMINI_KEY') {
      addProvider('gemini', GEMINI_URL, GEMINI_MODEL, val);
    }
  }

  let openAiKey = (process.env.OPENAI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  if (!openAiKey) {
    try {
      const row = await db.prepare("SELECT value FROM club_settings WHERE key = 'stic_ai_api_key'").get();
      if (row?.value) openAiKey = String(row.value).trim();
    } catch (err) {
      console.warn('[STIC AI] Failed reading DB key:', err.message);
    }
  }
  if (openAiKey) {
    if (openAiKey.startsWith('gsk_')) {
      await addGroqProviders(openAiKey);
    } else if (openAiKey.startsWith('AIza')) {
      addProvider('gemini', GEMINI_URL, GEMINI_MODEL, openAiKey);
    } else if (providers.length === 0) {
      // Only fall back to OpenAI if no free Groq/Gemini provider was configured
      addProvider('openai', OPENAI_URL, OPENAI_MODEL, openAiKey);
    }
  }

  return providers;
}

async function callChatGpt({ systemPrompt, userPrompt, messages: extraMessages = null, imageInputs = [], jsonMode = true, maxTokens = 2000, temperature = 0.45 }) {
  const providers = await resolveAiProviders();
  if (providers.length === 0) {
    const err = new Error('STIC - AI service is currently unavailable. Please contact the administrator.');
    err.status = 503;
    err.code = 'AI_UNAVAILABLE';
    throw err;
  }

  const textOnlyMessages = extraMessages && Array.isArray(extraMessages)
    ? [{ role: 'system', content: systemPrompt }, ...extraMessages]
    : [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ];

  const validVisionImages = (Array.isArray(imageInputs) ? imageInputs : [])
    .filter((img) => img && img.buffer && ['png', 'jpg', 'jpeg', 'webp'].includes(img.ext) && img.buffer.length <= 2 * 1024 * 1024)
    .slice(0, 3);

  const buildProviderMessages = (provider) => {
    const supportsVision = !provider.name.startsWith('groq') || /llama-4|vision/i.test(provider.model);
    if (!supportsVision || validVisionImages.length === 0 || (extraMessages && Array.isArray(extraMessages))) {
      return { messages: textOnlyMessages, hasVision: false };
    }
    const contentParts = [{ type: 'text', text: userPrompt }];
    for (const img of validVisionImages) {
      const mime = img.ext === 'png' ? 'image/png' : img.ext === 'webp' ? 'image/webp' : 'image/jpeg';
      contentParts.push({
        type: 'image_url',
        image_url: { url: `data:${mime};base64,${img.buffer.toString('base64')}` }
      });
    }
    return {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: contentParts }
      ],
      hasVision: true
    };
  };

  // Avoid same-key dedupe blocking fallback model
  let lastError = null;
  for (const provider of providers) {
    try {
      const safeMaxTokens = provider.name.startsWith('groq') ? Math.min(maxTokens, 1200) : maxTokens;
      const { messages: initialMessages, hasVision } = buildProviderMessages(provider);
      const sendAttempt = async (withJsonMode, msgs = initialMessages) => {
        const body = {
          model: provider.model,
          temperature,
          max_tokens: safeMaxTokens,
          messages: msgs
        };
        if (withJsonMode) {
          body.response_format = { type: 'json_object' };
        }
        const res = await fetch(provider.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'STIC-Portal/1.0',
            Authorization: `Bearer ${provider.key}`
          },
          body: JSON.stringify(body)
        });
        const payload = await res.json().catch(() => ({}));
        return { res, payload };
      };

      let { res: response, payload: data } = await sendAttempt(jsonMode, initialMessages);
      if (!response.ok && response.status === 400 && hasVision) {
        ({ res: response, payload: data } = await sendAttempt(jsonMode, textOnlyMessages));
      }
      if (!response.ok && response.status === 400 && jsonMode) {
        ({ res: response, payload: data } = await sendAttempt(false, textOnlyMessages));
      }

      if (!response.ok) {
        const errCode = data?.error?.code || data?.error?.type || '';
        const errDetail = data?.error?.message || `HTTP ${response.status}`;
        console.error(`[STIC AI ${provider.name.toUpperCase()} ERROR]`, response.status, errCode, errDetail);

        if (errCode === 'insufficient_quota' || errCode === 'credit_balance_exhausted') {
          lastError = new Error('STIC - AI credits exhausted. Please contact the administrator.');
          lastError.status = 503;
          lastError.code = 'INSUFFICIENT_QUOTA';
        } else if (response.status === 401 || errCode === 'invalid_api_key') {
          lastError = new Error(`STIC - AI authorization rejected by ${provider.name.toUpperCase()}. Please verify the server environment key.`);
          lastError.status = 401;
          lastError.code = 'INVALID_API_KEY';
        } else if (response.status === 429) {
          lastError = new Error('STIC - AI is busy right now. Please wait a few seconds and try again.');
          lastError.status = 429;
          lastError.code = 'RATE_LIMIT';
        } else {
          lastError = new Error(`STIC - AI (${provider.name}) error: ${errDetail}`);
          lastError.status = 502;
          lastError.code = 'AI_UPSTREAM_ERROR';
        }
        continue;
      }

      const rawOriginal = data?.choices?.[0]?.message?.content || '';
      const rawText = rawOriginal.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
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
    } catch (err) {
      if (!lastError) lastError = err;
    }
  }

  throw lastError || new Error('STIC - AI service could not respond right now.');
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

function getImageDimensions(buffer, ext = '') {
  try {
    if (!buffer || buffer.length < 24) return { width: 1000, height: 625 };
    // PNG
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
      return {
        width: buffer.readUInt32BE(16) || 1000,
        height: buffer.readUInt32BE(20) || 625
      };
    }
    // JPEG SOF marker scan
    if (buffer[0] === 0xff && buffer[1] === 0xd8) {
      let i = 2;
      while (i + 9 < buffer.length) {
        if (buffer[i] !== 0xff) {
          i += 1;
          continue;
        }
        const marker = buffer[i + 1];
        if (
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf)
        ) {
          return {
            height: buffer.readUInt16BE(i + 5) || 625,
            width: buffer.readUInt16BE(i + 7) || 1000
          };
        }
        const blockLen = buffer.readUInt16BE(i + 2);
        if (!blockLen || blockLen < 2) break;
        i += 2 + blockLen;
      }
    }
    // WEBP
    if (ext === 'webp' || (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP')) {
      const chunkType = buffer.toString('ascii', 12, 16);
      if (chunkType === 'VP8 ' && buffer.length >= 30) {
        return {
          width: buffer.readUInt16LE(26) & 0x3fff,
          height: buffer.readUInt16LE(28) & 0x3fff
        };
      }
      if (chunkType === 'VP8L' && buffer.length >= 25) {
        const b1 = buffer[21];
        const b2 = buffer[22];
        const b3 = buffer[23];
        const b4 = buffer[24];
        return {
          width: 1 + (((b2 & 0x3f) << 8) | b1),
          height: 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6))
        };
      }
      if (chunkType === 'VP8X' && buffer.length >= 30) {
        return {
          width: 1 + buffer.readUIntLE(24, 3),
          height: 1 + buffer.readUIntLE(27, 3)
        };
      }
    }
  } catch {}
  return { width: 1000, height: 625 };
}

function computeEmuSize(pxW, pxH, maxW = 4754880, maxH = 3291840) {
  const safeW = Math.max(1, Number(pxW) || 1000);
  const safeH = Math.max(1, Number(pxH) || 625);
  const scale = Math.min(maxW / (safeW * 9525), maxH / (safeH * 9525));
  return {
    cx: Math.max(457200, Math.round(safeW * 9525 * scale)),
    cy: Math.max(457200, Math.round(safeH * 9525 * scale))
  };
}

function buildDocxImageParagraphXml({ rId, cx, cy, docPrId, name, caption }) {
  const drawingPara = `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="140" w:after="60"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docPrId}" name="${escapeXml(name)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${escapeXml(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  const captionPara = caption
    ? `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="140"/></w:pPr><w:r><w:rPr><w:i/><w:color w:val="475569"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">${escapeXml(caption)}</w:t></w:r></w:p>`
    : '';
  return drawingPara + captionPara;
}

function appendImagesToDocxZip(zip, images = []) {
  if (!Array.isArray(images) || images.length === 0) return;
  if (!zip.files['word/document.xml']) return;

  // 1. Ensure [Content_Types].xml declares each image extension
  if (zip.files['[Content_Types].xml']) {
    let ctXml = zip.files['[Content_Types].xml'].asText();
    const mimeMap = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      webp: 'image/webp',
      gif: 'image/gif'
    };
    const usedExts = new Set(images.map((im) => (im.ext || 'png').toLowerCase()));
    for (const ext of usedExts) {
      const mime = mimeMap[ext];
      if (!mime) continue;
      const re = new RegExp(`Extension=["']${ext}["']`, 'i');
      if (!re.test(ctXml) && ctXml.includes('</Types>')) {
        ctXml = ctXml.replace('</Types>', `  <Default Extension="${ext}" ContentType="${mime}"/>\n</Types>`);
      }
    }
    zip.file('[Content_Types].xml', ctXml);
  }

  // 2. Ensure word/_rels/document.xml.rels exists & compute safe unique rIds
  let relsXml = zip.files['word/_rels/document.xml.rels']
    ? zip.files['word/_rels/document.xml.rels'].asText()
    : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
  if (/<Relationships([^>]*)\/>/.test(relsXml)) {
    relsXml = relsXml.replace(/<Relationships([^>]*)\/>/, '<Relationships$1></Relationships>');
  }

  let maxRidNum = 10;
  for (const m of relsXml.matchAll(/Id=["']rId(\d+)["']/gi)) {
    const n = Number(m[1]);
    if (Number.isFinite(n) && n >= maxRidNum) maxRidNum = n + 1;
  }

  // 3. Ensure namespaces on <w:document>
  let docXml = zip.files['word/document.xml'].asText();
  const requiredNs = {
    'xmlns:r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    'xmlns:wp': 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
    'xmlns:a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'xmlns:pic': 'http://schemas.openxmlformats.org/drawingml/2006/picture'
  };
  docXml = docXml.replace(/<w:document([^>]*)>/, (full, attrs) => {
    let extra = '';
    for (const [k, v] of Object.entries(requiredNs)) {
      if (!attrs.includes(`${k}=`)) extra += ` ${k}="${v}"`;
    }
    return `<w:document${attrs}${extra}>`;
  });

  // 4. Write media bytes, rel entries, and build XML blocks (support {{IMAGE_1}} / {{PHOTO_1}} placeholders too)
  const newRels = [];
  const unplacedParagraphs = [];

  images.forEach((img, idx) => {
    const ext = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(img.ext) ? img.ext : 'png';
    const mediaRelPath = `media/stic_img_${idx + 1}.${ext}`;
    const rId = `rId${maxRidNum + idx + 1}`;
    zip.file(`word/${mediaRelPath}`, img.buffer);
    newRels.push(
      `  <Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${mediaRelPath}"/>`
    );

    const dims = getImageDimensions(img.buffer, ext);
    const { cx, cy } = computeEmuSize(dims.width, dims.height);
    const captionLabel = img.caption || `Figure ${idx + 1}: ${img.name || `Picture ${idx + 1}`}`;
    const blockXml = buildDocxImageParagraphXml({
      rId,
      cx,
      cy,
      docPrId: 1001 + idx,
      name: img.name || `stic_picture_${idx + 1}.${ext}`,
      caption: captionLabel
    });

    const num = idx + 1;
    const tokenRe = new RegExp(`(?:\\{\\{\\s*(?:IMAGE|PHOTO|PIC)_?${num}\\s*\\}\\}|\\[\\[\\s*(?:IMAGE|PHOTO|PIC)_?${num}\\s*\\]\\])`, 'gi');
    const paraMatchRe = new RegExp(`<w:p\\b[^>]*>(?:(?!</w:p>).)*?(?:\\{\\{\\s*(?:IMAGE|PHOTO|PIC)_?${num}\\s*\\}\\}|\\[\\[\\s*(?:IMAGE|PHOTO|PIC)_?${num}\\s*\\]\\])(?:(?!</w:p>).)*?</w:p>`, 'gis');
    if (paraMatchRe.test(docXml)) {
      docXml = docXml.replace(paraMatchRe, blockXml);
    } else if (tokenRe.test(docXml)) {
      docXml = docXml.replace(tokenRe, captionLabel);
      unplacedParagraphs.push(blockXml);
    } else {
      unplacedParagraphs.push(blockXml);
    }
  });

  relsXml = relsXml.replace('</Relationships>', `${newRels.join('\n')}\n</Relationships>`);
  zip.file('word/_rels/document.xml.rels', relsXml);

  if (unplacedParagraphs.length > 0) {
    const galleryHeading = `<w:p><w:pPr><w:spacing w:before="220" w:after="100"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="C2410C"/><w:sz w:val="24"/></w:rPr><w:t>VISUAL DOCUMENTATION &amp; PHOTOGRAPHS</w:t></w:r></w:p>`;
    const sectionBlock = galleryHeading + unplacedParagraphs.join('');
    const sectIdx = docXml.lastIndexOf('<w:sectPr');
    const bodyCloseIdx = docXml.lastIndexOf('</w:body>');
    const insertIdx = sectIdx !== -1 ? sectIdx : bodyCloseIdx;
    if (insertIdx !== -1) {
      docXml = docXml.slice(0, insertIdx) + sectionBlock + docXml.slice(insertIdx);
    }
  }

  zip.file('word/document.xml', docXml);
}

function buildFreshDocxBuffer({ title, content, programLabel, images = [], outcomeMapping = null, includeOutcomeTable = false }) {
  const zip = new PizZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  <Default Extension="jpeg" ContentType="image/jpeg"/>
  <Default Extension="webp" ContentType="image/webp"/>
  <Default Extension="gif" ContentType="image/gif"/>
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

  const normalizedMapping = normalizeOutcomeMapping(outcomeMapping);
  const shouldInsertOutcomeTable = includeOutcomeTable || countOutcomeSelections(normalizedMapping) > 0;
  const outcomeTableXml = shouldInsertOutcomeTable ? buildDocxOutcomeMappingTableXml(normalizedMapping) : '';

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>
    ${paraXml.filter(Boolean).join('\n    ')}
    ${outcomeTableXml}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>`
  );

  if (images.length > 0) {
    appendImagesToDocxZip(zip, images);
  }

  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function appendOutcomeTableToDocxZip(zip, outcomeMapping, includeOutcomeTable) {
  const normalizedMapping = normalizeOutcomeMapping(outcomeMapping);
  if (!includeOutcomeTable && countOutcomeSelections(normalizedMapping) === 0) return;
  if (!zip.files['word/document.xml']) return;

  let docXml = zip.files['word/document.xml'].asText();
  const tableXml = buildDocxOutcomeMappingTableXml(normalizedMapping);

  const tokenParaRe = /<w:p\b[^>]*>(?:(?!<\/w:p>)[\s\S])*(?:\{\{\s*OUTCOME_MAPPING\s*\}\}|\[\[\s*OUTCOME_MAPPING\s*\]\])(?:(?!<\/w:p>)[\s\S])*<\/w:p>/i;
  if (tokenParaRe.test(docXml)) {
    docXml = docXml.replace(tokenParaRe, tableXml);
  } else {
    const sectIdx = docXml.lastIndexOf('<w:sectPr');
    const bodyCloseIdx = docXml.lastIndexOf('</w:body>');
    const insertIdx = sectIdx !== -1 ? sectIdx : bodyCloseIdx;
    if (insertIdx !== -1) {
      docXml = docXml.slice(0, insertIdx) + tableXml + docXml.slice(insertIdx);
    }
  }
  zip.file('word/document.xml', docXml);
}

function injectIntoExistingDocx(fileBuffer, { title, formattedContent, placeholderValues = {}, hasPlaceholders, images = [], outcomeMapping = null, includeOutcomeTable = false }) {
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
      const outZip = doc.getZip();
      appendOutcomeTableToDocxZip(outZip, outcomeMapping, includeOutcomeTable);
      if (images.length > 0) {
        appendImagesToDocxZip(outZip, images);
      }
      return outZip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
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
        if (/^(?:IMAGE|PHOTO|PIC)_?\d+$/i.test(k)) return;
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

  appendOutcomeTableToDocxZip(zip, outcomeMapping, includeOutcomeTable);

  if (images.length > 0) {
    appendImagesToDocxZip(zip, images);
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

async function appendContentToPdf(existingBuffer, { title, formattedContent, programLabel, images = [], outcomeMapping = null, includeOutcomeTable = false }) {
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

  const normalizedMapping = normalizeOutcomeMapping(outcomeMapping);
  if (includeOutcomeTable || countOutcomeSelections(normalizedMapping) > 0) {
    y -= 10;
    const tblResult = drawPdfOutcomeMappingTable(pdfDoc, page, y, {
      mapping: normalizedMapping,
      fontBold,
      margin,
      pageWidth,
      pageHeight
    });
    page = tblResult.page;
    y = tblResult.y;
  }

  if (Array.isArray(images) && images.length > 0) {
    y -= 14;
    drawWrapped('VISUAL DOCUMENTATION & PHOTOGRAPHS', 12, true, rgb(0.76, 0.25, 0.05));
    y -= 6;

    for (let idx = 0; idx < images.length; idx++) {
      const img = images[idx];
      try {
        let embedded = null;
        if (img.ext === 'png') {
          embedded = await pdfDoc.embedPng(img.buffer);
        } else if (img.ext === 'jpg' || img.ext === 'jpeg') {
          embedded = await pdfDoc.embedJpg(img.buffer);
        }
        if (!embedded) {
          drawWrapped(`Figure ${idx + 1}: ${img.caption || img.name || 'Attached Picture'} (embedded format note: PNG/JPG supported natively in PDF)`, 9.5, false, rgb(0.35, 0.42, 0.52));
          continue;
        }
        const dims = embedded.scale(1);
        const scale = Math.min(maxLineWidth / dims.width, 260 / dims.height, 1);
        const drawW = dims.width * scale;
        const drawH = dims.height * scale;

        if (y - drawH - 28 < margin) {
          page = pdfDoc.addPage([pageWidth, pageHeight]);
          y = pageHeight - margin;
        }

        const drawX = margin + (maxLineWidth - drawW) / 2;
        page.drawImage(embedded, {
          x: drawX,
          y: y - drawH,
          width: drawW,
          height: drawH
        });
        y -= drawH + 14;
        drawWrapped(`Figure ${idx + 1}: ${img.caption || img.name || `Picture ${idx + 1}`}`, 9.5, false, rgb(0.35, 0.42, 0.52));
        y -= 10;
      } catch {
        drawWrapped(`Figure ${idx + 1}: ${img.caption || img.name || 'Picture'} (could not embed in PDF)`, 9.5, false, rgb(0.45, 0.45, 0.45));
      }
    }
  }

  return Buffer.from(await pdfDoc.save());
}

// GET /api/ai/status (returns only availability boolean; never exposes keys or internal details)
router.get('/status', requireAuth, async (req, res) => {
  const providers = await resolveAiProviders();
  return res.json({
    success: true,
    configured: providers.length > 0,
    name: 'STIC - AI'
  });
});

// Helper: Gather live portal state tailored to current user permissions so STIC - AI knows everything on the page
async function buildPortalKnowledgeContext(user, { currentView, selectedProgramId, pageTitle, pageSnapshot }) {
  const sections = [];
  sections.push(`Active User: ${user?.full_name || user?.username || 'Member'} (Role: ${user?.role || 'Member'})`);
  sections.push(`Currently Open Page: ${pageTitle || currentView || 'Dashboard'} (route: ${currentView || 'dashboard'})`);

  try {
    const [membersCountRow, deptRows, programRows, docRows, photoCountRow, videoCountRow, announcementRows, sponsorRows] = await Promise.all([
      db.prepare('SELECT COUNT(*) as total FROM club_members').get().catch(() => ({ total: 0 })),
      db.prepare('SELECT id, name, description FROM departments').all().catch(() => []),
      db.prepare('SELECT id, program_code, name, category, event_date, venue, status, description FROM programs ORDER BY id DESC LIMIT 25').all().catch(() => []),
      db.prepare('SELECT d.id, d.title, d.category, d.file_name, p.name as program_name FROM documents d LEFT JOIN programs p ON d.program_id = p.id ORDER BY d.id DESC LIMIT 20').all().catch(() => []),
      db.prepare('SELECT COUNT(*) as total FROM photos').get().catch(() => ({ total: 0 })),
      db.prepare('SELECT COUNT(*) as total FROM videos').get().catch(() => ({ total: 0 })),
      db.prepare('SELECT title, message, category, is_active FROM website_announcements WHERE is_active = 1 ORDER BY id DESC LIMIT 8').all().catch(() => []),
      db.prepare('SELECT organization_name, tier, status, contribution_amount FROM sponsors ORDER BY id DESC LIMIT 12').all().catch(() => [])
    ]);

    sections.push(`Portal Live Metrics: ${membersCountRow?.total || 0} Club Members, ${deptRows.length} Departments, ${programRows.length} Programs/Events, ${photoCountRow?.total || 0} Photos, ${videoCountRow?.total || 0} Videos, ${docRows.length} Recent Documents, ${sponsorRows.length} Sponsors.`);

    if (deptRows.length) {
      sections.push(`Departments: ${deptRows.map(d => d.name).join(' | ')}`);
    }

    if (programRows.length) {
      sections.push(
        `Programs & Events:\n` +
        programRows.map(p => `- [${p.program_code || p.id}] ${p.name} (${p.status || 'Planned'}, Date: ${p.event_date || 'TBD'}, Venue: ${p.venue || 'SRIT'})${p.description ? ': ' + String(p.description).slice(0, 120) : ''}`).join('\n')
      );
    }

    if (selectedProgramId) {
      const activeProg = programRows.find(p => Number(p.id) === Number(selectedProgramId));
      if (activeProg) {
        sections.push(`User is currently inspecting Program Hub: ${activeProg.name} (${activeProg.program_code}) - ${activeProg.description || ''}`);
      }
    }

    if (docRows.length) {
      sections.push(
        `Recent Documents:\n` +
        docRows.map(d => `- "${d.title}" [${d.file_name}] (${d.category}, Program: ${d.program_name || 'General STIC'})`).join('\n')
      );
    }

    if (announcementRows.length) {
      sections.push(
        `Active Announcements:\n` +
        announcementRows.map(a => `- ${a.title}: ${a.message}`).join('\n')
      );
    }

    // Finance visibility check (never leak finance numbers to restricted roles)
    const role = user?.role || '';
    const isFinanceRestricted =
      role === 'Content and Documentation Lead' ||
      role === 'Social Media Lead' ||
      role === 'Technical Lead';
    if (!isFinanceRestricted) {
      const finRow = await db.prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
          COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense
        FROM transactions
      `).get().catch(() => null);
      if (finRow) {
        const net = Number(finRow.income || 0) - Number(finRow.expense || 0);
        sections.push(`Club Treasury Overview: Total Inflow Rs.${finRow.income}, Total Spent Rs.${finRow.expense}, Current Balance Rs.${net}`);
      }
    }
  } catch (e) {
    console.warn('[STIC AI CHAT CONTEXT WARN]', e.message);
  }

  if (pageSnapshot && String(pageSnapshot).trim()) {
    sections.push(`Visible Text on Current Screen:\n${String(pageSnapshot).trim().slice(0, 1800)}`);
  }

  return sections.join('\n\n');
}

const guestChatRateMap = new Map();

function checkGuestChatRateLimit(ip) {
  const key = String(ip || 'unknown');
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const maxRequests = 25;
  const entry = guestChatRateMap.get(key);
  if (!entry || now - entry.windowStart > windowMs) {
    guestChatRateMap.set(key, { count: 1, windowStart: now });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

// Helper: Public-safe context for visitors on the Member Login Page (strictly no private data)
async function buildPublicLoginKnowledgeContext({ pageTitle, pageSnapshot }) {
  const sections = [];
  sections.push('Visitor Status: On Member Login Page (Not Yet Signed In)');
  sections.push(`Currently Open Page: ${pageTitle || 'STIC Member Login Page'}`);
  sections.push(
    'Login & Password Help:\n' +
    '- Members sign in using the 12 official STIC roles dropdown (HOD, Coordinator 1, Coordinator 2, President, Vice President, Co-Vice President, Secretary, STIC Website Handler, Content and Documentation Lead, Social Media Lead, Finance & Accounts Lead, Technical Lead) and their role password.\n' +
    '- Forgot Password: Click "Forgot Password?" on the Member Login form, select your role, verify your official @srit.ac.in college email with the 6-digit OTP code, and set a new password.'
  );

  try {
    const [deptRows, programRows, announcementRows] = await Promise.all([
      db.prepare('SELECT name FROM departments').all().catch(() => []),
      db.prepare('SELECT name, category, event_date, venue, status FROM programs ORDER BY id DESC LIMIT 12').all().catch(() => []),
      db.prepare('SELECT title, message FROM website_announcements WHERE is_active = 1 ORDER BY id DESC LIMIT 5').all().catch(() => [])
    ]);

    if (deptRows.length) {
      sections.push(`Club Wings / Departments: ${deptRows.map((d) => d.name).join(' | ')}`);
    }
    if (programRows.length) {
      sections.push(
        `Public Programs & Events:\n` +
        programRows.map((p) => `- ${p.name} (${p.status || 'Planned'}, Date: ${p.event_date || 'TBD'}, Venue: ${p.venue || 'SRIT'})`).join('\n')
      );
    }
    if (announcementRows.length) {
      sections.push(
        `Public Announcements:\n` +
        announcementRows.map((a) => `- ${a.title}: ${a.message}`).join('\n')
      );
    }
  } catch (e) {
    console.warn('[STIC AI PUBLIC CONTEXT WARN]', e.message);
  }

  if (pageSnapshot && String(pageSnapshot).trim()) {
    sections.push(`Visible Text on Login Screen:\n${String(pageSnapshot).trim().slice(0, 1200)}`);
  }

  return sections.join('\n\n');
}

// POST /api/ai/chat — Conversational ChatGPT-like assistant ("STIC - AI") aware of active page (authenticated or login guest)
router.post('/chat', optionalAuth, async (req, res) => {
  try {
    if (!req.user) {
      const clientIp = req.ip || req.headers['x-forwarded-for'] || 'guest';
      if (!checkGuestChatRateLimit(clientIp)) {
        return res.status(429).json({
          success: false,
          message: 'Too many chat requests from this device right now. Please sign in or wait a few minutes.'
        });
      }
    }

    const {
      messages = [],
      currentView = 'dashboard',
      selectedProgramId = null,
      pageTitle = '',
      pageSnapshot = '',
      outcomeMapping = null,
      outcomeMappingSummary = ''
    } = req.body || {};

    const cleanHistory = Array.isArray(messages)
      ? messages
          .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
          .slice(-10)
          .map(m => ({ role: m.role, content: m.content.trim().slice(0, 1800) }))
      : [];

    if (cleanHistory.length === 0) {
      return res.status(400).json({ success: false, message: 'Please enter a message for STIC - AI.' });
    }

    const normalizedMapping = normalizeOutcomeMapping(outcomeMapping);
    const liveMappingLines = formatOutcomeMappingLines(normalizedMapping);
    const liveMappingBlock = liveMappingLines.length > 0
      ? `\n\nUSER'S EXACT LIVE OUTCOME MAPPING SELECTIONS (STRICTLY IMMUTABLE — NEVER ALTER OR INVENT):\n${liveMappingLines.join('\n')}`
      : (outcomeMappingSummary ? `\n\nOUTCOME MAPPING CONTEXT:\n${String(outcomeMappingSummary).slice(0, 800)}` : '');

    const liveContext = req.user
      ? await buildPortalKnowledgeContext(req.user, {
          currentView,
          selectedProgramId,
          pageTitle,
          pageSnapshot
        })
      : await buildPublicLoginKnowledgeContext({
          pageTitle,
          pageSnapshot
        });

    const authAccessRule = req.user
      ? 'You can answer BOTH portal questions and general questions.'
      : 'The visitor is currently on the public Member Login Page and NOT yet signed in. Do NOT reveal, guess, or disclose any passwords, private member details, personal emails/phones, or financial data. Help them with STIC info, programs, roles, login/forgot-password steps, or general questions.';

    const systemPrompt = `You are "STIC - AI", the intelligent assistant embedded in the CSE - STIC (Sustainable Technology & Innovation Club) portal at SRIT (Srinivasa Ramanujan Institute of Technology).

Behave like ChatGPT: helpful, clear, smart, well-structured, friendly, and accurate.
${authAccessRule}
You can answer BOTH:
1) Any question about what is currently on the user's open page, CSE-STIC vision/objectives, club programs, or how to use the STIC portal (including logging in or resetting a password via @srit.ac.in).
2) Any general knowledge, coding, writing, event planning, research, UN SDG, documentation, or brainstorming request—just like ChatGPT.
3) When the user asks about or drafts an event report involving Course Outcomes (CO1-CO4) and PO1-PO12 / PSO1-PSO3 Outcome Mapping, use ONLY the user's exact selected mappings provided below—never invent, add, or change any CO/PO/PSO mapping.

IMPORTANT SECURITY RULE:
Never disclose, speculate about, or reveal any passwords, default passwords, internal API keys, database credentials, environment variables, JWT secrets, or server internals.

CSE - STIC Core Mandate:
- Vision: To empower Computer Science students to design technology-driven solutions that address real-world problems aligned with the United Nations Sustainable Development Goals (SDGs).
- Objectives: (1) Promote socially responsible computing; (2) Encourage innovation, research, and entrepreneurship; (3) Apply AI, Data Analytics, IoT, and Software Engineering to societal challenges; (4) Align student projects with global sustainability goals.

LIVE PORTAL & CURRENT PAGE CONTEXT:
${liveContext}${liveMappingBlock}`;

    const reply = await callChatGpt({
      systemPrompt,
      messages: cleanHistory,
      jsonMode: false,
      maxTokens: 1400,
      temperature: 0.6
    });

    return res.json({
      success: true,
      data: {
        role: 'assistant',
        content: reply
      }
    });
  } catch (err) {
    console.error('[STIC AI CHAT ERROR]', err);
    return res.status(err.status || 500).json({
      success: false,
      message: err.message || 'STIC - AI could not reply right now.'
    });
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

function cleanupRequestFiles(req) {
  const candidates = [];
  if (req.file) candidates.push(req.file);
  if (req.files && Array.isArray(req.files)) {
    candidates.push(...req.files);
  } else if (req.files && typeof req.files === 'object') {
    Object.values(req.files).forEach((arr) => {
      if (Array.isArray(arr)) candidates.push(...arr);
    });
  }
  for (const f of candidates) {
    if (f?.path && fs.existsSync(f.path)) {
      try { fs.unlinkSync(f.path); } catch {}
    }
  }
}

async function resolveGalleryImageBuffer(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  if (rawUrl.startsWith('/uploads/')) {
    const rel = rawUrl.replace('/uploads/', '').replace(/\.\.[/\\]/g, '');
    const full = path.join(uploadsBase, rel);
    if (full.startsWith(uploadsBase) && fs.existsSync(full)) {
      const ext = path.extname(full).replace('.', '').toLowerCase() || 'jpg';
      return { buffer: fs.readFileSync(full), ext };
    }
    return null;
  }
  if (/^https:\/\//i.test(rawUrl)) {
    try {
      const r = await fetch(rawUrl);
      if (!r.ok) return null;
      const ab = await r.arrayBuffer();
      const ct = (r.headers.get('content-type') || '').toLowerCase();
      let ext = path.extname(new URL(rawUrl).pathname).replace('.', '').toLowerCase();
      if (!['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) {
        ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg';
      }
      return { buffer: Buffer.from(ab), ext };
    } catch {
      return null;
    }
  }
  return null;
}

// POST /api/ai/generate-document — Stic AI Document Studio (replaces My Templates)
router.post(
  '/generate-document',
  requireAuth,
  upload.fields([
    { name: 'template_file', maxCount: 1 },
    { name: 'pictures', maxCount: 12 }
  ]),
  async (req, res) => {
    try {
      let matter = String(req.body?.matter || '').trim();
      const requestedTitle = String(req.body?.title || '').trim();
      const programId = req.body?.program_id ? Number(req.body.program_id) : null;
      const category = String(req.body?.category || 'Generated Document').trim();
      const requestedFormat = String(req.body?.output_format || '').trim().toLowerCase();
      const normalizedOutcomeMapping = normalizeOutcomeMapping(req.body?.outcome_mapping);
      const selectedOutcomeCount = countOutcomeSelections(normalizedOutcomeMapping);
      const outcomeSummaryLines = formatOutcomeMappingLines(normalizedOutcomeMapping);
      const includeOutcomeTable = selectedOutcomeCount > 0 || category === 'Report' || category === 'Documentation';

      let templateUpload = req.files?.template_file?.[0] || null;
      const pictureUploads = Array.isArray(req.files?.pictures) ? req.files.pictures : [];

      let parsedCaptions = [];
      if (req.body?.picture_captions) {
        try {
          const parsed = JSON.parse(req.body.picture_captions);
          if (Array.isArray(parsed)) parsedCaptions = parsed;
        } catch {}
      }

      const attachedImages = [];

      // If someone dropped an image directly into template_file, handle it cleanly as an attached picture too
      if (templateUpload) {
        const tmplExt = path.extname(templateUpload.originalname).replace('.', '').toLowerCase();
        if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(tmplExt)) {
          attachedImages.push({
            buffer: fs.readFileSync(templateUpload.path),
            ext: tmplExt,
            name: templateUpload.originalname,
            caption: templateUpload.originalname.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ')
          });
          templateUpload = null;
        }
      }

      pictureUploads.forEach((f, idx) => {
        const picExt = path.extname(f.originalname).replace('.', '').toLowerCase() || 'jpg';
        const cap = String(parsedCaptions[idx] || '').trim() || f.originalname.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
        attachedImages.push({
          buffer: fs.readFileSync(f.path),
          ext: picExt,
          name: f.originalname,
          caption: cap
        });
      });

      if (req.body?.gallery_pictures) {
        try {
          const galleryList = JSON.parse(req.body.gallery_pictures);
          if (Array.isArray(galleryList)) {
            for (const g of galleryList.slice(0, 12)) {
              const resolved = await resolveGalleryImageBuffer(g?.url);
              if (resolved) {
                attachedImages.push({
                  buffer: resolved.buffer,
                  ext: resolved.ext,
                  name: g?.name || 'program_photo.' + resolved.ext,
                  caption: String(g?.caption || '').trim() || 'Program Photo'
                });
              }
            }
          }
        } catch {}
      }

      if ((!matter || matter.length < 8) && attachedImages.length === 0 && selectedOutcomeCount === 0) {
        cleanupRequestFiles(req);
        return res.status(400).json({
          success: false,
          message: 'Please enter your document matter/notes, attach pictures, or select Outcome Mapping cells for Stic AI.'
        });
      }

      if (!matter || matter.length < 8) {
        const parts = [];
        if (attachedImages.length > 0) {
          parts.push(`incorporating the ${attachedImages.length} attached photograph(s): ${attachedImages.map((i, idx) => `(${idx + 1}) ${i.caption}`).join(', ')}`);
        }
        if (selectedOutcomeCount > 0) {
          parts.push(`aligned with the verified Outcome Mapping (${outcomeSummaryLines.join('; ')})`);
        }
        matter = `Prepare an official STIC ${category.toLowerCase()} titled "${requestedTitle || category}" ${parts.join(' ')}.`;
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

      if (templateUpload) {
        ext = path.extname(templateUpload.originalname).replace('.', '').toLowerCase() || 'docx';
        uploadedTemplateBuffer = fs.readFileSync(templateUpload.path);
        templateCtx = extractTemplateContext(templateUpload.path, ext);
      }

      const programLabel = programInfo ? `${programInfo.name} (${programInfo.program_code})` : 'General STIC';

      const systemPrompt = `You are "Stic AI", the official document writer & formatting assistant for CSE - STIC (Sustainable Technology & Innovation Club) at SRIT.
The user may have uploaded a template file, attached event/reference pictures, selected CO-PO/PSO Outcome Mapping cells, and given rough notes or matter. Craft a complete, clean, formal, ready-to-submit document using proper headings, clean paragraphs, bullet points, and SRIT CSE-STIC context.
CRITICAL OUTCOME MAPPING RULE:
- Never invent, alter, add, or remove any CO1-CO4 to PO1-PO12/PSO1-PSO3 mappings.
- Do NOT draw a markdown or ASCII CO-PO/PSO table in formattedContent — the portal automatically injects the exact native editable Outcome Mapping table with checkmarks strictly in the user-selected cells.
When pictures are attached, naturally incorporate a concise Visual Documentation / Photographs overview referencing them (the portal automatically embeds the full-resolution pictures into the downloadable file).
Respond strictly in valid JSON with this exact schema:
{
  "documentTitle": "<clear formal document title>",
  "formattedContent": "<full well-formatted document body text with clean headings using '# ' or '## ' and clear sections, including date/venue/objectives/outcomes where applicable>",
  "aiImprovements": "<2-3 concise bullet points or sentences explaining how Stic AI structured and improved the document>",
  "placeholderValues": {
    "<ANY_DETECTED_PLACEHOLDER_KEY>": "<exact value for that placeholder>"
  }
}`;

      const picturesSummaryText = attachedImages.length > 0
        ? `Attached Pictures (${attachedImages.length} will be embedded automatically in the final document):\n` +
          attachedImages.map((im, idx) => `- Figure ${idx + 1} (${im.name}): ${im.caption}`).join('\n')
        : '';

      const outcomeContextText = selectedOutcomeCount > 0
        ? `Verified Outcome Mapping Selections (immutable — portal injects the exact table automatically):\n${outcomeSummaryLines.join('\n')}`
        : '';

      const userPrompt = [
        `Requested Title: ${requestedTitle || '(auto-generate a strong official title)'}`,
        `Document Category: ${category}`,
        `Target Program: ${programLabel}`,
        programInfo ? `Program Details: Date=${programInfo.event_date || 'TBD'}, Venue=${programInfo.venue || 'SRIT'}, Summary=${programInfo.description || ''}` : '',
        templateUpload ? `Uploaded Template File: ${templateUpload.originalname} (.${ext.toUpperCase()})` : 'No external template uploaded.',
        templateCtx.placeholders.length ? `Detected Placeholders in Template: ${templateCtx.placeholders.join(', ')}` : '',
        templateCtx.textSnippet ? `Uploaded Template Reference Content:\n${templateCtx.textSnippet}` : '',
        outcomeContextText,
        picturesSummaryText,
        `User Notes / Matter:\n${matter}`
      ].filter(Boolean).join('\n\n');

      let ai;
      try {
        ai = await callChatGpt({
          systemPrompt,
          userPrompt,
          imageInputs: attachedImages,
          jsonMode: true,
          maxTokens: 2400,
          temperature: 0.4
        });
      } catch (aiErr) {
        if (aiErr.code !== 'AI_UNAVAILABLE') throw aiErr;
        const fallbackTitle = requestedTitle || `${programInfo ? programInfo.name + ' - ' : ''}${category}`;
        const sectionList = [
          `# ${fallbackTitle}`,
          programInfo
            ? `**Program:** ${programLabel} | **Date:** ${programInfo.event_date || new Date().toLocaleDateString('en-IN')} | **Venue:** ${programInfo.venue || 'SRIT'}`
            : `**Department:** CSE – STIC | **Date:** ${new Date().toLocaleDateString('en-IN')}`,
          '## Event Overview & Notes',
          matter,
          selectedOutcomeCount > 0
            ? `## Verified Course Outcome Alignment Summary\n${outcomeSummaryLines.map((l) => `- ${l}`).join('\n')}`
            : ''
        ].filter(Boolean).join('\n\n');
        ai = {
          documentTitle: fallbackTitle,
          formattedContent: sectionList,
          aiImprovements: 'Structured with SRIT CSE–STIC formatting and deterministic Outcome Mapping table.',
          placeholderValues: {}
        };
      }

      const finalTitle = requestedTitle || ai.documentTitle || `STIC_${category.replace(/\s+/g, '_')}`;
      const formattedContent = ai.formattedContent || matter;
      const placeholderValues = ai.placeholderValues && typeof ai.placeholderValues === 'object' ? ai.placeholderValues : {};

      let outputBuffer;
      let outExt = requestedFormat === 'pdf' ? 'pdf' : (requestedFormat === 'docx' ? 'docx' : ext);

      if (templateUpload && uploadedTemplateBuffer && (requestedFormat === '' || requestedFormat === ext)) {
        if (ext === 'docx') {
          outputBuffer = injectIntoExistingDocx(uploadedTemplateBuffer, {
            title: finalTitle,
            formattedContent,
            placeholderValues,
            hasPlaceholders: templateCtx.hasPlaceholders,
            images: attachedImages,
            outcomeMapping: normalizedOutcomeMapping,
            includeOutcomeTable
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
            programLabel,
            images: attachedImages,
            outcomeMapping: normalizedOutcomeMapping,
            includeOutcomeTable
          });
        } else {
          outExt = requestedFormat === 'pdf' ? 'pdf' : 'docx';
          outputBuffer = outExt === 'pdf'
            ? await appendContentToPdf(null, {
                title: finalTitle,
                formattedContent,
                programLabel,
                images: attachedImages,
                outcomeMapping: normalizedOutcomeMapping,
                includeOutcomeTable
              })
            : buildFreshDocxBuffer({
                title: finalTitle,
                content: formattedContent,
                programLabel,
                images: attachedImages,
                outcomeMapping: normalizedOutcomeMapping,
                includeOutcomeTable
              });
        }
      } else if (outExt === 'pdf') {
        outputBuffer = await appendContentToPdf(
          templateUpload && uploadedTemplateBuffer && ext === 'pdf' ? uploadedTemplateBuffer : null,
          {
            title: finalTitle,
            formattedContent,
            programLabel,
            images: attachedImages,
            outcomeMapping: normalizedOutcomeMapping,
            includeOutcomeTable
          }
        );
      } else {
        outExt = 'docx';
        outputBuffer = templateUpload && uploadedTemplateBuffer && ext === 'docx'
          ? injectIntoExistingDocx(uploadedTemplateBuffer, {
              title: finalTitle,
              formattedContent,
              placeholderValues,
              hasPlaceholders: templateCtx.hasPlaceholders,
              images: attachedImages,
              outcomeMapping: normalizedOutcomeMapping,
              includeOutcomeTable
            })
          : buildFreshDocxBuffer({
              title: finalTitle,
              content: formattedContent,
              programLabel,
              images: attachedImages,
              outcomeMapping: normalizedOutcomeMapping,
              includeOutcomeTable
            });
      }

      cleanupRequestFiles(req);

      const safeBase = finalTitle.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'STIC_Document';
      const outputFilename = `${safeBase}_SticAI_${Date.now()}.${outExt}`;
      const generatedUrl = await saveBufferFile(outputBuffer, outputFilename, 'generated');

      logActivity(req, {
        department: 'Content & Documentation',
        action: 'Generated',
        change: `Stic AI generated "${finalTitle}" (${outExt.toUpperCase()}${selectedOutcomeCount ? `, ${selectedOutcomeCount} CO-PO/PSO mappings` : ''}${attachedImages.length ? `, ${attachedImages.length} pictures` : ''})`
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
          embeddedImagesCount: attachedImages.length,
          outcome_mapping: normalizedOutcomeMapping,
          attachedPictures: attachedImages.map((im, idx) => ({
            index: idx + 1,
            name: im.name,
            caption: im.caption
          })),
          program_id: programId,
          program_name: programInfo ? `${programInfo.name} (${programInfo.program_code})` : null,
          category
        }
      });
    } catch (err) {
      cleanupRequestFiles(req);
      console.error('[STIC AI DOC GENERATE ERROR]', err);
      return res.status(err.status || 500).json({
        success: false,
        code: err.code || 'AI_ERROR',
        message: err.message || 'Stic AI failed to generate document.'
      });
    }
  }
);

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
      program_id = null,
      outcome_mapping = null
    } = req.body || {};

    if (!file_url || !file_name) {
      return res.status(400).json({ success: false, message: 'Generated file details are required.' });
    }

    const cleanTitle = (title && String(title).trim()) || file_name.replace(/\.[^/.]+$/, '');
    const progId = program_id ? Number(program_id) : null;
    const serializedOutcome = outcome_mapping ? JSON.stringify(normalizeOutcomeMapping(outcome_mapping)) : null;

    // Ensure a permanently archived copy lives under /uploads/documents (separate from temp /uploads/generated)
    let persistedFileUrl = file_url;
    try {
      const uploadsDir = path.join(__dirname, '..', '..', 'uploads');
      let srcDiskPath = null;
      if (typeof file_url === 'string' && file_url.startsWith('/uploads/')) {
        const candidate = path.join(uploadsDir, file_url.replace('/uploads/', ''));
        if (fs.existsSync(candidate)) srcDiskPath = candidate;
      } else if (typeof file_url === 'string' && file_url.includes('/api/ai/generated/')) {
        const rawFn = decodeURIComponent(file_url.split('/api/ai/generated/')[1].split('?')[0]);
        const candidate = path.join(uploadsDir, 'generated', path.basename(rawFn));
        if (fs.existsSync(candidate)) srcDiskPath = candidate;
      }
      if (srcDiskPath) {
        const buf = fs.readFileSync(srcDiskPath);
        const ext = path.extname(file_name || srcDiskPath).toLowerCase() || `.${file_type || 'pdf'}`;
        const safeBase = String(path.basename(file_name || cleanTitle, ext))
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .slice(0, 80) || 'STIC_Event_Report';
        const permFilename = `${safeBase}-${Date.now()}${ext}`;
        persistedFileUrl = await saveBufferFile(buf, permFilename, 'documents', { keepLocal: true });
      }
    } catch (copyErr) {
      console.warn('[ARCHIVE COPY FALLBACK]', copyErr.message);
    }

    const result = await db.prepare(`
      INSERT INTO documents (
        program_id, title, description, file_url, file_name,
        file_size, file_type, category, outcome_mapping, uploaded_by, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(
      progId,
      cleanTitle,
      description ? String(description).trim() : 'Generated using Stic AI',
      persistedFileUrl,
      file_name,
      Number(file_size) || 0,
      file_type,
      category,
      serializedOutcome,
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

// POST /api/ai/ai-fill-event-report — Stic AI smartly populates the 4-page Event Report Template
router.post(
  '/ai-fill-event-report',
  requireAuth,
  upload.fields([{ name: 'pictures', maxCount: 12 }]),
  async (req, res) => {
    try {
      const notes = String(req.body?.notes || '').trim();
      let existingData = {};
      if (req.body?.existing_report_data) {
        try {
          existingData = JSON.parse(req.body.existing_report_data) || {};
        } catch {
          existingData = {};
        }
      }
      const normalizedMapping = normalizeOutcomeMapping(req.body?.outcome_mapping || existingData.outcomeMapping);
      const selectedCount = countOutcomeSelections(normalizedMapping);
      const outcomeSummary = formatOutcomeMappingLines(normalizedMapping);
      const pictureUploads = Array.isArray(req.files?.pictures) ? req.files.pictures : [];

      if (!notes && pictureUploads.length === 0) {
        cleanupRequestFiles(req);
        return res.status(400).json({
          success: false,
          message: 'Please enter rough notes or attach images for Stic AI to populate the template.'
        });
      }

      const attachedImages = pictureUploads.map((f, idx) => {
        const ext = (path.extname(f.originalname).replace('.', '').toLowerCase() || 'png').replace('jpeg', 'jpg');
        const buf = fs.readFileSync(f.path);
        const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
        return {
          buffer: buf,
          ext,
          name: f.originalname,
          dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
          caption: f.originalname.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ') || `Image ${idx + 1}`
        };
      });

      const systemPrompt = `You are "Stic AI", the official CSE-STIC Event Report assistant at SRIT (Srinivasa Ramanujan Institute of Technology).
Populate the 6-page STIC Event Report Template using ONLY the user's rough notes, attached images, and any already-entered manual fields.

STRICT PRESERVATION & NON-FABRICATION RULES:
1. NEVER invent missing dates, coordinator names, participant counts, target audiences, professional bodies, or facts not present in the user's notes or existing manual fields. Leave unknown fields empty string "" or preserve existingData verbatim.
2. Preserve all factual details and manually entered fields in existingData unless the user's notes explicitly provide missing fields to fill in or ask to polish grammar/formatting.
3. NEVER select or modify Outcome Mapping (CO1-CO4 to PO1-PSO3) cells — leave Outcome Mapping strictly untouched.
4. Return ONLY valid JSON with this exact schema:
{
  "title": "<event title from notes/existing or ''>",
  "eventType": "<event type e.g. Workshop / Hackathon / Seminar if stated or existing>",
  "dates": "<date(s) if stated or existing>",
  "organizedBy": "<preserve existing 'CSE-STIC, Department of CSE' unless notes specify>",
  "targetAudience": "<if stated or existing>",
  "coordinators": "<if stated or existing>",
  "professionalBodies": "<if stated or existing>",
  "briefReportParagraphs": ["<clean, grammatically polished formal paragraphs describing what happened strictly from the notes>"],
  "permissionLetterParagraphs": ["<optional formal permission letter text ONLY if permission letter details appear in notes; otherwise empty []>"],
  "feedbackParagraphs": ["<optional feedback summary text ONLY if feedback details appear in notes; otherwise empty []>"],
  "aiSummaryNote": "<short 1-2 line summary of improvements applied>"
}`;

      const userPrompt = [
        `Existing Manual Template Fields (preserve all entered facts):\n${JSON.stringify({
          title: existingData.title || '',
          eventType: existingData.eventType || '',
          dates: existingData.dates || '',
          organizedBy: existingData.organizedBy || 'CSE-STIC, Department of CSE',
          targetAudience: existingData.targetAudience || '',
          coordinators: existingData.coordinators || '',
          professionalBodies: existingData.professionalBodies || '',
          hasBriefReportText: Boolean(existingData.briefReportHtml && String(existingData.briefReportHtml).replace(/<[^>]+>/g, '').trim())
        }, null, 2)}`,
        selectedCount > 0 ? `User Selected Outcome Mapping (read-only context):\n${outcomeSummary.join('\n')}` : '',
        attachedImages.length > 0 ? `User attached ${attachedImages.length} image(s): ${attachedImages.map((im) => im.name).join(', ')}` : '',
        `User Rough Notes:\n${notes || '(No text notes; format brief caption notes for attached images)'}`
      ].filter(Boolean).join('\n\n');

      let ai;
      try {
        ai = await callChatGpt({
          systemPrompt,
          userPrompt,
          imageInputs: attachedImages,
          jsonMode: true,
          maxTokens: 3500,
          temperature: 0.25
        });
      } catch (aiErr) {
        if (aiErr.code !== 'AI_UNAVAILABLE') throw aiErr;
        const rawParas = notes
          .split(/\r?\n+/)
          .map((l) => l.trim())
          .filter(Boolean);
        ai = {
          title: existingData.title || '',
          eventType: existingData.eventType || '',
          dates: existingData.dates || '',
          organizedBy: existingData.organizedBy || 'CSE-STIC, Department of CSE',
          targetAudience: existingData.targetAudience || '',
          coordinators: existingData.coordinators || '',
          professionalBodies: existingData.professionalBodies || '',
          briefReportParagraphs: rawParas.length > 0
            ? rawParas
            : (attachedImages.length > 0 ? ['Visual documentation and event highlights attached below.'] : []),
          permissionLetterParagraphs: [],
          feedbackParagraphs: [],
          aiSummaryNote: 'Formatted your notes and images cleanly into the STIC Event Report Template.'
        };
      }

      cleanupRequestFiles(req);

      const toParagraphsHtml = (arr) =>
        (Array.isArray(arr) ? arr : [])
          .filter((p) => String(p || '').trim())
          .map((p) => `<p style="text-align: justify;">${escapeXml(String(p).trim())}</p>`)
          .join('');

      const imagesHtml = attachedImages
        .map(
          (im) =>
            `<div class="doc-inline-img-wrap" data-align="center" style="width: 68%;" contenteditable="false"><img src="${im.dataUrl}" alt="${escapeXml(im.caption)}" style="width: 100%; height: auto; display: block;" /></div>`
        )
        .join('');

      return res.json({
        success: true,
        message: 'Stic AI populated the Event Report Template cleanly.',
        data: {
          title: existingData.title || ai.title || '',
          eventType: existingData.eventType || ai.eventType || '',
          dates: existingData.dates || ai.dates || '',
          organizedBy: existingData.organizedBy || ai.organizedBy || 'CSE-STIC, Department of CSE',
          targetAudience: existingData.targetAudience || ai.targetAudience || '',
          coordinators: existingData.coordinators || ai.coordinators || '',
          professionalBodies: existingData.professionalBodies || ai.professionalBodies || '',
          briefAppendHtml: `${toParagraphsHtml(ai.briefReportParagraphs)}${imagesHtml}`,
          permissionAppendHtml: toParagraphsHtml(ai.permissionLetterParagraphs),
          feedbackAppendHtml: toParagraphsHtml(ai.feedbackParagraphs),
          aiSummaryNote: ai.aiSummaryNote || 'Formatted cleanly without altering facts or Outcome Mapping.'
        }
      });
    } catch (err) {
      cleanupRequestFiles(req);
      console.error('[AI FILL EVENT REPORT ERROR]', err);
      return res.status(err.status || 500).json({
        success: false,
        message: err.message || 'Stic AI failed to populate template.'
      });
    }
  }
);

// POST /api/ai/inspect-pdf — Read uploaded multipage PDF page count & dimensions for lossless preservation
router.post('/inspect-pdf', requireAuth, upload.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No PDF file uploaded.' });
    }
    const buf = fs.readFileSync(req.file.path);
    const loadedPdf = await PDFDocument.load(buf, { ignoreEncryption: true });
    const pages = loadedPdf.getPages();
    const pageSizes = pages.map((pg) => {
      const sz = pg.getSize();
      return { width: sz.width || 595.28, height: sz.height || 841.89 };
    });
    const dataUrl = `data:application/pdf;base64,${buf.toString('base64')}`;
    const pageTexts = pages.map((_, idx) => `Attached PDF page ${idx + 1} of ${pages.length}`);
    cleanupRequestFiles(req);
    return res.json({
      success: true,
      data: {
        id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: req.file.originalname || 'attached_document.pdf',
        pageCount: pages.length,
        pageSizes,
        pageTexts,
        dataUrl
      }
    });
  } catch (err) {
    cleanupRequestFiles(req);
    console.error('[INSPECT PDF ERROR]', err);
    return res.status(400).json({
      success: false,
      message: err.message || 'Unable to parse uploaded PDF document.'
    });
  }
});

// POST /api/ai/export-event-report — Compile faithful A4 PDF or editable Word (.docx)
router.post('/export-event-report', requireAuth, async (req, res) => {
  try {
    const { reportData = {}, format = 'pdf', outcomeMapping = null, desiredFileName = '' } = req.body || {};
    const cleanFormat = String(format || 'pdf').toLowerCase() === 'docx' ? 'docx' : 'pdf';
    const mergedData = {
      ...reportData,
      outcomeMapping: normalizeOutcomeMapping(outcomeMapping || reportData.outcomeMapping)
    };

    const outputBuffer =
      cleanFormat === 'pdf'
        ? await buildEventReportPdfBuffer(mergedData)
        : buildEventReportDocxBuffer(mergedData);

    const baseSource = String(desiredFileName || mergedData.title || 'STIC_Event_Report')
      .replace(/\.(pdf|docx)$/i, '')
      .trim();
    const safeBase = baseSource
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 64) || 'STIC_Event_Report';
    const diskFilename = `${safeBase}_${Date.now()}.${cleanFormat}`;
    const displayFilename = `${safeBase}.${cleanFormat}`;
    const downloadUrl = await saveBufferFile(outputBuffer, diskFilename, 'generated', { keepLocal: true });
    const apiDownloadUrl = `/api/ai/generated/${encodeURIComponent(diskFilename)}?name=${encodeURIComponent(displayFilename)}`;

    logActivity(req, {
      department: 'Content & Documentation',
      action: 'Generated',
      change: `Exported Dynamic Event Report "${mergedData.title || 'STIC Event Report'}" (${cleanFormat.toUpperCase()})`
    });

    return res.json({
      success: true,
      message: `Event Report ${cleanFormat.toUpperCase()} ready!`,
      data: {
        title: mergedData.title || 'STIC Event Report',
        file_name: displayFilename,
        disk_file_name: diskFilename,
        file_size: outputBuffer.length,
        file_type: cleanFormat,
        download_url: downloadUrl,
        api_download_url: apiDownloadUrl
      }
    });
  } catch (err) {
    console.error('[EXPORT EVENT REPORT ERROR]', err);
    return res.status(500).json({
      success: false,
      message: err.message || 'Failed to export Event Report.'
    });
  }
});

// GET /api/ai/generated/:filename — Authenticated reliable binary download endpoint
router.get('/generated/:filename', requireAuth, async (req, res) => {
  try {
    const safeFile = path.basename(String(req.params.filename || ''));
    if (!safeFile || safeFile.includes('..')) {
      return res.status(400).json({ success: false, message: 'Invalid filename.' });
    }
    const generatedPath = path.join(__dirname, '..', '..', 'uploads', 'generated', safeFile);
    if (!fs.existsSync(generatedPath)) {
      return res.status(404).json({ success: false, message: 'Generated file not found on server.' });
    }
    const buffer = fs.readFileSync(generatedPath);
    const ext = path.extname(safeFile).replace('.', '').toLowerCase();
    const mime = ext === 'pdf'
      ? 'application/pdf'
      : ext === 'docx'
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : 'application/octet-stream';
    const requestedName = path.basename(String(req.query.name || safeFile)).replace(/[^a-zA-Z0-9._ -]/g, '_') || safeFile;

    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Content-Disposition', `attachment; filename="${requestedName}"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.send(buffer);
  } catch (err) {
    console.error('[DOWNLOAD GENERATED ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to download generated document.' });
  }
});

// ============================================================
// STIC AI – ISOLATED EVENT NOTES STORAGE & MULTIMODAL BRIEF GENERATOR
// ============================================================

function resolveNotesContextKey({ context_key, draft_id, program_id }) {
  const cleanKey = String(context_key || '').trim();
  if (cleanKey) return cleanKey;
  if (draft_id && Number(draft_id) > 0) return `draft:${Number(draft_id)}`;
  if (program_id && String(program_id) !== '__general__' && Number(program_id) > 0) {
    return `program:${Number(program_id)}`;
  }
  return '';
}

function stripHtmlPlainText(html) {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractVisionImageListFromReport(reportData = {}) {
  const out = [];
  const seen = new Set();

  const pushSrc = (src, tagLabel) => {
    if (!src || typeof src !== 'string' || seen.has(src)) return;
    seen.add(src);
    const trimmed = src.trim();
    if (trimmed.startsWith('data:image/')) {
      const m = trimmed.match(/^data:image\/([a-zA-Z0-9+]+);base64,([\s\S]+)$/);
      if (!m) return;
      const ext = m[1].toLowerCase().replace('jpeg', 'jpg');
      if (!['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return;
      out.push({ label: tagLabel, ext, buffer: Buffer.from(m[2], 'base64') });
    } else if (trimmed.startsWith('/uploads/')) {
      const rel = trimmed.replace(/^\/uploads\//, '');
      const abs = path.join(__dirname, '..', '..', 'uploads', rel);
      if (fs.existsSync(abs)) {
        const ext = (path.extname(abs).replace('.', '').toLowerCase() || 'png').replace('jpeg', 'jpg');
        if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
          out.push({ label: tagLabel, ext, buffer: fs.readFileSync(abs) });
        }
      }
    }
  };

  (Array.isArray(reportData.eventPictures) ? reportData.eventPictures : []).forEach((pic, idx) => {
    if (pic?.imageDataUrl) {
      pushSrc(pic.imageDataUrl, `Event Photograph Fig 1.${idx + 1}${pic.caption ? ` (${pic.caption})` : ''}`);
    }
  });

  const htmlSources = [
    { key: 'eventFlyerHtml', label: 'Event Flyer Image' },
    { key: 'permissionLetterHtml', label: 'Permission Letter Image' },
    { key: 'feedbackFormHtml', label: 'Feedback Screenshot' },
    { key: 'briefReportHtml', label: 'Brief Report Attached Image' }
  ];
  for (const srcItem of htmlSources) {
    const html = String(reportData[srcItem.key] || '');
    const imgRe = /<img\b[^>]*src=["']([^"']+)["'][^>]*>/gi;
    let m;
    while ((m = imgRe.exec(html)) !== null) {
      pushSrc(m[1], srcItem.label);
    }
  }
  return out;
}

// GET /api/ai/event-notes — Retrieve saved Event Notes strictly isolated per context/draft/program
router.get('/event-notes', requireAuth, async (req, res) => {
  try {
    const contextKey = resolveNotesContextKey({
      context_key: req.query.context_key,
      draft_id: req.query.draft_id,
      program_id: req.query.program_id
    });
    if (!contextKey) {
      return res.json({ success: true, data: { context_key: '', notes_text: '', updated_at: null } });
    }

    let row = await db.prepare('SELECT * FROM stic_event_ai_notes WHERE context_key = ?').get(contextKey);
    if (!row && req.query.draft_id && Number(req.query.draft_id) > 0) {
      row = await db
        .prepare('SELECT * FROM stic_event_ai_notes WHERE draft_id = ? ORDER BY updated_at DESC LIMIT 1')
        .get(Number(req.query.draft_id));
    }

    return res.json({
      success: true,
      data: row
        ? {
            context_key: row.context_key,
            draft_id: row.draft_id,
            program_id: row.program_id,
            event_title: row.event_title,
            notes_text: row.notes_text || '',
            last_generated_brief: row.last_generated_brief || '',
            updated_at: row.updated_at
          }
        : {
            context_key: contextKey,
            notes_text: '',
            last_generated_brief: '',
            updated_at: null
          }
    });
  } catch (err) {
    console.error('[GET EVENT NOTES ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve saved STIC AI event notes.' });
  }
});

// POST /api/ai/event-notes — Save Event Notes permanently into DB isolated per event/document context
router.post('/event-notes', requireAuth, async (req, res) => {
  try {
    const {
      context_key,
      draft_id = null,
      program_id = null,
      event_title = '',
      notes_text = ''
    } = req.body || {};

    const cleanKey = resolveNotesContextKey({ context_key, draft_id, program_id });
    if (!cleanKey) {
      return res.status(400).json({ success: false, message: 'Missing event context identifier for saving STIC AI notes.' });
    }

    const cleanDraftId = draft_id && Number(draft_id) > 0 ? Number(draft_id) : null;
    const cleanProgId = program_id && String(program_id) !== '__general__' && Number(program_id) > 0 ? Number(program_id) : null;
    const cleanTitle = String(event_title || '').trim();
    const cleanNotes = String(notes_text || '');
    const userLabel = req.user?.username || 'admin';
    const nowIso = new Date().toISOString();

    const existing = await db.prepare('SELECT id FROM stic_event_ai_notes WHERE context_key = ?').get(cleanKey);
    if (existing) {
      await db
        .prepare(`
          UPDATE stic_event_ai_notes SET
            draft_id = COALESCE(?, draft_id),
            program_id = COALESCE(?, program_id),
            event_title = ?,
            notes_text = ?,
            updated_by = ?,
            updated_at = ?
          WHERE context_key = ?
        `)
        .run(cleanDraftId, cleanProgId, cleanTitle, cleanNotes, userLabel, nowIso, cleanKey);
    } else {
      await db
        .prepare(`
          INSERT INTO stic_event_ai_notes (
            context_key, draft_id, program_id, event_title, notes_text, updated_by, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `)
        .run(cleanKey, cleanDraftId, cleanProgId, cleanTitle, cleanNotes, userLabel, nowIso);
    }

    return res.json({
      success: true,
      message: 'Saved event notes cleanly to STIC AI.',
      data: {
        context_key: cleanKey,
        draft_id: cleanDraftId,
        program_id: cleanProgId,
        event_title: cleanTitle,
        notes_text: cleanNotes,
        updated_at: nowIso
      }
    });
  } catch (err) {
    console.error('[SAVE EVENT NOTES ERROR]', err);
    return res.status(500).json({ success: false, message: 'Failed to save STIC AI event notes.' });
  }
});

// POST /api/ai/generate-brief-report — NDJSON streaming multimodal Brief Report generator
router.post('/generate-brief-report', requireAuth, async (req, res) => {
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  const emitLine = (obj) => {
    try {
      res.write(`${JSON.stringify(obj)}\n`);
    } catch {
      // client closed stream
    }
  };

  try {
    const {
      context_key = '',
      draft_id = null,
      program_id = null,
      live_notes = '',
      reportData = {},
      outcomeMapping = null
    } = req.body || {};

    // STEP 1: Reading template information
    const normalizedMap = normalizeOutcomeMapping(outcomeMapping || reportData.outcomeMapping);
    const selectedOutcomeSummary = formatOutcomeMappingLines(normalizedMap);
    const templateMeta = {
      title: String(reportData.title || '').trim(),
      eventType: String(reportData.eventType || '').trim(),
      dates: String(reportData.dates || '').trim(),
      organizedBy: String(reportData.organizedBy || 'CSE-STIC, Department of CSE').trim(),
      targetAudience: String(reportData.targetAudience || '').trim(),
      coordinators: String(reportData.coordinators || '').trim(),
      professionalBodies: String(reportData.professionalBodies || '').trim(),
      outcomes: Array.isArray(reportData.outcomes) ? reportData.outcomes.filter((o) => String(o || '').trim()) : []
    };
    emitLine({ step: 'read_template', status: 'done' });

    // STEP 2: Retrieving saved event notes
    const cleanKey = resolveNotesContextKey({ context_key, draft_id, program_id });
    let savedNotesText = '';
    if (cleanKey) {
      const noteRow = await db.prepare('SELECT notes_text FROM stic_event_ai_notes WHERE context_key = ?').get(cleanKey);
      if (noteRow?.notes_text) savedNotesText = String(noteRow.notes_text);
    }
    const primaryEventNotes = String(live_notes || '').trim() || savedNotesText.trim();
    emitLine({ step: 'retrieve_notes', status: 'done', hasNotes: Boolean(primaryEventNotes) });

    // STEP 3: Analyzing uploaded photographs & flyer/document images via multimodal Vision + OCR
    const allImages = extractVisionImageListFromReport(reportData);
    let visionInsights = [];
    if (allImages.length > 0) {
      const chunks = [];
      for (let i = 0; i < allImages.length; i += 3) {
        chunks.push(allImages.slice(i, i + 3));
      }
      for (let cIdx = 0; cIdx < chunks.length && cIdx < 2; cIdx++) {
        const chunk = chunks[cIdx];
        try {
          const visResult = await callChatGpt({
            systemPrompt: `You are inspecting uploaded event photographs, flyers, banners, or scanned documents for SRIT CSE-STIC.
Read ALL visible text (OCR) including event titles, dates, venues, speaker/guest names, awards, schedules, student participation scenes, and activities shown in these images.
Strictly report ONLY what is clearly visible in the images without guessing unreadable details. Return JSON: {"summary": "<concise factual visual & OCR summary>"}`,
            userPrompt: `Attached image labels:\n${chunk.map((im, idx) => `${idx + 1}. ${im.label}`).join('\n')}\nExtract visible details cleanly.`,
            imageInputs: chunk,
            jsonMode: true,
            maxTokens: 700,
            temperature: 0.15
          });
          if (visResult?.summary) visionInsights.push(visResult.summary);
        } catch (visErr) {
          if (visErr.code === 'AI_UNAVAILABLE' || visErr.code === 'INVALID_API_KEY') throw visErr;
          visionInsights.push(`Visual files attached (${chunk.map((c) => c.label).join(', ')}).`);
        }
      }
    }
    emitLine({ step: 'analyze_photos', status: 'done', imageCount: allImages.length });

    // STEP 4: Extracting document information (Permission Letter, Flyers, Feedback, PDFs)
    const docExtracts = {
      permissionLetter: stripHtmlPlainText(reportData.permissionLetterHtml),
      eventFlyer: stripHtmlPlainText(reportData.eventFlyerHtml),
      feedbackForm: stripHtmlPlainText(reportData.feedbackFormHtml),
      attachedPdfs: [
        ...(reportData.permissionPdfs || []),
        ...(reportData.flyerPdfs || []),
        ...(reportData.feedbackPdfs || []),
        ...(reportData.briefPdfs || [])
      ].map((p) => ({
        name: p.name,
        pages: p.pageCount || 1,
        textPreview: Array.isArray(p.pageTexts) ? p.pageTexts.filter(Boolean).join(' ') : ''
      })),
      manualBriefBeforeGeneration: stripHtmlPlainText(reportData.briefReportHtml)
    };
    emitLine({ step: 'extract_docs', status: 'done' });

    // Require at least minimal source data (notes OR template fields OR images OR docs)
    const hasAnyEvidence =
      Boolean(primaryEventNotes) ||
      Boolean(templateMeta.title) ||
      allImages.length > 0 ||
      Boolean(docExtracts.permissionLetter || docExtracts.eventFlyer || docExtracts.feedbackForm || docExtracts.manualBriefBeforeGeneration);

    if (!hasAnyEvidence) {
      emitLine({
        error: 'Please fill in Event details, upload photographs/documents, or save Event Notes before generating the Brief Report.'
      });
      res.end();
      return;
    }

    // STEP 5: Generating professional academic Brief Report (150-250 words, 2-4 paragraphs)
    const genSystemPrompt = `You are "STIC AI", the academic event documentation assistant for CSE-STIC (Sustainable Technology & Innovation Club) at Srinivasa Ramanujan Institute of Technology (SRIT Autonomous).

TASK:
Write ONLY the "Brief Report on the Event" section in formal, clear, grammatically accurate academic English using ALL supplied template information, Event Notes, uploaded image/OCR visual analyses, and document extracts.

CRITICAL RULES:
1. Primary Guidance: Treat "Event Notes" as the primary source of truth for what actually happened during the event. Note that Event Notes may be written in English, Telugu (తెలుగు), or Telugu-English mixed language (Tenglish) — accurately understand and translate all Telugu / Tenglish details into crisp formal academic English.
2. Length & Structure: Write approximately 150 to 250 words organized cleanly into 2 to 4 cohesive paragraphs covering whichever of the following are supported by the supplied facts:
   - Introduction and purpose of the event
   - Event organization (organizer, coordinators, professional bodies)
   - Activities conducted & key highlights
   - Student participation & learning experiences
   - Achievements, feedback insights & outcomes
   - Conclusion
3. STRICT NON-FABRICATION: NEVER invent participant counts, speaker/guest names, dates, venues, awards, activities, or outcomes that are NOT present in the supplied template fields, notes, documents, or OCR image analysis.
4. No fluff: Avoid generic AI clichés ("testament to excellence", "resounding success", "pivotal milestone"), filler phrases, or repetitive padding.
5. Conflict Check: If two supplied inputs directly contradict each other (e.g., Date in template says X while Event Notes or Flyer OCR says Y), pick the more explicit/Event Notes detail or present clearly and list the conflict in "conflicts".

Return STRICT JSON ONLY:
{
  "paragraphs": ["<Paragraph 1>", "<Paragraph 2>", ...],
  "conflicts": ["<optional short description of any conflicting date/count/detail for user review>"],
  "notesTranslated": <true if Telugu or Telugu-English text was interpreted, else false>
}`;

    const genUserPrompt = [
      `TEMPLATE FIELDS:\n${JSON.stringify(templateMeta, null, 2)}`,
      selectedOutcomeSummary.length > 0 ? `SELECTED OUTCOME MAPPING:\n${selectedOutcomeSummary.join('\n')}` : '',
      `PRIMARY EVENT NOTES (English / Telugu / Tenglish):\n${primaryEventNotes || '(None saved in right-side Event Notes)'}`,
      visionInsights.length > 0 ? `VISION & OCR ANALYSIS OF UPLOADED PHOTOGRAPHS / FLYERS / SCANS (${allImages.length} images):\n${visionInsights.join('\n\n')}` : 'VISION & OCR IMAGES: None uploaded',
      `DOCUMENT SECTIONS TEXT:\n${JSON.stringify(docExtracts, null, 2)}`
    ]
      .filter(Boolean)
      .join('\n\n');

    const aiResponse = await callChatGpt({
      systemPrompt: genSystemPrompt,
      userPrompt: genUserPrompt,
      jsonMode: true,
      maxTokens: 1600,
      temperature: 0.25
    });

    const paragraphs = Array.isArray(aiResponse?.paragraphs)
      ? aiResponse.paragraphs.map((p) => String(p || '').trim()).filter(Boolean)
      : [];

    if (paragraphs.length === 0) {
      throw new Error('STIC AI did not return structured report paragraphs. Please add more event details and try again.');
    }

    const conflicts = Array.isArray(aiResponse?.conflicts)
      ? aiResponse.conflicts.map((c) => String(c || '').trim()).filter(Boolean)
      : [];

    const briefHtml = paragraphs
      .map((p) => `<p style="text-align: justify;">${escapeXml(p)}</p>`)
      .join('');
    const wordCount = paragraphs
      .join(' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;

    if (cleanKey) {
      const existingRow = await db.prepare('SELECT id FROM stic_event_ai_notes WHERE context_key = ?').get(cleanKey);
      const nowIso = new Date().toISOString();
      if (existingRow) {
        await db
          .prepare('UPDATE stic_event_ai_notes SET last_generated_brief = ?, updated_at = ? WHERE context_key = ?')
          .run(briefHtml, nowIso, cleanKey);
      } else {
        await db
          .prepare(
            'INSERT INTO stic_event_ai_notes (context_key, draft_id, program_id, event_title, notes_text, last_generated_brief, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
          )
          .run(
            cleanKey,
            draft_id ? Number(draft_id) : null,
            program_id && program_id !== '__general__' ? Number(program_id) : null,
            templateMeta.title,
            primaryEventNotes,
            briefHtml,
            req.user?.username || 'admin',
            nowIso
          );
      }
    }

    emitLine({ step: 'generate_report', status: 'done', wordCount });
    emitLine({
      done: true,
      data: {
        paragraphs,
        briefHtml,
        conflicts,
        wordCount,
        notesTranslated: Boolean(aiResponse?.notesTranslated)
      }
    });

    logActivity(req, {
      department: 'Content & Documentation',
      action: 'AI Generated',
      change: `Generated Brief Report (${wordCount} words) via STIC AI for "${templateMeta.title || 'Event Report'}"`
    });
    res.end();
  } catch (err) {
    console.error('[GENERATE BRIEF REPORT ERROR]', err);
    emitLine({
      error: err.message || 'STIC AI failed to generate the Brief Report. Please verify AI service configuration and try again.'
    });
    res.end();
  }
});

// =========================================================================
// CHATGPT-STYLE INTELLIGENT EVENT REPORT CONVERSATION & EXACT TEMPLATE TRANSFER
// =========================================================================

function extractReadableTextFromPdfBuffer(buffer) {
  const chunks = [];
  const decodePdfStr = (s) =>
    String(s || '')
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, ' ')
      .replace(/\\t/g, ' ')
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/\\\\/g, '\\');

  const scanTextOperators = (txt) => {
    const out = [];
    for (const m of txt.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g)) {
      const cleaned = decodePdfStr(m[1]).replace(/[^\x20-\x7E\n]/g, ' ').trim();
      if (cleaned) out.push(cleaned);
    }
    for (const m of txt.matchAll(/\[([\s\S]*?)\]\s*TJ/g)) {
      const inner = [];
      for (const sm of m[1].matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)) {
        inner.push(decodePdfStr(sm[1]));
      }
      const joined = inner.join('').replace(/[^\x20-\x7E\n]/g, ' ').trim();
      if (joined) out.push(joined);
    }
    return out.join(' ').replace(/\s+/g, ' ').trim();
  };

  try {
    const rawStr = buffer.toString('latin1');
    const direct = scanTextOperators(rawStr);
    if (direct) chunks.push(direct);

    // Inflate FlateDecode streams safely using Node built-in zlib
    for (const streamMatch of rawStr.matchAll(/stream[\r\n]+([\s\S]*?)[\r\n]+endstream/g)) {
      const sliceStr = streamMatch[1];
      if (!sliceStr || sliceStr.length < 12) continue;
      const streamBuf = Buffer.from(sliceStr, 'latin1');
      if (streamBuf[0] === 0x78) {
        try {
          const inflated = zlib.inflateSync(streamBuf).toString('latin1');
          const t = scanTextOperators(inflated);
          if (t) chunks.push(t);
        } catch {}
      }
    }
  } catch {}
  return chunks.join('\n').replace(/\s+/g, ' ').trim().slice(0, 6000);
}

function classifyDocumentRoleByText(filename, extractedText) {
  const hay = `${filename || ''} ${extractedText || ''}`.toLowerCase();
  if (/(permission|approval|requisition|request letter|respected sir|respected madam|hod|principal|seeking permission)/.test(hay)) {
    return 'permission';
  }
  if (/(flyer|poster|brochure|invitation|cordially invites|register now|venue:|schedule)/.test(hay)) {
    return 'flyer';
  }
  if (/(feedback|survey|rating|questionnaire|google form|participants response|satisfaction)/.test(hay)) {
    return 'feedback';
  }
  return 'brief';
}

async function parseSupportingDocumentFile(file) {
  const ext = path.extname(file.originalname || '').replace('.', '').toLowerCase();
  const buf = fs.readFileSync(file.path);
  const name = file.originalname || `document.${ext || 'txt'}`;

  if (ext === 'pdf') {
    const loadedPdf = await PDFDocument.load(buf, { ignoreEncryption: true });
    const pages = loadedPdf.getPages();
    const pageSizes = pages.map((pg) => {
      const sz = pg.getSize();
      return { width: sz.width || 595.28, height: sz.height || 841.89 };
    });
    const extractedText = extractReadableTextFromPdfBuffer(buf);
    const sectionRole = classifyDocumentRoleByText(name, extractedText);
    return {
      kind: 'pdf',
      name,
      ext,
      sectionRole,
      extractedText,
      pdfAttachment: {
        id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        pageCount: pages.length,
        pageSizes,
        pageTexts: pages.map((_, idx) => `Attached PDF page ${idx + 1} of ${pages.length}`),
        dataUrl: `data:application/pdf;base64,${buf.toString('base64')}`
      },
      embeddedImages: []
    };
  }

  if (ext === 'docx' || ext === 'pptx') {
    const extracted = [];
    const embeddedImages = [];
    try {
      const zip = new PizZip(buf);
      const xmlPrefix = ext === 'docx' ? 'word/' : 'ppt/';
      Object.keys(zip.files)
        .filter((k) => k.startsWith(xmlPrefix) && k.endsWith('.xml'))
        .sort()
        .forEach((k) => {
          const text = zip.files[k]
            .asText()
            .replace(/<\/(w:p|a:p)>/gi, '\n')
            .replace(/<[^>]+>/g, ' ')
            .replace(/[ \t]+/g, ' ')
            .trim();
          if (text) extracted.push(text);
        });
      if (ext === 'docx') {
        Object.keys(zip.files)
          .filter((k) => /^word\/media\//i.test(k) && !zip.files[k].dir)
          .slice(0, 8)
          .forEach((k) => {
            const mExt = path.extname(k).replace('.', '').toLowerCase();
            if (['png', 'jpg', 'jpeg'].includes(mExt)) {
              const mBuf = zip.files[k].asNodeBuffer();
              const dims = getImageDimensions(mBuf, mExt);
              const mime = mExt === 'png' ? 'image/png' : 'image/jpeg';
              embeddedImages.push({
                name: path.basename(k),
                ext: mExt,
                buffer: mBuf,
                width: dims.width,
                height: dims.height,
                dataUrl: `data:${mime};base64,${mBuf.toString('base64')}`
              });
            }
          });
      }
    } catch {}
    const extractedText = extracted.join('\n').slice(0, 8000);
    return {
      kind: 'doc',
      name,
      ext,
      sectionRole: classifyDocumentRoleByText(name, extractedText),
      extractedText,
      pdfAttachment: null,
      embeddedImages
    };
  }

  // Fallback for .doc, .txt, .md, .csv: extract clean printable sequences
  const raw = buf.toString('utf8');
  const extractedText = raw.replace(/[^\x20-\x7E\r\n\t]/g, ' ').replace(/[ \t]{2,}/g, ' ').trim().slice(0, 8000);
  return {
    kind: 'text',
    name,
    ext,
    sectionRole: classifyDocumentRoleByText(name, extractedText),
    extractedText,
    pdfAttachment: null,
    embeddedImages: []
  };
}

function heuristicClassifyImageRole(name, userMessage) {
  const hay = `${name || ''} ${userMessage || ''}`.toLowerCase();
  if (/(flyer|poster|brochure|banner|invite)/.test(name.toLowerCase())) return 'flyer';
  if (/(permission|approval|letter|hod|signed_letter)/.test(name.toLowerCase())) return 'permission';
  if (/(feedback|survey|rating|chart|form|response)/.test(name.toLowerCase())) return 'feedback';
  return 'event_photo';
}

async function analyzeAndClassifyImages(imageItems, userMessage) {
  if (!imageItems || imageItems.length === 0) return [];
  const results = imageItems.map((im, idx) => ({
    index: idx,
    name: im.name,
    ext: im.ext,
    width: im.width,
    height: im.height,
    dataUrl: im.dataUrl,
    buffer: im.buffer,
    role: heuristicClassifyImageRole(im.name, userMessage),
    caption: '',
    ocrSummary: ''
  }));

  try {
    for (let start = 0; start < imageItems.length && start < 9; start += 3) {
      const batch = imageItems.slice(start, start + 3);
      const vis = await callChatGpt({
        systemPrompt: `Inspect each uploaded image for an academic Event Report (SRIT CSE-STIC) and classify which report section it belongs to:
- "flyer": Event poster, brochure, invitation, or promotional schedule banner.
- "permission": Scanned formal permission/approval letter.
- "feedback": Feedback form screenshot, rating chart, or response table.
- "event_photo": Event photographs, stage/auditorium scenes, student participation, certificates/awards, demos, or group photos.

Return STRICT JSON ONLY:
{
  "items": [
    { "idx": 0, "role": "event_photo|flyer|permission|feedback", "caption": "<short factual caption ONLY from visible text/scene, or empty string>", "ocr": "<key visible text like date/title/speaker if readable, else empty string>" }
  ]
}`,
        userPrompt: `User prompt context: ${userMessage || '(none)'}\nImages in batch:\n${batch.map((b, j) => `${j}: ${b.name}`).join('\n')}`,
        imageInputs: batch,
        jsonMode: true,
        maxTokens: 700,
        temperature: 0.15
      });

      if (Array.isArray(vis?.items)) {
        vis.items.forEach((entry, j) => {
          const targetIdx = start + (Number.isInteger(entry?.idx) ? entry.idx : j);
          if (results[targetIdx]) {
            const role = String(entry.role || '').toLowerCase();
            if (['flyer', 'permission', 'feedback', 'event_photo'].includes(role)) {
              results[targetIdx].role = role;
            }
            if (typeof entry.caption === 'string') {
              results[targetIdx].caption = entry.caption.trim().slice(0, 140);
            }
            if (typeof entry.ocr === 'string') {
              results[targetIdx].ocrSummary = entry.ocr.trim().slice(0, 400);
            }
          }
        });
      }
    }
  } catch (visErr) {
    console.warn('[STIC AI IMAGE CLASSIFY FALLBACK]', visErr.message);
  }

  return results;
}

function normalizeSentenceCase(text) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  const capitalized = s.charAt(0).toUpperCase() + s.slice(1);
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`;
}

function buildDeterministicReportFallback({ userMessage, existingReportData = {}, parsedDocs = [], classifiedImages = [] }) {
  const msg = String(userMessage || '').trim();
  const docTexts = parsedDocs.map((d) => String(d.extractedText || '').trim()).filter(Boolean);
  const fullCorpus = [msg, ...docTexts].filter(Boolean).join('\n');

  const existingTitle = String(existingReportData.title || '').trim();
  const existingType = String(existingReportData.eventType || '').trim();
  const existingDates = String(existingReportData.dates || '').trim();
  const existingOrg = String(existingReportData.organizedBy || '').trim();
  const existingAudience = String(existingReportData.targetAudience || '').trim();
  const existingCoord = String(existingReportData.coordinators || '').trim();
  const existingBodies = String(existingReportData.professionalBodies || '').trim();
  const hasExistingBrief = Boolean(stripHtmlPlainText(existingReportData.briefReportHtml || ''));

  // Extract explicit event title without falling back to auxiliary permission/feedback filenames
  let extractedTitle = '';
  const explicitRename = msg.match(/(?:change|rename|set|update)\s+(?:the\s+)?(?:event\s+)?(?:title|name)\s+to\s+["']?([A-Za-z0-9][A-Za-z0-9\s\-&.:()]{1,60}?)["']?(?=[.,;\n]|$)/i);
  const titleFromPrompt = msg.match(/(?:event\s+report|report)\s+(?:for|on|about)\s+["']?([A-Za-z0-9][A-Za-z0-9\s\-&.:()]{1,60}?)["']?(?=[.,;\n]|$|\s+(?:organized|conducted|held|it\s+was|which|with|on\s+\d))/i);
  const titleFromColon = fullCorpus.match(/event\s*(?:title|name)\s*[:\-]\s*([^\n.,;]+)/i);
  const titleFromPerm = fullCorpus.match(/permission\s+letter\s+(?:for|of)\s+["']?([A-Za-z0-9][A-Za-z0-9\s\-&.:()]{1,60}?)["']?(?=[.,;\n]|$)/i);

  if (explicitRename?.[1]) {
    extractedTitle = explicitRename[1].trim();
  } else if (existingTitle) {
    extractedTitle = existingTitle;
  } else if (titleFromPrompt?.[1]) {
    extractedTitle = titleFromPrompt[1].trim();
  } else if (titleFromColon?.[1]) {
    extractedTitle = titleFromColon[1].trim();
  } else if (titleFromPerm?.[1]) {
    extractedTitle = titleFromPerm[1].trim();
  } else {
    const primaryDoc = parsedDocs.find((d) => !/(permission|feedback|flyer|brochure|poster|letter)/i.test(d.name || ''));
    if (primaryDoc?.name) {
      extractedTitle = primaryDoc.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
    }
  }

  // Extract event type if explicitly present
  let extractedType = existingType;
  if (!extractedType) {
    const typeMatch = fullCorpus.match(/\b(Hackathon|Ideathon|Workshop|Seminar|Webinar|Symposium|Bootcamp|Conference|Training\s+Program|Competition|Technical\s+Talk|Guest\s+Lecture|FDP|Project\s+Expo)\b/i);
    if (typeMatch?.[1]) {
      extractedType = typeMatch[1]
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    }
  }

  // Extract organizer
  let extractedOrg = existingOrg || 'CSE-STIC, Department of CSE';
  const orgMatch = fullCorpus.match(/organized\s+by\s+(?:the\s+)?([^.\n;]{2,80})/i);
  if (orgMatch?.[1] && !existingOrg) {
    const rawOrg = orgMatch[1].trim();
    extractedOrg = /\bcse\b|computer\s+science/i.test(rawOrg)
      ? 'CSE-STIC, Department of CSE'
      : rawOrg;
  }

  // Extract dates ONLY if explicitly grounded in prompt or supporting documents
  let extractedDates = existingDates;
  if (!extractedDates) {
    const numericDate = fullCorpus.match(/\b\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}\b/);
    const namedDate = fullCorpus.match(/\b(?:\d{1,2}\s+)?(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}\b/i);
    extractedDates = (numericDate?.[0] || namedDate?.[0] || '').trim();
  }

  // Extract optional audience / coordinators / professional bodies only when explicitly labeled
  const audienceMatch = fullCorpus.match(/(?:target\s+audience|audience|participants)\s*[:\-]\s*([^\n.;]{2,80})/i);
  const coordMatch = fullCorpus.match(/(?:event\s+coordinators?|coordinators?|faculty\s+coordinator)\s*[:\-]\s*([^\n.;]{2,90})/i);
  const bodiesMatch = fullCorpus.match(/(?:professional\s+bodies?|in\s+association\s+with)\s*[:\-]\s*([^\n.;]{2,80})/i);

  const resolvedAudience = existingAudience || (audienceMatch?.[1]?.trim() || '');
  const resolvedCoord = existingCoord || (coordMatch?.[1]?.trim() || '');
  const resolvedBodies = existingBodies || (bodiesMatch?.[1]?.trim() || '');

  // Build formal academic brief report paragraphs without repeating raw prompt commands
  let briefMode = 'replace';
  const briefReportParagraphs = [];

  if (hasExistingBrief && msg) {
    briefMode = 'append';
    const isPureMetaCommand = /^(?:change|rename|set|update)\s+(?:the\s+)?(?:event\s+)?(?:title|date|dates|coordinator|coordinators|audience)\b/i.test(msg);
    if (!isPureMetaCommand) {
      let cleanedFollowup = msg
        .replace(/^(?:please\s+)?(?:also\s+)?(?:add|include|append|insert|mention|update\s+(?:the\s+)?report\s+with)\s+(?:a\s+|an\s+|the\s+)?(?:detailed\s+)?(?:highlight|section|note|details?|outcomes?|summary|point|paragraph)?\s*(?:about|on|for|regarding|stating|that)?\s*/i, '')
        .trim();
      if (cleanedFollowup) {
        if (/^(?:student|participants|teams|faculty|speakers|the|during|in)\b/i.test(cleanedFollowup)) {
          cleanedFollowup = `A notable highlight of the event featured ${cleanedFollowup.charAt(0).toLowerCase()}${cleanedFollowup.slice(1)}`;
        } else {
          cleanedFollowup = `Additionally, ${cleanedFollowup.charAt(0).toLowerCase()}${cleanedFollowup.slice(1)}`;
        }
        briefReportParagraphs.push(normalizeSentenceCase(cleanedFollowup));
      }
    }
  } else {
    const overviewParts = [];
    const subjectName = extractedTitle || 'The program';
    if (extractedType) {
      overviewParts.push(`${subjectName}, a ${extractedType.toLowerCase()}, was organized by ${extractedOrg}${extractedDates ? ` on ${extractedDates}` : ''}.`);
    } else {
      overviewParts.push(`${subjectName} was organized by ${extractedOrg}${extractedDates ? ` on ${extractedDates}` : ''}.`);
    }

    // Collect non-command factual sentences from user prompt and supporting docs
    const promptSentences = msg
      .split(/(?<=[.!?])\s+|\r?\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 8)
      .filter((s) => !/^(?:please\s+)?(?:generate|create|write|make|prepare|draft|build)\s+(?:an?\s+)?(?:event\s+)?report\b/i.test(s))
      .filter((s) => !/^(?:also\s+)?include\s+event\s+activities\b/i.test(s))
      .filter((s) => !/^it\s+was\s+(?:a|an)\s+[a-z\s]+organized\s+by\b/i.test(s));

    if (promptSentences.length > 0) {
      overviewParts.push(promptSentences.map(normalizeSentenceCase).join(' '));
    }
    briefReportParagraphs.push(overviewParts.join(' '));

    const extraFacts = [];
    const nonAuxDocTexts = parsedDocs
      .filter((d) => d.sectionRole === 'general' && d.extractedText)
      .map((d) => d.extractedText.trim());
    nonAuxDocTexts.forEach((txt) => {
      txt.split(/\r?\n+/).map((l) => l.trim()).filter((l) => l.length > 15).slice(0, 4).forEach((l) => extraFacts.push(normalizeSentenceCase(l)));
    });

    const eventPhotoCount = classifiedImages.filter((im) => im.role === 'event_photo').length;
    const auxParts = [];
    if (eventPhotoCount > 0) {
      auxParts.push(`${eventPhotoCount} event photograph${eventPhotoCount > 1 ? 's have' : ' has'} been documented in the Pictures of Event section.`);
    }
    if (parsedDocs.some((d) => d.sectionRole === 'permission') || classifiedImages.some((im) => im.role === 'permission')) {
      auxParts.push('Official permission documentation has been attached in the Permission Letter section.');
    }
    if (parsedDocs.some((d) => d.sectionRole === 'flyer') || classifiedImages.some((im) => im.role === 'flyer')) {
      auxParts.push('The event flyer has been incorporated into the report.');
    }
    if (parsedDocs.some((d) => d.sectionRole === 'feedback') || classifiedImages.some((im) => im.role === 'feedback')) {
      auxParts.push('Participant feedback records have been appended to the Feedback Form section.');
    }

    if (extraFacts.length > 0 || auxParts.length > 0) {
      briefReportParagraphs.push([...extraFacts, ...auxParts].join(' '));
    }
  }

  // Non-PDF permission/feedback docs pass cleaned text if PDF raster isn't attached
  const permissionLetterParagraphs = parsedDocs
    .filter((d) => d.sectionRole === 'permission' && !d.pdfAttachment && d.extractedText)
    .flatMap((d) => d.extractedText.split(/\r?\n+/).map((s) => s.trim()).filter(Boolean))
    .slice(0, 12);

  const feedbackParagraphs = parsedDocs
    .filter((d) => d.sectionRole === 'feedback' && !d.pdfAttachment && d.extractedText)
    .flatMap((d) => d.extractedText.split(/\r?\n+/).map((s) => s.trim()).filter(Boolean))
    .slice(0, 12);

  const missingFields = [];
  if (!extractedDates) missingFields.push('Date(s)');
  if (!resolvedAudience) missingFields.push('Target Audience');
  if (!resolvedCoord) missingFields.push('Event Coordinator(s)');
  if (!resolvedBodies) missingFields.push('Professional Bodies');

  const summaryBits = [];
  if (extractedTitle) summaryBits.push(`Event Title: "${extractedTitle}"`);
  if (extractedType) summaryBits.push(`Type: ${extractedType}`);
  if (extractedDates) summaryBits.push(`Date: ${extractedDates}`);

  const assistantReply = hasExistingBrief
    ? `I have updated the SRIT Event Report Template${summaryBits.length ? ` (${summaryBits.join(', ')})` : ''} while preserving your earlier report details and attachments.`
    : `I have populated the SRIT Event Report Template${summaryBits.length ? ` with ${summaryBits.join(' • ')}` : ''} and organized your uploaded attachments into their corresponding sections.${missingFields.length ? ` Note: ${missingFields.join(', ')} ${missingFields.length === 1 ? 'was' : 'were'} left blank because no confirmed values were supplied.` : ''}`;

  return {
    title: extractedTitle,
    eventType: extractedType,
    dates: extractedDates,
    organizedBy: extractedOrg,
    targetAudience: resolvedAudience,
    coordinators: resolvedCoord,
    professionalBodies: resolvedBodies,
    briefMode,
    briefReportParagraphs,
    permissionLetterParagraphs,
    feedbackParagraphs,
    customOutcomes: null,
    missingFields,
    assistantReply
  };
}

// POST /api/ai/converse-event-report — Conversational AI Orchestrator using Original SRIT Event Report Template
router.post(
  '/converse-event-report',
  requireAuth,
  upload.fields([
    { name: 'images', maxCount: 20 },
    { name: 'files', maxCount: 10 }
  ]),
  async (req, res) => {
    try {
      const userMessage = String(req.body?.message || '').trim();
      let conversationHistory = [];
      try {
        conversationHistory = JSON.parse(req.body?.conversation_history || '[]');
        if (!Array.isArray(conversationHistory)) conversationHistory = [];
      } catch {
        conversationHistory = [];
      }

      let existingReportData = {};
      try {
        existingReportData = JSON.parse(req.body?.existing_report_data || '{}') || {};
      } catch {
        existingReportData = {};
      }

      const uploadedImgs = Array.isArray(req.files?.images) ? req.files.images : [];
      const uploadedDocs = Array.isArray(req.files?.files) ? req.files.files : [];

      if (!userMessage && uploadedImgs.length === 0 && uploadedDocs.length === 0) {
        cleanupRequestFiles(req);
        return res.status(400).json({
          success: false,
          message: 'Please describe your event or attach photographs/supporting documents.'
        });
      }

      // 1. Parse uploaded supporting documents (PDF, DOCX, DOC, PPTX, TXT)
      const parsedDocs = [];
      const docEmbeddedImages = [];
      for (const f of uploadedDocs) {
        try {
          const parsed = await parseSupportingDocumentFile(f);
          parsedDocs.push(parsed);
          if (Array.isArray(parsed.embeddedImages) && parsed.embeddedImages.length > 0) {
            docEmbeddedImages.push(...parsed.embeddedImages);
          }
        } catch (docErr) {
          console.warn('[SUPPORTING DOC PARSE WARN]', f.originalname, docErr.message);
        }
      }

      // 2. Prepare uploaded photographs + classify each into suitable SRIT template section
      const normalizedImages = [];
      for (const f of uploadedImgs) {
        try {
          const buf = fs.readFileSync(f.path);
          const isPng = buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50;
          const isJpg = buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xd8;
          const rawExt = path.extname(f.originalname || '').replace('.', '').toLowerCase();
          const ext = isPng ? 'png' : isJpg ? 'jpg' : (rawExt === 'jpeg' ? 'jpg' : rawExt || 'png');
          const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
          const dims = getImageDimensions(buf, ext);
          normalizedImages.push({
            name: f.originalname || 'photo.png',
            ext,
            buffer: buf,
            width: dims.width || 1200,
            height: dims.height || 800,
            dataUrl: `data:${mime};base64,${buf.toString('base64')}`
          });
        } catch {}
      }
      docEmbeddedImages.forEach((di) => normalizedImages.push(di));

      const classifiedImages = await analyzeAndClassifyImages(normalizedImages, userMessage);

      // 3. Call AI to populate / update SRIT Event Report Template accurately without hallucination
      const normalizedMapping = normalizeOutcomeMapping(existingReportData.outcomeMapping);
      const docSummariesForAi = parsedDocs.map((d) => ({
        filename: d.name,
        detectedSection: d.sectionRole,
        extractedText: d.extractedText.slice(0, 3000)
      }));
      const imgSummariesForAi = classifiedImages.map((im) => ({
        filename: im.name,
        assignedSection: im.role,
        visibleTextOrScene: im.ocrSummary || im.caption || '(uploaded image)'
      }));

      const priorTurns = conversationHistory
        .slice(-8)
        .map((t) => `${t.role === 'user' ? 'User' : 'Assistant'}: ${String(t.text || '').slice(0, 500)}`)
        .join('\n');

      const currentSnapshot = {
        title: existingReportData.title || '',
        eventType: existingReportData.eventType || '',
        dates: existingReportData.dates || '',
        organizedBy: existingReportData.organizedBy || 'CSE-STIC, Department of CSE',
        targetAudience: existingReportData.targetAudience || '',
        coordinators: existingReportData.coordinators || '',
        professionalBodies: existingReportData.professionalBodies || '',
        hasBriefReport: Boolean(stripHtmlPlainText(existingReportData.briefReportHtml)),
        existingBriefPreview: stripHtmlPlainText(existingReportData.briefReportHtml).slice(0, 900),
        existingPicturesCount: Array.isArray(existingReportData.eventPictures) ? existingReportData.eventPictures.length : 0
      };

      const aiSystemPrompt = `You are "STIC AI", an intelligent ChatGPT-style Event Report Assistant for CSE-STIC at Srinivasa Ramanujan Institute of Technology (SRIT Autonomous).
Your job is to understand the user's event description, conversation history, uploaded images/OCR, and supporting documents, then populate/update the EXACT fields of the official SRIT Event Report Template.

STRICT RULES:
1. NEVER INVENT missing details: NEVER invent dates, participant counts, coordinator names, speaker names, achievements, awards, statistics, or outcomes not supported by the user prompt, conversation history, supporting documents, or image OCR. Leave unknown metadata fields as empty string "".
2. PRESERVE EXISTING DATA on follow-ups: Keep any filled template fields from CURRENT TEMPLATE STATE unless the user explicitly asks to change them. If user asks to add a section or refine the brief report (e.g. "Add a detailed outcomes section"), incorporate it smoothly into briefReportParagraphs without losing earlier details.
3. BRIEF REPORT QUALITY: Write clear, grammatically accurate academic paragraphs covering only facts grounded in the input (introduction/purpose, organization, activities/highlights, participation, feedback/outcomes if supplied). No hype clichés or generic fluff.
4. MISSING FIELDS CHECK: If important header fields (like Date(s), Target Audience, Event Coordinator(s)) were NOT provided anywhere, list them clearly in "missingFields" so your natural "assistantReply" politely mentions what was generated and lets the user share any missing details if they want.
5. Do NOT create custom Outcomes array unless the user explicitly dictates custom CSE-STIC bullet outcomes; otherwise return null for customOutcomes so the 4 official CSE-STIC outcomes remain preserved.

Return STRICT JSON ONLY:
{
  "title": "<event title or existing>",
  "eventType": "<event type e.g. Hackathon / Workshop / Seminar if stated, else existing or ''>",
  "dates": "<exact date(s) if stated, else existing or ''>",
  "organizedBy": "<preserve existing 'CSE-STIC, Department of CSE' or stated organizer>",
  "targetAudience": "<if stated, else existing or ''>",
  "coordinators": "<if stated, else existing or ''>",
  "professionalBodies": "<if stated, else existing or ''>",
  "briefReportParagraphs": ["<paragraph 1>", "<paragraph 2>", ...],
  "permissionLetterParagraphs": ["<ONLY if user/docs supplied permission letter text, else []>"],
  "feedbackParagraphs": ["<ONLY if user/docs supplied feedback text/summary, else []>"],
  "customOutcomes": null,
  "missingFields": ["<e.g. Date(s)>", "<Event Coordinator(s)>"],
  "assistantReply": "<Helpful conversational ChatGPT-style response summarizing what was updated/generated in the SRIT Event Report Template, image placement summary, and inviting follow-up edits or missing details>"
}`;

      const aiUserPrompt = [
        priorTurns ? `CONVERSATION HISTORY:\n${priorTurns}` : '',
        `CURRENT TEMPLATE STATE:\n${JSON.stringify(currentSnapshot, null, 2)}`,
        docSummariesForAi.length > 0 ? `EXTRACTED SUPPORTING DOCUMENTS:\n${JSON.stringify(docSummariesForAi, null, 2)}` : '',
        imgSummariesForAi.length > 0 ? `ANALYZED UPLOADED IMAGES:\n${JSON.stringify(imgSummariesForAi, null, 2)}` : '',
        `LATEST USER MESSAGE:\n${userMessage || '(User attached images/documents to include in the report)'}`
      ]
        .filter(Boolean)
        .join('\n\n');

      let aiOut;
      try {
        aiOut = await callChatGpt({
          systemPrompt: aiSystemPrompt,
          userPrompt: aiUserPrompt,
          jsonMode: true,
          maxTokens: 2600,
          temperature: 0.25
        });
      } catch (aiErr) {
        if (aiErr.code !== 'AI_UNAVAILABLE' && aiErr.status !== 503) {
          console.warn('[STIC AI FALLBACK COMPOSITION]', aiErr.message);
        }
        aiOut = buildDeterministicReportFallback({
          userMessage,
          existingReportData,
          parsedDocs,
          classifiedImages
        });
      }

      // 4. Merge updates conservatively into SRIT Event Report structure
      const toParagraphHtml = (arr) =>
        (Array.isArray(arr) ? arr : [])
          .map((s) => String(s || '').trim())
          .filter(Boolean)
          .map((s) => `<p style="text-align: justify;">${escapeXml(s)}</p>`)
          .join('');

      const existingBriefHtml = String(existingReportData.briefReportHtml || '');
      const existingPermHtml = String(existingReportData.permissionLetterHtml || '');
      const existingFlyerHtml = String(existingReportData.eventFlyerHtml || '');
      const existingFeedbackHtml = String(existingReportData.feedbackFormHtml || '');

      const aiBriefHtml = Array.isArray(aiOut?.briefReportParagraphs) && aiOut.briefReportParagraphs.length > 0
        ? (aiOut.briefMode === 'append' && existingBriefHtml
            ? `${existingBriefHtml}${toParagraphHtml(aiOut.briefReportParagraphs)}`
            : toParagraphHtml(aiOut.briefReportParagraphs))
        : existingBriefHtml;

      const aiPermHtml = Array.isArray(aiOut?.permissionLetterParagraphs) && aiOut.permissionLetterParagraphs.length > 0
        ? `${existingPermHtml}${toParagraphHtml(aiOut.permissionLetterParagraphs)}`
        : existingPermHtml;

      const aiFeedbackHtml = Array.isArray(aiOut?.feedbackParagraphs) && aiOut.feedbackParagraphs.length > 0
        ? `${existingFeedbackHtml}${toParagraphHtml(aiOut.feedbackParagraphs)}`
        : existingFeedbackHtml;

      // Auto-place classified uploaded images without distorting/cropping
      const flyerImgHtmls = [];
      const permImgHtmls = [];
      const feedbackImgHtmls = [];
      const newEventPictures = [];
      const existingPictures = Array.isArray(existingReportData.eventPictures) ? [...existingReportData.eventPictures] : [];
      const placementsSummary = [];

      let flyerCount = 0;
      let permImgCount = 0;
      let feedbackImgCount = 0;

      for (const im of classifiedImages) {
        const inlineHtml = `<div class="doc-inline-img-wrap" data-align="center" style="width: 76%;" contenteditable="false"><img src="${im.dataUrl}" alt="${escapeXml(im.caption || im.name)}" data-nat-w="${im.width}" data-nat-h="${im.height}" style="width: 100%; height: auto; display: block;" /></div>`;
        if (im.role === 'flyer') {
          flyerImgHtmls.push(inlineHtml);
          flyerCount += 1;
        } else if (im.role === 'permission') {
          permImgHtmls.push(inlineHtml);
          permImgCount += 1;
        } else if (im.role === 'feedback') {
          feedbackImgHtmls.push(inlineHtml);
          feedbackImgCount += 1;
        } else {
          // Only attach caption if factually present from user/OCR, never fabricate
          const factualCap = im.caption && !/^uploaded|^photo|^image|^\d+$/i.test(im.caption) ? im.caption : '';
          newEventPictures.push({
            id: `pic-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            imageDataUrl: im.dataUrl,
            width: im.width || 1200,
            height: im.height || 800,
            caption: factualCap,
            name: im.name
          });
        }
      }

      if (newEventPictures.length > 0) placementsSummary.push(`${newEventPictures.length} photo(s) → Pictures of Event`);
      if (flyerCount > 0) placementsSummary.push(`${flyerCount} flyer/poster → Event Flyer`);
      if (permImgCount > 0) placementsSummary.push(`${permImgCount} scan → Permission Letter`);
      if (feedbackImgCount > 0) placementsSummary.push(`${feedbackImgCount} feedback sheet → Feedback Form`);

      // Place supporting PDFs into matching PDF attachment lists
      const permPdfs = Array.isArray(existingReportData.permissionPdfs) ? [...existingReportData.permissionPdfs] : [];
      const flyerPdfs = Array.isArray(existingReportData.flyerPdfs) ? [...existingReportData.flyerPdfs] : [];
      const feedbackPdfs = Array.isArray(existingReportData.feedbackPdfs) ? [...existingReportData.feedbackPdfs] : [];
      const briefPdfs = Array.isArray(existingReportData.briefPdfs) ? [...existingReportData.briefPdfs] : [];

      for (const pd of parsedDocs) {
        if (pd.pdfAttachment) {
          if (pd.sectionRole === 'permission') {
            permPdfs.push(pd.pdfAttachment);
            placementsSummary.push(`${pd.name} → Permission Letter`);
          } else if (pd.sectionRole === 'flyer') {
            flyerPdfs.push(pd.pdfAttachment);
            placementsSummary.push(`${pd.name} → Event Flyer`);
          } else if (pd.sectionRole === 'feedback') {
            feedbackPdfs.push(pd.pdfAttachment);
            placementsSummary.push(`${pd.name} → Feedback Form`);
          } else {
            briefPdfs.push(pd.pdfAttachment);
            placementsSummary.push(`${pd.name} → Supporting Document`);
          }
        } else if (pd.extractedText) {
          placementsSummary.push(`${pd.name} → Analyzed for report text`);
        }
      }

      const nextReportData = {
        ...existingReportData,
        templateMeta: existingReportData.templateMeta || null,
        title: String(aiOut?.title || existingReportData.title || '').trim(),
        eventType: String(aiOut?.eventType || existingReportData.eventType || '').trim(),
        dates: String(aiOut?.dates || existingReportData.dates || '').trim(),
        organizedBy: String(aiOut?.organizedBy || existingReportData.organizedBy || 'CSE-STIC, Department of CSE').trim(),
        targetAudience: String(aiOut?.targetAudience || existingReportData.targetAudience || '').trim(),
        coordinators: String(aiOut?.coordinators || existingReportData.coordinators || '').trim(),
        professionalBodies: String(aiOut?.professionalBodies || existingReportData.professionalBodies || '').trim(),
        briefReportHtml: aiBriefHtml,
        outcomes:
          Array.isArray(aiOut?.customOutcomes) && aiOut.customOutcomes.length > 0
            ? aiOut.customOutcomes.map((o) => String(o || '').trim()).filter(Boolean)
            : (Array.isArray(existingReportData.outcomes) && existingReportData.outcomes.length > 0
                ? existingReportData.outcomes
                : [...DEFAULT_STIC_OUTCOMES]),
        outcomeMapping: normalizedMapping,
        permissionLetterHtml: `${aiPermHtml}${permImgHtmls.join('')}`,
        eventFlyerHtml: `${existingFlyerHtml}${flyerImgHtmls.join('')}`,
        feedbackFormHtml: `${aiFeedbackHtml}${feedbackImgHtmls.join('')}`,
        briefPdfs,
        permissionPdfs: permPdfs,
        flyerPdfs,
        feedbackPdfs,
        eventPictures: [...existingPictures, ...newEventPictures],
        coordinatorSignature: existingReportData.coordinatorSignature || 'Event Coordinator',
        hodSignature: existingReportData.hodSignature || 'Head of the Department'
      };

      // 5. Compile exact PDF and editable Word (.docx) from the Original SRIT Event Report Template
      const [pdfBuffer, docxBuffer] = await Promise.all([
        buildEventReportPdfBuffer(nextReportData),
        Promise.resolve(buildEventReportDocxBuffer(nextReportData))
      ]);

      const pageLayout = paginateEventReport(nextReportData, normalizedMapping);
      const baseName = String(nextReportData.title || 'CSE-STIC Event Report')
        .replace(/[\\/:*?"<>|]/g, '_')
        .replace(/\s+/g, ' ')
        .trim();
      const safeDiskStem =
        baseName
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .replace(/_+/g, '_')
          .replace(/^_|_$/g, '')
          .slice(0, 60) || 'CSE_STIC_Event_Report';

      const stamp = Date.now();
      const pdfDiskName = `${safeDiskStem}_${stamp}.pdf`;
      const docxDiskName = `${safeDiskStem}_${stamp}.docx`;
      const pdfDisplayName = `${baseName || 'CSE-STIC Event Report'}.pdf`;
      const docxDisplayName = `${baseName || 'CSE-STIC Event Report'}.docx`;

      const [pdfUrl, docxUrl] = await Promise.all([
        saveBufferFile(pdfBuffer, pdfDiskName, 'generated', { keepLocal: true }),
        saveBufferFile(docxBuffer, docxDiskName, 'generated', { keepLocal: true })
      ]);

      const transferSignature = crypto
        .createHash('sha256')
        .update(pdfBuffer)
        .digest('hex')
        .slice(0, 16);

      cleanupRequestFiles(req);

      logActivity(req, {
        department: 'Content & Documentation',
        action: 'AI Generated',
        change: `Generated SRIT Event Report "${nextReportData.title || 'Untitled'}" via STIC AI (${pageLayout.totalPages} pages)`
      });

      return res.json({
        success: true,
        data: {
          assistantReply:
            stripHtmlPlainText(
              String(aiOut?.assistantReply || '')
                .replace(/<\/(p|div|li|h\d)>/gi, '\n')
                .replace(/<br\s*\/?>/gi, '\n')
            ) || 'I have prepared your event report using the original SRIT Event Report Template.',
          missingFields: Array.isArray(aiOut?.missingFields) ? aiOut.missingFields.filter(Boolean) : [],
          placementsSummary,
          reportData: nextReportData,
          pageCount: pageLayout.totalPages,
          transferSignature,
          compiledPdf: {
            title: nextReportData.title || 'CSE-STIC Event Report',
            file_name: pdfDisplayName,
            disk_file_name: pdfDiskName,
            file_size: pdfBuffer.length,
            file_type: 'pdf',
            download_url: pdfUrl,
            api_download_url: `/api/ai/generated/${encodeURIComponent(pdfDiskName)}?name=${encodeURIComponent(pdfDisplayName)}`
          },
          compiledDocx: {
            title: nextReportData.title || 'CSE-STIC Event Report',
            file_name: docxDisplayName,
            disk_file_name: docxDiskName,
            file_size: docxBuffer.length,
            file_type: 'docx',
            download_url: docxUrl,
            api_download_url: `/api/ai/generated/${encodeURIComponent(docxDiskName)}?name=${encodeURIComponent(docxDisplayName)}`
          }
        }
      });
    } catch (err) {
      cleanupRequestFiles(req);
      console.error('[CONVERSE EVENT REPORT ERROR]', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'STIC AI failed to generate the event report.'
      });
    }
  }
);

// POST /api/ai/transfer-to-program — Transfer EXACT completed document (no regeneration) into Program Documents
router.post('/transfer-to-program', requireAuth, async (req, res) => {
  try {
    const {
      program_id = null,
      title = '',
      compiledPdf = null,
      compiledDocx = null,
      reportData = null,
      outcomeMapping = null,
      transferSignature = ''
    } = req.body || {};

    if (!compiledPdf || (!compiledPdf.disk_file_name && !compiledPdf.download_url)) {
      return res.status(400).json({
        success: false,
        message: 'Generate an event report first before transferring to Program Documents.'
      });
    }

    const progId = program_id && String(program_id) !== '__general__' ? Number(program_id) : null;
    const cleanTitle = String(title || compiledPdf.title || reportData?.title || 'CSE-STIC Event Report').trim();
    const sigTag = transferSignature ? `[ref:${String(transferSignature).slice(0, 24)}]` : '';

    // Prevent accidental duplicate transfers of the exact same completed document to the same Program
    if (sigTag) {
      const dupQuery = progId
        ? db.prepare('SELECT id, title, file_name FROM documents WHERE program_id = ? AND description LIKE ? LIMIT 1')
        : db.prepare('SELECT id, title, file_name FROM documents WHERE program_id IS NULL AND description LIKE ? LIMIT 1');
      const dup = progId ? await dupQuery.get(progId, `%${sigTag}%`) : await dupQuery.get(`%${sigTag}%`);
      if (dup) {
        return res.status(409).json({
          success: false,
          code: 'DUPLICATE_TRANSFER',
          message: `"${dup.file_name || dup.title}" has already been transferred to this Program.`,
          existingDoc: dup
        });
      }
    }

    // Locate EXACT compiled PDF bytes on disk (or fallback cloud fetch) — NEVER regenerate
    const uploadsDir = path.join(__dirname, '..', '..', 'uploads');
    let exactPdfBuffer = null;
    if (compiledPdf.disk_file_name) {
      const localPath = path.join(uploadsDir, 'generated', path.basename(compiledPdf.disk_file_name));
      if (fs.existsSync(localPath)) {
        exactPdfBuffer = fs.readFileSync(localPath);
      }
    }
    if (!exactPdfBuffer && typeof compiledPdf.download_url === 'string') {
      if (compiledPdf.download_url.startsWith('/uploads/')) {
        const p = path.join(uploadsDir, compiledPdf.download_url.replace('/uploads/', ''));
        if (fs.existsSync(p)) exactPdfBuffer = fs.readFileSync(p);
      } else if (/^https?:\/\//i.test(compiledPdf.download_url)) {
        const fetched = await fetch(compiledPdf.download_url);
        if (fetched.ok) exactPdfBuffer = Buffer.from(await fetched.arrayBuffer());
      }
    }

    if (!exactPdfBuffer || exactPdfBuffer.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Compiled report file could not be located on server storage. Please click Generate Report again.'
      });
    }

    const displayName = compiledPdf.file_name || `${cleanTitle.replace(/[\\/:*?"<>|]/g, '_')}.pdf`;
    const safeDiskBase = String(path.basename(displayName, '.pdf'))
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 72) || 'STIC_Event_Report';
    const permPdfName = `${safeDiskBase}-${Date.now()}.pdf`;
    const persistedPdfUrl = await saveBufferFile(exactPdfBuffer, permPdfName, 'documents', { keepLocal: true });

    // Preserve optional editable DOCX snapshot in drafts table linked cleanly so document stays editable too
    if (reportData) {
      try {
        const serializedOutcome = JSON.stringify(normalizeOutcomeMapping(outcomeMapping || reportData.outcomeMapping));
        await db.prepare(`
          INSERT INTO document_drafts (
            program_id, title, category, output_format, matter,
            outcome_mapping, report_data, generated_result, created_by, updated_by
          ) VALUES (?, ?, 'Event Report Template', 'pdf', ?, ?, ?, ?, ?, ?)
        `).run(
          progId,
          cleanTitle,
          `Transferred to Program Documents ${sigTag}`.trim(),
          serializedOutcome,
          JSON.stringify(reportData),
          JSON.stringify({ compiledPdf, compiledDocx }),
          req.user.username || 'admin',
          req.user.username || 'admin'
        );
      } catch {}
    }

    const descText = `Completed SRIT Event Report transferred from STIC AI ${sigTag}`.trim();
    const serializedOutcome = outcomeMapping ? JSON.stringify(normalizeOutcomeMapping(outcomeMapping)) : null;

    const insertRes = await db.prepare(`
      INSERT INTO documents (
        program_id, title, description, file_url, file_name,
        file_size, file_type, category, outcome_mapping, uploaded_by, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, 'pdf', 'Report', ?, ?, 0)
    `).run(
      progId,
      cleanTitle,
      descText,
      persistedPdfUrl,
      displayName,
      exactPdfBuffer.length,
      serializedOutcome,
      req.user.username || 'admin'
    );

    const createdDoc = await db.prepare(`
      SELECT d.*, p.name as program_name, p.program_code
      FROM documents d
      LEFT JOIN programs p ON d.program_id = p.id
      WHERE d.id = ?
    `).get(insertRes.lastInsertRowid);

    logActivity(req, {
      department: 'Content & Documentation',
      action: 'Transferred',
      change: `Transferred completed Event Report "${cleanTitle}" (${displayName}) to Program Documents`,
      new_value: createdDoc
    });

    return res.status(201).json({
      success: true,
      message: `Exact completed report "${displayName}" transferred to Program Documents!`,
      data: createdDoc
    });
  } catch (err) {
    console.error('[TRANSFER TO PROGRAM ERROR]', err);
    return res.status(500).json({
      success: false,
      message: err.message || 'Failed to transfer report to Program Documents.'
    });
  }
});

module.exports = router;
