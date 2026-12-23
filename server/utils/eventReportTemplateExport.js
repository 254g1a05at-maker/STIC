const fs = require('fs');
const path = require('path');
const PizZip = require('pizzip');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const {
  OUTCOME_ROWS,
  OUTCOME_COLUMNS,
  normalizeOutcomeMapping,
  buildDocxOutcomeMappingTableXml,
  drawPdfOutcomeMappingTable
} = require('./outcomeMapping');

const CLIENT_PUBLIC_DIR = path.join(__dirname, '..', '..', 'client', 'public');
const UPLOADS_BASE_DIR = path.join(__dirname, '..', '..', 'uploads');

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&ndash;|&#8211;/gi, '-')
    .replace(/&mdash;|&#8212;/gi, ' - ')
    .replace(/&ldquo;|&rdquo;|&#8220;|&#8221;/gi, '"')
    .replace(/&lsquo;|&rsquo;|&#8216;|&#8217;/gi, "'");
}

function toWinAnsiSafe(str) {
  return String(str || '')
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function getImageDimensions(buffer, ext = '') {
  try {
    if (!buffer || buffer.length < 24) return { width: 1000, height: 625 };
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
      return {
        width: buffer.readUInt32BE(16) || 1000,
        height: buffer.readUInt32BE(20) || 625
      };
    }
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
    }
  } catch {}
  return { width: 1000, height: 625 };
}

function resolveImageSourceBuffer(src) {
  if (!src || typeof src !== 'string') return null;
  const trimmed = src.trim();
  if (trimmed.startsWith('data:image/')) {
    const m = trimmed.match(/^data:image\/([a-zA-Z0-9+]+);base64,([\s\S]+)$/);
    if (!m) return null;
    let ext = m[1].toLowerCase().replace('jpeg', 'jpg');
    if (ext === 'svg+xml') return null;
    const buffer = Buffer.from(m[2], 'base64');
    return { buffer, ext };
  }
  if (trimmed.startsWith('/uploads/')) {
    const rel = trimmed.replace(/^\/uploads\//, '');
    const abs = path.join(UPLOADS_BASE_DIR, rel);
    if (fs.existsSync(abs)) {
      const ext = (path.extname(abs).replace('.', '').toLowerCase() || 'png').replace('jpeg', 'jpg');
      return { buffer: fs.readFileSync(abs), ext };
    }
  }
  return null;
}

/**
 * Parse inline styles + semantic formatting tags from editable HTML blocks into
 * structured blocks: paragraph | list-item | image.
 */
function parseRichHtmlToBlocks(html) {
  const rawHtml = String(html || '').trim();
  if (!rawHtml) return [];

  // Normalize self-closing br and clean HTML
  const normalized = rawHtml
    .replace(/\r\n/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n</$1>');

  const blocks = [];
  const tokenRe = /(<\/?(?:p|div|h[1-6]|li|ul|ol|strong|b|em|i|u|span|font|img|figure|figcaption)\b[^>]*>|[^<]+)/gi;

  const styleStack = [{ bold: false, italic: false, underline: false, sizePt: 11.5, align: 'left' }];
  let currentBlock = null;

  const curStyle = () => styleStack[styleStack.length - 1];

  const extractAlign = (attrs, fallback) => {
    const alignMatch = attrs.match(/text-align\s*:\s*(left|center|right|justify)/i);
    if (alignMatch) return alignMatch[1].toLowerCase();
    const dataAlignMatch = attrs.match(/data-align\s*=\s*["'](left|center|right)["']/i);
    if (dataAlignMatch) return dataAlignMatch[1].toLowerCase();
    return fallback;
  };

  const extractSizePt = (attrs, fallback) => {
    const fontSizeMatch = attrs.match(/font-size\s*:\s*(\d+(?:\.\d+)?)\s*(px|pt)?/i);
    if (fontSizeMatch) {
      const num = parseFloat(fontSizeMatch[1]);
      const unit = (fontSizeMatch[2] || 'px').toLowerCase();
      return Math.min(24, Math.max(8, unit === 'pt' ? num : Math.round(num * 0.75 * 10) / 10));
    }
    const sizeAttr = attrs.match(/\bsize\s*=\s*["']?([1-7])["']?/i);
    if (sizeAttr) {
      const map = { 1: 8, 2: 10, 3: 11.5, 4: 13.5, 5: 16, 6: 20, 7: 24 };
      return map[Number(sizeAttr[1])] || fallback;
    }
    return fallback;
  };

  const flushBlock = () => {
    if (!currentBlock) return;
    const cleanedRuns = [];
    for (const r of currentBlock.runs) {
      const text = decodeHtmlEntities(r.text).replace(/\n+/g, ' ');
      if (!text) continue;
      const last = cleanedRuns[cleanedRuns.length - 1];
      if (
        last &&
        last.bold === r.bold &&
        last.italic === r.italic &&
        last.underline === r.underline &&
        last.sizePt === r.sizePt
      ) {
        last.text += text;
      } else {
        cleanedRuns.push({ ...r, text });
      }
    }
    if (cleanedRuns.length > 0) {
      blocks.push({
        type: currentBlock.type,
        align: currentBlock.align,
        runs: cleanedRuns
      });
    }
    currentBlock = null;
  };

  const startBlock = (type, align) => {
    flushBlock();
    currentBlock = { type, align: align || 'left', runs: [] };
  };

  let match;
  while ((match = tokenRe.exec(normalized)) !== null) {
    const token = match[0];
    if (token.startsWith('<')) {
      const isClose = /^<\//.test(token);
      const tagMatch = token.match(/^<\/?\s*([a-z0-9]+)/i);
      const tag = tagMatch ? tagMatch[1].toLowerCase() : '';
      const attrs = token;

      if (tag === 'img') {
        flushBlock();
        const srcMatch = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
        const widthPctMatch =
          attrs.match(/\bdata-width\s*=\s*["']?(\d+(?:\.\d+)?)["']?/i) ||
          attrs.match(/width\s*:\s*(\d+(?:\.\d+)?)%/i);
        const align = extractAlign(attrs, curStyle().align);
        const src = srcMatch ? srcMatch[1] : '';
        const resolved = resolveImageSourceBuffer(src);
        if (resolved) {
          blocks.push({
            type: 'image',
            align: align === 'justify' ? 'center' : align,
            widthPct: widthPctMatch ? Math.min(100, Math.max(20, parseFloat(widthPctMatch[1]))) : 72,
            buffer: resolved.buffer,
            ext: resolved.ext
          });
        }
        continue;
      }

      if (tag === 'ul' || tag === 'ol' || tag === 'figure' || tag === 'figcaption') {
        continue;
      }

      if (isClose) {
        if (tag === 'p' || tag === 'div' || tag === 'li' || /^h[1-6]$/.test(tag)) {
          flushBlock();
        }
        if (styleStack.length > 1) styleStack.pop();
        continue;
      }

      // Opening tag
      const prev = curStyle();
      const next = {
        bold: prev.bold || tag === 'b' || tag === 'strong' || /^h[1-6]$/.test(tag) || /font-weight\s*:\s*(bold|[6-9]00)/i.test(attrs),
        italic: prev.italic || tag === 'i' || tag === 'em' || /font-style\s*:\s*italic/i.test(attrs),
        underline: prev.underline || tag === 'u' || /text-decoration[^;]*underline/i.test(attrs),
        sizePt: tag === 'h1' ? 16 : tag === 'h2' ? 14 : tag === 'h3' ? 12.5 : extractSizePt(attrs, prev.sizePt),
        align: extractAlign(attrs, prev.align)
      };

      // Propagate parent wrapper's align / width onto child image tags seamlessly
      if (tag === 'div' && /doc-inline-img-wrap/i.test(attrs)) {
        const wMatch = attrs.match(/width\s*:\s*(\d+(?:\.\d+)?)%/i);
        const aMatch = attrs.match(/data-align\s*=\s*["'](left|center|right)["']/i);
        styleStack.push({
          ...next,
          align: aMatch ? aMatch[1].toLowerCase() : next.align,
          wrapperWidthPct: wMatch ? parseFloat(wMatch[1]) : undefined
        });
        continue;
      }

      styleStack.push(next);

      if (tag === 'li') {
        startBlock('list-item', next.align);
      } else if (tag === 'p' || tag === 'div' || /^h[1-6]$/.test(tag)) {
        startBlock('paragraph', next.align);
      }
    } else {
      const parts = token.split('\n');
      parts.forEach((part, pIdx) => {
        if (pIdx > 0) {
          flushBlock();
        }
        const decoded = decodeHtmlEntities(part);
        if (!decoded) return;
        if (!currentBlock) {
          currentBlock = { type: 'paragraph', align: curStyle().align, runs: [] };
        }
        currentBlock.runs.push({
          text: decoded,
          bold: curStyle().bold,
          italic: curStyle().italic,
          underline: curStyle().underline,
          sizePt: curStyle().sizePt
        });
      });
    }
  }

  flushBlock();

  // Preserve explicitly chosen parent wrapper alignment/width when inside doc-inline-img-wrap
  const wrapperRe = /<div\b([^>]*doc-inline-img-wrap[^>]*)>[\s\S]*?<img\b([^>]*)>/gi;
  let wm;
  let imgIndex = 0;
  const imgBlocks = blocks.filter((b) => b.type === 'image');
  while ((wm = wrapperRe.exec(rawHtml)) !== null && imgIndex < imgBlocks.length) {
    const divAttrs = wm[1] || '';
    const alignM = divAttrs.match(/data-align\s*=\s*["'](left|center|right)["']/i);
    const widthM = divAttrs.match(/width\s*:\s*(\d+(?:\.\d+)?)%/i);
    if (alignM) imgBlocks[imgIndex].align = alignM[1].toLowerCase();
    if (widthM) imgBlocks[imgIndex].widthPct = Math.min(100, Math.max(20, parseFloat(widthM[1])));
    imgIndex++;
  }

  return blocks;
}

function getSritCrestBuffer() {
  const exactPath = path.join(CLIENT_PUBLIC_DIR, 'srit_logo_exact_light.png');
  if (fs.existsSync(exactPath)) return fs.readFileSync(exactPath);
  const altPath = path.join(CLIENT_PUBLIC_DIR, 'srit_circle_wing_ref.png');
  if (fs.existsSync(altPath)) return fs.readFileSync(altPath);
  return null;
}

const OUTCOME_HIGHLIGHT_PHRASES = [
  'global impact',
  'research output and innovation',
  'industry-academia collaboration',
  'industry\u2013academia collaboration',
  'NAAC / NBA / NIRF / AQAR metrics'
];

function splitOutcomeBoldRuns(text) {
  const str = String(text || '');
  for (const phrase of OUTCOME_HIGHLIGHT_PHRASES) {
    const idx = str.toLowerCase().indexOf(phrase.toLowerCase());
    if (idx !== -1) {
      const runs = [];
      if (idx > 0) runs.push({ text: str.slice(0, idx), bold: false, italic: false, underline: false, sizePt: 11.5 });
      runs.push({ text: str.slice(idx, idx + phrase.length), bold: true, italic: false, underline: false, sizePt: 11.5 });
      if (idx + phrase.length < str.length) {
        runs.push({ text: str.slice(idx + phrase.length), bold: false, italic: false, underline: false, sizePt: 11.5 });
      }
      return runs;
    }
  }
  return [{ text: str, bold: false, italic: false, underline: false, sizePt: 11.5 }];
}

/**
 * Draw the borderless SRIT Institutional Masthead on every PDF page
 * matching the new 6-page master PDF template.
 */
function drawPdfMasterHeader(page, { fonts, sansFonts, crestImage, pageWidth, pageHeight }) {
  const left = 40;
  const right = pageWidth - 40;
  const topY = pageHeight - 26;
  const orange = rgb(0.95, 0.42, 0.08); // #f26b14
  const terracotta = rgb(0.62, 0.21, 0.07); // #9e3612
  const black = rgb(0.06, 0.09, 0.14);
  const ruleColor = rgb(0.45, 0.5, 0.58);
  const titleFont = sansFonts?.bold || fonts.bold;

  // Draw crest centered-left inside header block
  const crestMaxW = 68;
  const crestMaxH = 66;
  let blockLeftX = left + 42;

  if (crestImage) {
    const dims = crestImage.scale(1);
    const scale = Math.min(crestMaxW / dims.width, crestMaxH / dims.height);
    const dw = dims.width * scale;
    const dh = dims.height * scale;
    page.drawImage(crestImage, {
      x: left + 34,
      y: topY - 4 - dh,
      width: dw,
      height: dh
    });
    blockLeftX = left + 34 + dw + 18;
  }

  const textAreaW = right - 26 - blockLeftX;
  const centerX = blockLeftX + textAreaW / 2;

  const line1 = 'Srinivasa Ramanujan';
  const sz1 = 21.5;
  const w1 = titleFont.widthOfTextAtSize(line1, sz1);
  page.drawText(line1, {
    x: centerX - w1 / 2,
    y: topY - 21,
    size: sz1,
    font: titleFont,
    color: orange
  });

  const line2 = 'Institute of Technology';
  const sz2 = 19.5;
  const w2 = titleFont.widthOfTextAtSize(line2, sz2);
  page.drawText(line2, {
    x: centerX - w2 / 2,
    y: topY - 44,
    size: sz2,
    font: titleFont,
    color: black
  });

  const autoSegs = [
    { text: 'AUTONOMOUS', color: black },
    { text: '  |  ', color: orange },
    { text: 'NBA', color: black },
    { text: '  |  ', color: orange },
    { text: 'NAAC "A" GRADE', color: black }
  ];
  const autoSz = 8.4;
  const autoTotalW = autoSegs.reduce((s, seg) => s + titleFont.widthOfTextAtSize(seg.text, autoSz), 0);
  let ax = centerX - autoTotalW / 2;
  for (const seg of autoSegs) {
    page.drawText(seg.text, {
      x: ax,
      y: topY - 61,
      size: autoSz,
      font: titleFont,
      color: seg.color
    });
    ax += titleFont.widthOfTextAtSize(seg.text, autoSz);
  }

  // Sub-header line: CSE-STIC | Sustainable Technology & Innovation Club
  const subParts = [
    { text: 'CSE-STIC', color: terracotta, font: fonts.bold },
    { text: '   |   ', color: ruleColor, font: fonts.regular },
    { text: 'Sustainable Technology & Innovation Club', color: black, font: fonts.bold }
  ];
  const subSize = 11.2;
  const subW = subParts.reduce((s, p) => s + p.font.widthOfTextAtSize(p.text, subSize), 0);
  let sx = pageWidth / 2 - subW / 2;
  const subY = topY - 82;
  for (const p of subParts) {
    page.drawText(p.text, { x: sx, y: subY, size: subSize, font: p.font, color: p.color });
    sx += p.font.widthOfTextAtSize(p.text, subSize);
  }

  // Clean horizontal separator across printable width
  const sepY = subY - 8;
  page.drawLine({
    start: { x: left, y: sepY },
    end: { x: right, y: sepY },
    thickness: 0.75,
    color: ruleColor
  });

  return sepY - 24;
}

/**
 * Render formatted blocks (rich text runs, alignment, bullets, images) onto PDF
 * with automatic A4 page overflow handling.
 */
async function renderBlocksToPdf(pdfDoc, startPage, startY, blocks, ctx) {
  const { fonts, sansFonts, crestImage, pageWidth, pageHeight, marginLeft, marginRight, bottomReserve = 52 } = ctx;
  const usableW = pageWidth - marginLeft - marginRight;
  let page = startPage;
  let y = startY;

  const newContinuationPage = () => {
    page = pdfDoc.addPage([pageWidth, pageHeight]);
    y = drawPdfMasterHeader(page, { fonts, sansFonts, crestImage, pageWidth, pageHeight });
  };

  for (const block of blocks) {
    if (block.type === 'image') {
      try {
        const embedded =
          block.ext === 'png'
            ? await pdfDoc.embedPng(block.buffer)
            : (block.ext === 'jpg' || block.ext === 'jpeg')
            ? await pdfDoc.embedJpg(block.buffer)
            : null;
        if (embedded) {
          const dims = embedded.scale(1);
          const targetW = usableW * ((block.widthPct || 70) / 100);
          const maxH = pageHeight - 220;
          const scale = Math.min(targetW / dims.width, maxH / dims.height);
          const drawW = dims.width * scale;
          const drawH = dims.height * scale;

          if (y - drawH < bottomReserve) {
            newContinuationPage();
          }

          let drawX = marginLeft + (usableW - drawW) / 2;
          if (block.align === 'left') drawX = marginLeft;
          else if (block.align === 'right') drawX = pageWidth - marginRight - drawW;

          page.drawImage(embedded, {
            x: drawX,
            y: y - drawH,
            width: drawW,
            height: drawH
          });
          y -= drawH + 14;
        }
      } catch (e) {
        console.warn('[PDF IMAGE EMBED SKIP]', e.message);
      }
      continue;
    }

    const indent = block.type === 'list-item' ? 18 : 0;
    const lineMaxW = usableW - indent;
    const baseSize = block.runs[0]?.sizePt || 11.5;
    const lineH = baseSize * 1.48;

    // Word-level tokenization preserving exact inter-word spacing and run styling
    const wordTokens = [];
    for (const run of block.runs) {
      const safe = toWinAnsiSafe(run.text);
      const pieces = safe.split(/(\s+)/);
      for (const piece of pieces) {
        if (!piece) continue;
        wordTokens.push({
          text: piece,
          isSpace: /^\s+$/.test(piece),
          bold: run.bold,
          italic: run.italic,
          underline: run.underline,
          sizePt: run.sizePt || 11.5
        });
      }
    }

    const pickFont = (tok) => {
      if (tok.bold && tok.italic) return fonts.boldItalic;
      if (tok.bold) return fonts.bold;
      if (tok.italic) return fonts.italic;
      return fonts.regular;
    };

    const lines = [];
    let currentLine = [];
    let currentW = 0;

    for (const tok of wordTokens) {
      const f = pickFont(tok);
      const tokW = f.widthOfTextAtSize(tok.text, tok.sizePt);
      if (tok.isSpace && currentLine.length === 0) continue;
      if (currentW + tokW > lineMaxW && currentLine.length > 0 && !tok.isSpace) {
        while (currentLine.length > 0 && currentLine[currentLine.length - 1].isSpace) {
          currentLine.pop();
        }
        lines.push(currentLine);
        currentLine = [tok];
        currentW = tokW;
      } else {
        currentLine.push(tok);
        currentW += tokW;
      }
    }
    if (currentLine.length > 0) {
      while (currentLine.length > 0 && currentLine[currentLine.length - 1].isSpace) {
        currentLine.pop();
      }
      if (currentLine.length > 0) lines.push(currentLine);
    }

    if (lines.length === 0) {
      y -= lineH * 0.65;
      continue;
    }

    for (let li = 0; li < lines.length; li++) {
      if (y - lineH < bottomReserve) {
        newContinuationPage();
      }
      const lineToks = lines[li];
      const lineW = lineToks.reduce((sum, t) => sum + pickFont(t).widthOfTextAtSize(t.text, t.sizePt), 0);

      let cursorX = marginLeft + indent;
      if (block.align === 'center') {
        cursorX = marginLeft + indent + (lineMaxW - lineW) / 2;
      } else if (block.align === 'right') {
        cursorX = pageWidth - marginRight - lineW;
      }

      if (li === 0 && block.type === 'list-item') {
        page.drawCircle({
          x: marginLeft + 6,
          y: y + 3.5,
          size: 2.1,
          color: rgb(0.08, 0.1, 0.15)
        });
      }

      for (const tok of lineToks) {
        const f = pickFont(tok);
        const tw = f.widthOfTextAtSize(tok.text, tok.sizePt);
        page.drawText(tok.text, {
          x: cursorX,
          y,
          size: tok.sizePt,
          font: f,
          color: rgb(0.08, 0.1, 0.15)
        });
        if (tok.underline && !tok.isSpace) {
          page.drawLine({
            start: { x: cursorX, y: y - 1.5 },
            end: { x: cursorX + tw, y: y - 1.5 },
            thickness: 0.7,
            color: rgb(0.08, 0.1, 0.15)
          });
        }
        cursorX += tw;
      }
      y -= lineH;
    }
    y -= 4;
  }

  return { page, y };
}

/**
 * Generate faithful 6-Page+ A4 PDF matching the attached 6-Page Master PDF
 */
async function buildEventReportPdfBuffer(reportData) {
  const pdfDoc = await PDFDocument.create();
  const fonts = {
    regular: await pdfDoc.embedFont(StandardFonts.TimesRoman),
    bold: await pdfDoc.embedFont(StandardFonts.TimesRomanBold),
    italic: await pdfDoc.embedFont(StandardFonts.TimesRomanItalic),
    boldItalic: await pdfDoc.embedFont(StandardFonts.TimesRomanBoldItalic)
  };
  const sansFonts = {
    bold: await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  };

  const crestBuf = getSritCrestBuffer();
  const crestImage = crestBuf ? await pdfDoc.embedPng(crestBuf).catch(() => null) : null;

  const pageWidth = 595.28; // A4 portrait
  const pageHeight = 841.89;
  const marginLeft = 42;
  const marginRight = 42;

  const drawCenteredHeading = (pg, title, yPos) => {
    const clean = toWinAnsiSafe(title);
    const sz = 16;
    const w = fonts.bold.widthOfTextAtSize(clean, sz);
    pg.drawText(clean, {
      x: (pageWidth - w) / 2,
      y: yPos,
      size: sz,
      font: fonts.bold,
      color: rgb(0.08, 0.1, 0.15)
    });
    return yPos - 28;
  };

  // ==================== PAGE 1: EVENT REPORT ====================
  let p1 = pdfDoc.addPage([pageWidth, pageHeight]);
  let y1 = drawPdfMasterHeader(p1, { fonts, sansFonts, crestImage, pageWidth, pageHeight });
  y1 = drawCenteredHeading(p1, 'Event Report', y1);

  const formRows = [
    { label: 'Event Title', value: reportData.title || '', indent: 20 },
    { label: '1.  Event Type', value: reportData.eventType || '' },
    { label: '2.  Date(s)', value: reportData.dates || '' },
    { label: '3.  Organized by', value: reportData.organizedBy || 'CSE-STIC, Department of CSE' },
    { label: '4.  Target Audience', value: reportData.targetAudience || '' },
    { label: '5.  Event Coordinator(s)', value: reportData.coordinators || '' },
    { label: '6.  Professional Bodies', value: reportData.professionalBodies || '' }
  ];

  const colonX = marginLeft + 158;
  const valueStartX = colonX + 14;
  const valueEndX = pageWidth - marginRight;

  for (const row of formRows) {
    const labelX = marginLeft + (row.indent || 0);
    p1.drawText(toWinAnsiSafe(row.label), {
      x: labelX,
      y: y1,
      size: 11.5,
      font: row.indent ? fonts.bold : fonts.regular,
      color: rgb(0.08, 0.1, 0.15)
    });
    p1.drawText(':', {
      x: colonX,
      y: y1,
      size: 11.5,
      font: fonts.bold,
      color: rgb(0.08, 0.1, 0.15)
    });
    const cleanVal = toWinAnsiSafe(row.value);
    if (cleanVal) {
      p1.drawText(cleanVal.slice(0, 74), {
        x: valueStartX,
        y: y1,
        size: 11.5,
        font: fonts.regular,
        color: rgb(0.08, 0.1, 0.15)
      });
    }
    p1.drawLine({
      start: { x: valueStartX - 2, y: y1 - 4 },
      end: { x: valueEndX, y: y1 - 4 },
      thickness: 0.65,
      color: rgb(0.45, 0.5, 0.58)
    });
    y1 -= 27;
  }

  y1 -= 10;
  const briefLbl = 'Brief Report on the Event';
  p1.drawText(briefLbl, {
    x: marginLeft,
    y: y1,
    size: 12.5,
    font: fonts.bold,
    color: rgb(0.08, 0.1, 0.15)
  });
  const briefLblW = fonts.bold.widthOfTextAtSize(briefLbl, 12.5);
  p1.drawLine({
    start: { x: marginLeft + briefLblW + 10, y: y1 - 3 },
    end: { x: valueEndX, y: y1 - 3 },
    thickness: 0.65,
    color: rgb(0.45, 0.5, 0.58)
  });
  y1 -= 20;

  const briefBlocks = parseRichHtmlToBlocks(reportData.briefReportHtml || '');
  await renderBlocksToPdf(pdfDoc, p1, y1, briefBlocks, {
    fonts,
    sansFonts,
    crestImage,
    pageWidth,
    pageHeight,
    marginLeft,
    marginRight,
    bottomReserve: 46
  });

  // ==================== PAGE 2: CSE-STIC OUTCOMES ====================
  let p2 = pdfDoc.addPage([pageWidth, pageHeight]);
  let y2 = drawPdfMasterHeader(p2, { fonts, sansFonts, crestImage, pageWidth, pageHeight });
  y2 = drawCenteredHeading(p2, 'CSE-STIC Outcomes', y2);

  const outcomes = Array.isArray(reportData.outcomes) ? reportData.outcomes.slice(0, 4) : [];
  for (const outcomeText of outcomes) {
    const clean = toWinAnsiSafe(outcomeText).trim();
    if (!clean) continue;
    const res = await renderBlocksToPdf(
      pdfDoc,
      p2,
      y2,
      [{ type: 'list-item', align: 'left', runs: splitOutcomeBoldRuns(clean) }],
      { fonts, sansFonts, crestImage, pageWidth, pageHeight, marginLeft: marginLeft + 4, marginRight, bottomReserve: 220 }
    );
    p2 = res.page;
    y2 = res.y - 6;
  }

  y2 = Math.min(y2 - 14, pageHeight - 360);
  const cleanMapping = normalizeOutcomeMapping(reportData.outcomeMapping);
  drawPdfOutcomeMappingTable(pdfDoc, p2, y2, {
    mapping: cleanMapping,
    fontBold: fonts.bold,
    margin: marginLeft,
    pageWidth,
    pageHeight
  });

  // ==================== PAGE 3: PERMISSION LETTER ====================
  let p3 = pdfDoc.addPage([pageWidth, pageHeight]);
  let y3 = drawPdfMasterHeader(p3, { fonts, sansFonts, crestImage, pageWidth, pageHeight });
  y3 = drawCenteredHeading(p3, 'Permission Letter', y3);

  const permBlocks = parseRichHtmlToBlocks(reportData.permissionLetterHtml || '');
  await renderBlocksToPdf(pdfDoc, p3, y3, permBlocks, {
    fonts,
    sansFonts,
    crestImage,
    pageWidth,
    pageHeight,
    marginLeft,
    marginRight,
    bottomReserve: 46
  });

  // ==================== PAGE 4: EVENT FLYER ====================
  let p4 = pdfDoc.addPage([pageWidth, pageHeight]);
  let y4 = drawPdfMasterHeader(p4, { fonts, sansFonts, crestImage, pageWidth, pageHeight });
  y4 = drawCenteredHeading(p4, 'Event Flyer', y4);

  const flyerBlocks = parseRichHtmlToBlocks(reportData.eventFlyerHtml || '');
  await renderBlocksToPdf(pdfDoc, p4, y4, flyerBlocks, {
    fonts,
    sansFonts,
    crestImage,
    pageWidth,
    pageHeight,
    marginLeft,
    marginRight,
    bottomReserve: 46
  });

  // ==================== PAGE 5: PICTURES OF EVENT (Fig 1.1 & Fig 1.2 Boxes) ====================
  const rawPics = Array.isArray(reportData.eventPictures) && reportData.eventPictures.length > 0
    ? reportData.eventPictures
    : [{ label: 'Fig 1.1', imageDataUrl: '' }, { label: 'Fig 1.2', imageDataUrl: '' }];

  const usableBoxW = pageWidth - marginLeft - marginRight;
  const boxH = 248;
  for (let i = 0; i < rawPics.length; i += 2) {
    const picPage = pdfDoc.addPage([pageWidth, pageHeight]);
    let py = drawPdfMasterHeader(picPage, { fonts, sansFonts, crestImage, pageWidth, pageHeight });
    py = drawCenteredHeading(picPage, 'Pictures of Event', py);

    const pair = rawPics.slice(i, i + 2);
    for (let j = 0; j < pair.length; j++) {
      const pic = pair[j];
      const boxBottomY = py - boxH;
      picPage.drawRectangle({
        x: marginLeft,
        y: boxBottomY,
        width: usableBoxW,
        height: boxH,
        color: rgb(1, 1, 1),
        borderColor: rgb(0.58, 0.64, 0.72),
        borderWidth: 0.85
      });

      const resolvedPic = pic?.imageDataUrl ? resolveImageSourceBuffer(pic.imageDataUrl) : null;
      if (resolvedPic) {
        try {
          const embeddedPic =
            resolvedPic.ext === 'png'
              ? await pdfDoc.embedPng(resolvedPic.buffer)
              : (resolvedPic.ext === 'jpg' || resolvedPic.ext === 'jpeg')
              ? await pdfDoc.embedJpg(resolvedPic.buffer)
              : null;
          if (embeddedPic) {
            const dims = embeddedPic.scale(1);
            const innerW = usableBoxW - 12;
            const innerH = boxH - 12;
            const sc = Math.min(innerW / dims.width, innerH / dims.height);
            const dw = dims.width * sc;
            const dh = dims.height * sc;
            picPage.drawImage(embeddedPic, {
              x: marginLeft + (usableBoxW - dw) / 2,
              y: boxBottomY + (boxH - dh) / 2,
              width: dw,
              height: dh
            });
          }
        } catch (e) {
          console.warn('[PDF PIC BOX SKIP]', e.message);
        }
      }

      const cap = toWinAnsiSafe(pic?.label || `Fig 1.${i + j + 1}`);
      const capW = fonts.bold.widthOfTextAtSize(cap, 11.5);
      picPage.drawText(cap, {
        x: (pageWidth - capW) / 2,
        y: boxBottomY - 18,
        size: 11.5,
        font: fonts.bold,
        color: rgb(0.08, 0.1, 0.15)
      });

      py = boxBottomY - 38;
    }
  }

  // ==================== PAGE 6: FEEDBACK FORM ====================
  let p6 = pdfDoc.addPage([pageWidth, pageHeight]);
  let y6 = drawPdfMasterHeader(p6, { fonts, sansFonts, crestImage, pageWidth, pageHeight });
  y6 = drawCenteredHeading(p6, 'Feedback Form', y6);

  const feedbackBlocks = parseRichHtmlToBlocks(reportData.feedbackFormHtml || '');
  const fbRes = await renderBlocksToPdf(pdfDoc, p6, y6, feedbackBlocks, {
    fonts,
    sansFonts,
    crestImage,
    pageWidth,
    pageHeight,
    marginLeft,
    marginRight,
    bottomReserve: 84
  });

  const finalPage = fbRes.page;
  const sigY = 52;
  const leftSig = toWinAnsiSafe(reportData.coordinatorSignature || 'Event Coordinator');
  const rightSig = toWinAnsiSafe(reportData.hodSignature || 'Head of the Department');
  finalPage.drawText(leftSig, {
    x: marginLeft,
    y: sigY,
    size: 11.5,
    font: fonts.bold,
    color: rgb(0.08, 0.1, 0.15)
  });
  const rightSigW = fonts.bold.widthOfTextAtSize(rightSig, 11.5);
  finalPage.drawText(rightSig, {
    x: pageWidth - marginRight - rightSigW,
    y: sigY,
    size: 11.5,
    font: fonts.bold,
    color: rgb(0.08, 0.1, 0.15)
  });

  return Buffer.from(await pdfDoc.save());
}

/**
 * Generate a real editable Word (.docx) matching STIC_Event_Report_Template(1).pdf
 * with repeating OOXML letterhead header, key-value metadata table, inline images,
 * CO1-CO4 x PO1-PSO3 table, Permission Letter, Feedback Form & signatures.
 */
function buildEventReportDocxBuffer(reportData) {
  const zip = new PizZip();

  const mediaFiles = [];
  const relEntries = [];
  const headerRelEntries = [];
  const extSet = new Set(['rels', 'xml']);
  let mediaSeq = 1;
  let docPrSeq = 10;

  const crestBuf = getSritCrestBuffer();
  if (crestBuf) {
    zip.file('word/media/srit_crest.png', crestBuf);
    extSet.add('png');
    headerRelEntries.push(
      '<Relationship Id="rIdH1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/srit_crest.png"/>'
    );
  }

  const registerBodyImage = ({ buffer, ext, widthPct, align }) => {
    const safeExt = (ext || 'png').replace('jpeg', 'jpg');
    extSet.add(safeExt);
    const rId = `rIdImg${mediaSeq}`;
    const fileName = `report_img_${mediaSeq}.${safeExt}`;
    mediaSeq += 1;
    docPrSeq += 1;
    zip.file(`word/media/${fileName}`, buffer);
    relEntries.push(
      `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${fileName}"/>`
    );
    const dims = getImageDimensions(buffer, safeExt);
    const maxPrintableEmu = 5610000; // ~6.13 in inside 1152 dxa margins
    const targetEmuW = Math.round(maxPrintableEmu * ((widthPct || 70) / 100));
    const ratio = (dims.height || 625) / Math.max(1, dims.width || 1000);
    const cx = Math.max(914400, targetEmuW);
    const cy = Math.min(5400000, Math.max(457200, Math.round(cx * ratio)));
    const jc = align === 'left' ? 'left' : align === 'right' ? 'right' : 'center';

    return `<w:p><w:pPr><w:jc w:val="${jc}"/><w:spacing w:before="120" w:after="120"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docPrSeq}" name="${fileName}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrSeq}" name="${fileName}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></wp:drawing></w:r></w:p>`;
  };

  const renderDocxBlocks = (blocks) => {
    if (!blocks || blocks.length === 0) {
      return '<w:p><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/></w:rPr><w:t></w:t></w:r></w:p>';
    }
    return blocks
      .map((block) => {
        if (block.type === 'image') {
          return registerBodyImage(block);
        }
        const jc = block.align === 'justify' ? 'both' : (block.align || 'left');
        const indXml = block.type === 'list-item' ? '<w:ind w:left="480" w:hanging="240"/>' : '';
        const bulletPrefix =
          block.type === 'list-item'
            ? '<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="23"/></w:rPr><w:t xml:space="preserve">&#x2022; </w:t></w:r>'
            : '';
        const runsXml = block.runs
          .map((r) => {
            const szHalfPt = Math.round((r.sizePt || 11.5) * 2);
            return `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>${r.bold ? '<w:b/>' : ''}${r.italic ? '<w:i/>' : ''}${r.underline ? '<w:u w:val="single"/>' : ''}<w:color w:val="0F172A"/><w:sz w:val="${szHalfPt}"/></w:rPr><w:t xml:space="preserve">${escapeXml(r.text)}</w:t></w:r>`;
          })
          .join('');
        return `<w:p><w:pPr><w:jc w:val="${jc}"/>${indXml}<w:spacing w:after="100" w:line="276" w:lineRule="auto"/></w:pPr>${bulletPrefix}${runsXml}</w:p>`;
      })
      .join('\n');
  };

  const pageHeading = (txt) =>
    `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="80" w:after="220"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:color w:val="0F172A"/><w:sz w:val="32"/></w:rPr><w:t>${escapeXml(txt)}</w:t></w:r></w:p>`;

  const pageBreak = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';

  // Page 1 Form Metadata Table (borderless except bottom underline on value cell)
  const formRows = [
    { label: 'Event Title', value: reportData.title || '', boldLabel: true, indent: 260 },
    { label: '1.  Event Type', value: reportData.eventType || '' },
    { label: '2.  Date(s)', value: reportData.dates || '' },
    { label: '3.  Organized by', value: reportData.organizedBy || 'CSE-STIC, Department of CSE' },
    { label: '4.  Target Audience', value: reportData.targetAudience || '' },
    { label: '5.  Event Coordinator(s)', value: reportData.coordinators || '' },
    { label: '6.  Professional Bodies', value: reportData.professionalBodies || '' }
  ];

  const metaTableXml = `
    <w:tbl>
      <w:tblPr>
        <w:tblW w:w="9602" w:type="dxa"/>
        <w:tblBorders>
          <w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/>
          <w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>
        </w:tblBorders>
        <w:tblLayout w:type="fixed"/>
      </w:tblPr>
      <w:tblGrid><w:gridCol w:w="2900"/><w:gridCol w:w="280"/><w:gridCol w:w="6422"/></w:tblGrid>
      ${formRows
        .map(
          (row) => `
        <w:tr>
          <w:trPr><w:trHeight w:val="430" w:hRule="atLeast"/></w:trPr>
          <w:tc>
            <w:tcPr><w:tcW w:w="2900" w:type="dxa"/><w:vAlign w:val="bottom"/></w:tcPr>
            <w:p><w:pPr>${row.indent ? `<w:ind w:left="${row.indent}"/>` : ''}<w:spacing w:after="40"/></w:pPr>
              <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>${row.boldLabel ? '<w:b/>' : ''}<w:sz w:val="23"/></w:rPr><w:t xml:space="preserve">${escapeXml(row.label)}</w:t></w:r>
            </w:p>
          </w:tc>
          <w:tc>
            <w:tcPr><w:tcW w:w="280" w:type="dxa"/><w:vAlign w:val="bottom"/></w:tcPr>
            <w:p><w:pPr><w:spacing w:after="40"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="23"/></w:rPr><w:t>:</w:t></w:r></w:p>
          </w:tc>
          <w:tc>
            <w:tcPr>
              <w:tcW w:w="6422" w:type="dxa"/>
              <w:tcBorders><w:bottom w:val="single" w:sz="6" w:space="0" w:color="64748B"/></w:tcBorders>
              <w:vAlign w:val="bottom"/>
            </w:tcPr>
            <w:p><w:pPr><w:spacing w:after="40"/></w:pPr>
              <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="23"/></w:rPr><w:t xml:space="preserve">${escapeXml(row.value)}</w:t></w:r>
            </w:p>
          </w:tc>
        </w:tr>
      `
        )
        .join('')}
    </w:tbl>
  `;

  const briefHeading =
    `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="3" w:color="64748B"/></w:pBdr><w:spacing w:before="280" w:after="140"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="24"/></w:rPr><w:t>Brief Report on the Event</w:t></w:r></w:p>`;
  const briefBodyXml = renderDocxBlocks(parseRichHtmlToBlocks(reportData.briefReportHtml || ''));

  // Page 2: Outcomes (with highlighted bold phrases) + Outcome Mapping
  const outcomesList = Array.isArray(reportData.outcomes) ? reportData.outcomes : [];
  const outcomesXml = outcomesList
    .filter((o) => String(o || '').trim())
    .map((o) => {
      const runs = splitOutcomeBoldRuns(o)
        .map(
          (r) =>
            `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>${r.bold ? '<w:b/>' : ''}<w:sz w:val="23"/></w:rPr><w:t xml:space="preserve">${escapeXml(r.text)}</w:t></w:r>`
        )
        .join('');
      return `<w:p><w:pPr><w:ind w:left="480" w:hanging="240"/><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="23"/></w:rPr><w:t xml:space="preserve">&#x2022;  </w:t></w:r>${runs}</w:p>`;
    })
    .join('\n');
  const mappingTableXml = buildDocxOutcomeMappingTableXml(normalizeOutcomeMapping(reportData.outcomeMapping));

  // Page 3: Permission Letter
  const permBodyXml = renderDocxBlocks(parseRichHtmlToBlocks(reportData.permissionLetterHtml || ''));

  // Page 4: Event Flyer
  const flyerBodyXml = renderDocxBlocks(parseRichHtmlToBlocks(reportData.eventFlyerHtml || ''));

  // Page 5: Pictures of Event (Crisp Bordered Boxes for Fig 1.1 & Fig 1.2)
  const rawPics = Array.isArray(reportData.eventPictures) && reportData.eventPictures.length > 0
    ? reportData.eventPictures
    : [{ label: 'Fig 1.1', imageDataUrl: '' }, { label: 'Fig 1.2', imageDataUrl: '' }];

  const picturesPageXml = rawPics
    .map((pic, idx) => {
      const resolvedPic = pic?.imageDataUrl ? resolveImageSourceBuffer(pic.imageDataUrl) : null;
      let innerContentXml = '<w:p><w:r><w:t></w:t></w:r></w:p>';
      if (resolvedPic) {
        const safeExt = (resolvedPic.ext || 'png').replace('jpeg', 'jpg');
        extSet.add(safeExt);
        const rId = `rIdImg${mediaSeq}`;
        const fileName = `event_pic_${mediaSeq}.${safeExt}`;
        mediaSeq += 1;
        docPrSeq += 1;
        zip.file(`word/media/${fileName}`, resolvedPic.buffer);
        relEntries.push(
          `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${fileName}"/>`
        );
        const dims = getImageDimensions(resolvedPic.buffer, safeExt);
        const boxMaxEmuW = 5400000;
        const boxMaxEmuH = 3100000;
        const sc = Math.min(boxMaxEmuW / Math.max(1, dims.width), boxMaxEmuH / Math.max(1, dims.height));
        const cx = Math.max(914400, Math.round(dims.width * sc));
        const cy = Math.max(600000, Math.round(dims.height * sc));
        innerContentXml = `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="40" w:after="40"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docPrSeq}" name="${fileName}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrSeq}" name="${fileName}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></wp:drawing></w:r></w:p>`;
      }
      const capText = escapeXml(pic?.label || `Fig 1.${idx + 1}`);
      return `
        <w:tbl>
          <w:tblPr>
            <w:tblW w:w="9602" w:type="dxa"/>
            <w:tblBorders>
              <w:top w:val="single" w:sz="8" w:space="0" w:color="94A3B8"/>
              <w:left w:val="single" w:sz="8" w:space="0" w:color="94A3B8"/>
              <w:bottom w:val="single" w:sz="8" w:space="0" w:color="94A3B8"/>
              <w:right w:val="single" w:sz="8" w:space="0" w:color="94A3B8"/>
            </w:tblBorders>
          </w:tblPr>
          <w:tblGrid><w:gridCol w:w="9602"/></w:tblGrid>
          <w:tr>
            <w:trPr><w:trHeight w:val="3800" w:hRule="atLeast"/></w:trPr>
            <w:tc><w:tcPr><w:tcW w:w="9602" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${innerContentXml}</w:tc>
          </w:tr>
        </w:tbl>
        <w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="100" w:after="220"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="23"/><w:color w:val="0F172A"/></w:rPr><w:t>${capText}</w:t></w:r></w:p>
      `;
    })
    .join('\n');

  // Page 6: Feedback Form + Signatures
  const feedbackBodyXml = renderDocxBlocks(parseRichHtmlToBlocks(reportData.feedbackFormHtml || ''));
  const signatureTableXml = `
    <w:p><w:pPr><w:spacing w:before="360" w:after="120"/></w:pPr><w:r><w:t></w:t></w:r></w:p>
    <w:tbl>
      <w:tblPr>
        <w:tblW w:w="9602" w:type="dxa"/>
        <w:tblBorders>
          <w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/>
          <w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>
        </w:tblBorders>
      </w:tblPr>
      <w:tblGrid><w:gridCol w:w="4801"/><w:gridCol w:w="4801"/></w:tblGrid>
      <w:tr>
        <w:tc>
          <w:tcPr><w:tcW w:w="4801" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:jc w:val="left"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="23"/></w:rPr><w:t>${escapeXml(reportData.coordinatorSignature || 'Event Coordinator')}</w:t></w:r></w:p>
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="4801" w:type="dxa"/></w:tcPr>
          <w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="23"/></w:rPr><w:t>${escapeXml(reportData.hodSignature || 'Head of the Department')}</w:t></w:r></w:p>
        </w:tc>
      </w:tr>
    </w:tbl>
  `;

  // Repeating Word Header (word/header1.xml) matching borderless SRIT Institutional Masthead
  const crestDrawingXml = crestBuf
    ? `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="914400" cy="880000"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="1" name="srit_crest.png"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="srit_crest.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdH1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="914400" cy="880000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`
    : '';

  const headerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:tbl>
    <w:tblPr>
      <w:tblW w:w="9602" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/>
        <w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>
      </w:tblBorders>
      <w:tblLayout w:type="fixed"/>
    </w:tblPr>
    <w:tblGrid><w:gridCol w:w="2100"/><w:gridCol w:w="7502"/></w:tblGrid>
    <w:tr>
      <w:tc>
        <w:tcPr><w:tcW w:w="2100" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>
        <w:p><w:pPr><w:jc w:val="right"/><w:spacing w:before="10" w:after="10"/></w:pPr><w:r>${crestDrawingXml}</w:r></w:p>
      </w:tc>
      <w:tc>
        <w:tcPr><w:tcW w:w="7502" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>
        <w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:sz w:val="44"/><w:color w:val="F26B14"/></w:rPr><w:t>Srinivasa Ramanujan</w:t></w:r></w:p>
        <w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="30"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:sz w:val="40"/><w:color w:val="0F172A"/></w:rPr><w:t>Institute of Technology</w:t></w:r></w:p>
        <w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="20"/></w:pPr>
          <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:sz w:val="17"/><w:color w:val="0F172A"/></w:rPr><w:t>AUTONOMOUS</w:t></w:r>
          <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:sz w:val="17"/><w:color w:val="F26B14"/></w:rPr><w:t xml:space="preserve">  |  </w:t></w:r>
          <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:sz w:val="17"/><w:color w:val="0F172A"/></w:rPr><w:t>NBA</w:t></w:r>
          <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:sz w:val="17"/><w:color w:val="F26B14"/></w:rPr><w:t xml:space="preserve">  |  </w:t></w:r>
          <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:sz w:val="17"/><w:color w:val="0F172A"/></w:rPr><w:t>NAAC &quot;A&quot; GRADE</w:t></w:r>
        </w:p>
      </w:tc>
    </w:tr>
  </w:tbl>
  <w:p>
    <w:pPr><w:jc w:val="center"/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="6" w:color="64748B"/></w:pBdr><w:spacing w:before="60" w:after="120"/></w:pPr>
    <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="22"/><w:color w:val="9A3412"/></w:rPr><w:t>CSE-STIC</w:t></w:r>
    <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="22"/><w:color w:val="64748B"/></w:rPr><w:t xml:space="preserve">   |   </w:t></w:r>
    <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="22"/><w:color w:val="0F172A"/></w:rPr><w:t>Sustainable Technology &amp; Innovation Club</w:t></w:r>
  </w:p>
</w:hdr>`;

  zip.file('word/header1.xml', headerXml);
  zip.file(
    'word/_rels/header1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${headerRelEntries.join('')}</Relationships>`
  );

  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>
    ${pageHeading('Event Report')}
    ${metaTableXml}
    ${briefHeading}
    ${briefBodyXml}
    ${pageBreak}
    ${pageHeading('CSE-STIC Outcomes')}
    ${outcomesXml}
    ${mappingTableXml}
    ${pageBreak}
    ${pageHeading('Permission Letter')}
    ${permBodyXml}
    ${pageBreak}
    ${pageHeading('Event Flyer')}
    ${flyerBodyXml}
    ${pageBreak}
    ${pageHeading('Pictures of Event')}
    ${picturesPageXml}
    ${pageBreak}
    ${pageHeading('Feedback Form')}
    ${feedbackBodyXml}
    ${signatureTableXml}
    <w:sectPr>
      <w:headerReference w:type="default" r:id="rIdHdr1"/>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="2400" w:right="1152" w:bottom="1152" w:left="1152" w:header="480" w:footer="500"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  zip.file('word/document.xml', docXml);
  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdHdr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
  ${relEntries.join('\n  ')}
</Relationships>`
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  const mimeDefaults = [
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Default Extension="png" ContentType="image/png"/>',
    '<Default Extension="jpg" ContentType="image/jpeg"/>',
    '<Default Extension="jpeg" ContentType="image/jpeg"/>',
    '<Default Extension="webp" ContentType="image/webp"/>'
  ].join('\n  ');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  ${mimeDefaults}
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
</Types>`
  );

  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

module.exports = {
  buildEventReportPdfBuffer,
  buildEventReportDocxBuffer,
  parseRichHtmlToBlocks
};
