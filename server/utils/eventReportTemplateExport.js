const fs = require('fs');
const path = require('path');
const PizZip = require('pizzip');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const {
  A4_PT,
  DEFAULT_STIC_OUTCOMES,
  parseRichHtmlToBlocks,
  paginateEventReport,
  splitOutcomeBoldRuns,
  toWinAnsiSafe
} = require('../../shared/eventReportPaginator.mjs');
const {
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
    const ext = m[1].toLowerCase().replace('jpeg', 'jpg');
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

function getSritCrestBuffer() {
  const exactPath = path.join(CLIENT_PUBLIC_DIR, 'srit_logo_exact_light.png');
  if (fs.existsSync(exactPath)) return fs.readFileSync(exactPath);
  const altPath = path.join(CLIENT_PUBLIC_DIR, 'srit_circle_wing_ref.png');
  if (fs.existsSync(altPath)) return fs.readFileSync(altPath);
  return null;
}

/**
 * Collect natural dimensions for every image referenced across the report
 * so shared paginator lays out 100% identical sizes in Preview & PDF.
 */
function collectImageAssetsAndDims(reportData) {
  const resolvedMap = new Map();
  const dimsMap = {};

  const inspectSrc = (src) => {
    if (!src || resolvedMap.has(src)) return;
    const res = resolveImageSourceBuffer(src);
    if (res) {
      resolvedMap.set(src, res);
      dimsMap[src] = getImageDimensions(res.buffer, res.ext);
    }
  };

  const richFields = [
    reportData.briefReportHtml,
    reportData.permissionLetterHtml,
    reportData.eventFlyerHtml,
    reportData.feedbackFormHtml
  ];
  for (const html of richFields) {
    const blocks = parseRichHtmlToBlocks(html || '');
    for (const b of blocks) {
      if (b.type === 'image' && b.src) inspectSrc(b.src);
    }
  }

  for (const pic of Array.isArray(reportData.eventPictures) ? reportData.eventPictures : []) {
    if (pic?.imageDataUrl) inspectSrc(pic.imageDataUrl);
  }

  return { resolvedMap, dimsMap };
}

/**
 * Draw the borderless SRIT Institutional Masthead on every PDF page
 * matching STIC_Event_Report_SRIT.pdf pixel layout.
 */
function drawPdfMasterHeader(page, { fonts, sansFonts, crestImage, pageWidth, pageHeight }) {
  const left = 40;
  const right = pageWidth - 40;
  const topY = pageHeight - 26;
  const orange = rgb(0.95, 0.42, 0.08);
  const terracotta = rgb(0.62, 0.21, 0.07);
  const black = rgb(0.06, 0.09, 0.14);
  const ruleColor = rgb(0.45, 0.5, 0.58);
  const titleFont = sansFonts?.bold || fonts.bold;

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
  page.drawText(line1, { x: centerX - w1 / 2, y: topY - 21, size: sz1, font: titleFont, color: orange });

  const line2 = 'Institute of Technology';
  const sz2 = 19.5;
  const w2 = titleFont.widthOfTextAtSize(line2, sz2);
  page.drawText(line2, { x: centerX - w2 / 2, y: topY - 44, size: sz2, font: titleFont, color: black });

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
    page.drawText(seg.text, { x: ax, y: topY - 61, size: autoSz, font: titleFont, color: seg.color });
    ax += titleFont.widthOfTextAtSize(seg.text, autoSz);
  }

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

  const sepY = subY - 8;
  page.drawLine({
    start: { x: left, y: sepY },
    end: { x: right, y: sepY },
    thickness: 0.75,
    color: ruleColor
  });
}

/**
 * Compile faithful multi-page A4 PDF directly from shared/eventReportPaginator.mjs
 * Guaranteeing 1:1 visual parity with Live Preview across arbitrary page counts,
 * tables with repeated column headings, multipage PDF uploads, and Fig 1.1..1.N pictures.
 */
async function buildEventReportPdfBuffer(reportData = {}) {
  const pdfDoc = await PDFDocument.create();
  const fonts = {
    regular: await pdfDoc.embedFont(StandardFonts.TimesRoman),
    bold: await pdfDoc.embedFont(StandardFonts.TimesRomanBold),
    italic: await pdfDoc.embedFont(StandardFonts.TimesRomanItalic),
    boldItalic: await pdfDoc.embedFont(StandardFonts.TimesRomanBoldItalic)
  };
  const sansFonts = {
    regular: await pdfDoc.embedFont(StandardFonts.Helvetica),
    bold: await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  };

  const crestBuf = getSritCrestBuffer();
  const crestImage = crestBuf ? await pdfDoc.embedPng(crestBuf).catch(() => null) : null;

  const cleanMapping = normalizeOutcomeMapping(reportData.outcomeMapping);
  const { resolvedMap, dimsMap } = collectImageAssetsAndDims(reportData);
  const embeddedImagesCache = new Map();

  const getEmbeddedImage = async (src) => {
    if (!src) return null;
    if (embeddedImagesCache.has(src)) return embeddedImagesCache.get(src);
    const resolved = resolvedMap.get(src) || resolveImageSourceBuffer(src);
    if (!resolved || !resolved.buffer || resolved.buffer.length < 16) return null;
    const buf = resolved.buffer;
    const isPngMagic = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isJpgMagic = buf[0] === 0xff && buf[1] === 0xd8;
    let emb = null;
    try {
      if (isPngMagic) {
        emb = await pdfDoc.embedPng(buf);
      } else if (isJpgMagic) {
        emb = await pdfDoc.embedJpg(buf);
      } else if (resolved.ext === 'png') {
        emb = await pdfDoc.embedPng(buf).catch(() => pdfDoc.embedJpg(buf).catch(() => null));
      } else if (resolved.ext === 'jpg' || resolved.ext === 'jpeg') {
        emb = await pdfDoc.embedJpg(buf).catch(() => pdfDoc.embedPng(buf).catch(() => null));
      }
    } catch {
      emb = null;
    }
    embeddedImagesCache.set(src, emb);
    return emb;
  };

  // Preload uploaded PDF attachments for lossless vector pdfDoc.embedPage(...)
  const loadedPdfsCache = new Map();
  const getLoadedPdf = async (dataUrl) => {
    if (!dataUrl) return null;
    if (loadedPdfsCache.has(dataUrl)) return loadedPdfsCache.get(dataUrl);
    const m = String(dataUrl).match(/^data:application\/pdf;base64,([\s\S]+)$/);
    if (!m) return null;
    try {
      const doc = await PDFDocument.load(Buffer.from(m[1], 'base64'), { ignoreEncryption: true });
      loadedPdfsCache.set(dataUrl, doc);
      return doc;
    } catch {
      return null;
    }
  };

  const layout = paginateEventReport(reportData, cleanMapping, { imageDimensionsMap: dimsMap });

  const pickFont = (tok) => {
    if (tok.bold && tok.italic) return fonts.boldItalic;
    if (tok.bold) return fonts.bold;
    if (tok.italic) return fonts.italic;
    return fonts.regular;
  };

  const black = rgb(0.08, 0.1, 0.15);
  const borderColor = rgb(0.32, 0.38, 0.46);
  const headerFill = rgb(0.945, 0.96, 0.98);
  const mutedGray = rgb(0.42, 0.48, 0.56);

  for (const pg of layout.pages) {
    const page = pdfDoc.addPage([A4_PT.width, A4_PT.height]);
    drawPdfMasterHeader(page, {
      fonts,
      sansFonts,
      crestImage,
      pageWidth: A4_PT.width,
      pageHeight: A4_PT.height
    });

    for (const item of pg.items) {
      if (item.type === 'section-heading') {
        const clean = toWinAnsiSafe(item.text);
        const sz = 16;
        const w = fonts.bold.widthOfTextAtSize(clean, sz);
        page.drawText(clean, {
          x: (A4_PT.width - w) / 2,
          y: item.yTop - 6,
          size: sz,
          font: fonts.bold,
          color: black
        });
        continue;
      }

      if (item.type === 'meta-row') {
        const labelX = A4_PT.marginLeft + (item.indent || 0);
        const colonX = A4_PT.marginLeft + item.colonOffset;
        const valX = A4_PT.marginLeft + item.valOffset;

        page.drawText(toWinAnsiSafe(item.label), {
          x: labelX,
          y: item.yTop - 4,
          size: 11.5,
          font: item.boldLabel ? fonts.bold : fonts.regular,
          color: black
        });
        page.drawText(':', {
          x: colonX,
          y: item.yTop - 4,
          size: 11.5,
          font: fonts.bold,
          color: black
        });

        let ly = item.yTop - 4;
        for (const vLine of item.valueLines || ['']) {
          const cleanV = toWinAnsiSafe(vLine);
          if (cleanV) {
            page.drawText(cleanV, {
              x: valX,
              y: ly,
              size: 11.5,
              font: fonts.regular,
              color: black
            });
          }
          page.drawLine({
            start: { x: valX - 2, y: ly - 4 },
            end: { x: A4_PT.width - A4_PT.marginRight, y: ly - 4 },
            thickness: 0.65,
            color: rgb(0.45, 0.5, 0.58)
          });
          ly -= 16;
        }
        continue;
      }

      if (item.type === 'brief-heading') {
        const lbl = toWinAnsiSafe(item.text);
        page.drawText(lbl, {
          x: A4_PT.marginLeft,
          y: item.yTop - 4,
          size: 12.5,
          font: fonts.bold,
          color: black
        });
        const lblW = fonts.bold.widthOfTextAtSize(lbl, 12.5);
        page.drawLine({
          start: { x: A4_PT.marginLeft + lblW + 10, y: item.yTop - 7 },
          end: { x: A4_PT.width - A4_PT.marginRight, y: item.yTop - 7 },
          thickness: 0.65,
          color: rgb(0.45, 0.5, 0.58)
        });
        continue;
      }

      if (item.type === 'rich-lines') {
        const lineMaxW = A4_PT.printableWidth - (item.indent || 0);
        let ry = item.yTop - 4;
        for (let li = 0; li < item.lines.length; li++) {
          const lineToks = item.lines[li];
          const lineW = lineToks.reduce((sum, t) => sum + pickFont(t).widthOfTextAtSize(t.text, t.sizePt || 11.5), 0);

          let cursorX = A4_PT.marginLeft + (item.indent || 0);
          if (item.align === 'center') {
            cursorX = A4_PT.marginLeft + (item.indent || 0) + (lineMaxW - lineW) / 2;
          } else if (item.align === 'right') {
            cursorX = A4_PT.width - A4_PT.marginRight - lineW;
          }

          if (li === 0 && item.listBullet) {
            if (item.listBullet === '\u2022') {
              page.drawCircle({
                x: A4_PT.marginLeft + 6,
                y: ry + 3.5,
                size: 2.1,
                color: black
              });
            } else {
              page.drawText(toWinAnsiSafe(item.listBullet), {
                x: A4_PT.marginLeft + 2,
                y: ry,
                size: 11.5,
                font: fonts.bold,
                color: black
              });
            }
          }

          for (const tok of lineToks) {
            const f = pickFont(tok);
            const sz = tok.sizePt || 11.5;
            const tw = f.widthOfTextAtSize(tok.text, sz);
            page.drawText(tok.text, { x: cursorX, y: ry, size: sz, font: f, color: black });
            if (tok.underline && !tok.isSpace) {
              page.drawLine({
                start: { x: cursorX, y: ry - 1.5 },
                end: { x: cursorX + tw, y: ry - 1.5 },
                thickness: 0.7,
                color: black
              });
            }
            cursorX += tw;
          }
          ry -= item.lineH;
        }
        continue;
      }

      if (item.type === 'inline-image') {
        const emb = await getEmbeddedImage(item.src);
        if (emb) {
          page.drawImage(emb, {
            x: item.x,
            y: item.yTop - item.height,
            width: item.width,
            height: item.height
          });
        }
        continue;
      }

      if (item.type === 'table-chunk') {
        const allTableRows = [...(item.headerRows || []), ...(item.rows || [])];
        let ty = item.yTop;
        for (const r of allTableRows) {
          const rowBottomY = ty - r.heightPt;
          for (let c = 0; c < item.colCount; c++) {
            const cellX = A4_PT.marginLeft + c * item.colWidth;
            page.drawRectangle({
              x: cellX,
              y: rowBottomY,
              width: item.colWidth,
              height: r.heightPt,
              color: r.isHeaderRow ? headerFill : rgb(1, 1, 1),
              borderColor,
              borderWidth: 0.75
            });
            const cell = r.cells[c] || { lines: [''] };
            const cellFont = r.isHeaderRow ? fonts.bold : fonts.regular;
            let cy = ty - 14;
            for (const cLine of cell.lines) {
              page.drawText(toWinAnsiSafe(cLine), {
                x: cellX + 5,
                y: cy,
                size: 9.8,
                font: cellFont,
                color: black
              });
              cy -= 14;
            }
          }
          ty = rowBottomY;
        }
        continue;
      }

      if (item.type === 'outcome-mapping') {
        drawPdfOutcomeMappingTable(pdfDoc, page, item.yTop, {
          mapping: normalizeOutcomeMapping(item.outcomeMapping),
          fontBold: fonts.bold,
          margin: A4_PT.marginLeft,
          pageWidth: A4_PT.width,
          pageHeight: A4_PT.height
        });
        continue;
      }

      if (item.type === 'event-picture') {
        const emb = await getEmbeddedImage(item.src);
        if (emb) {
          page.drawImage(emb, {
            x: item.x,
            y: item.yTop - item.imgHeight,
            width: item.imgWidth,
            height: item.imgHeight
          });
        }
        let labelY = item.yTop - item.imgHeight - 16;
        const figStr = toWinAnsiSafe(item.figNumber);
        const figW = fonts.bold.widthOfTextAtSize(figStr, 11.5);
        page.drawText(figStr, {
          x: (A4_PT.width - figW) / 2,
          y: labelY,
          size: 11.5,
          font: fonts.bold,
          color: black
        });
        for (const cLine of item.captionLines || []) {
          labelY -= 14;
          const cleanCap = toWinAnsiSafe(cLine);
          const capW = fonts.regular.widthOfTextAtSize(cleanCap, 10.5);
          page.drawText(cleanCap, {
            x: (A4_PT.width - capW) / 2,
            y: labelY,
            size: 10.5,
            font: fonts.regular,
            color: rgb(0.2, 0.25, 0.33)
          });
        }
        continue;
      }

      if (item.type === 'pdf-page') {
        const srcDoc = await getLoadedPdf(item.dataUrl);
        if (srcDoc) {
          try {
            const srcPages = srcDoc.getPages();
            const srcPg = srcPages[item.pageIndex];
            if (srcPg) {
              const embeddedPg = await pdfDoc.embedPage(srcPg);
              page.drawPage(embeddedPg, {
                x: item.x,
                y: item.yTop - item.height,
                width: item.width,
                height: item.height
              });
            }
          } catch (e) {
            console.warn('[PDF PAGE EMBED SKIP]', e.message);
          }
        }
        continue;
      }

      if (item.type === 'signatures') {
        const sigY = A4_PT.bottomReserve + 8;
        const leftSig = toWinAnsiSafe(item.leftLabel || 'Event Coordinator');
        const rightSig = toWinAnsiSafe(item.rightLabel || 'Head of the Department');
        page.drawText(leftSig, { x: A4_PT.marginLeft, y: sigY, size: 11.5, font: fonts.bold, color: black });
        const rightW = fonts.bold.widthOfTextAtSize(rightSig, 11.5);
        page.drawText(rightSig, {
          x: A4_PT.width - A4_PT.marginRight - rightW,
          y: sigY,
          size: 11.5,
          font: fonts.bold,
          color: black
        });
      }
    }

    // Subtle footer page number ("Page X of Y") cleanly below bottom printable reserve
    const pgLabel = `Page ${pg.pageNumber} of ${pg.totalPages}`;
    const pgLblW = sansFonts.regular.widthOfTextAtSize(pgLabel, 8.5);
    page.drawText(pgLabel, {
      x: (A4_PT.width - pgLblW) / 2,
      y: 22,
      size: 8.5,
      font: sansFonts.regular,
      color: mutedGray
    });
  }

  return Buffer.from(await pdfDoc.save());
}

/**
 * Generate an editable Word (.docx) dynamically synchronized with the universal section model:
 * - Repeating borderless SRIT masthead header
 * - Full wrapped metadata without character limits
 * - Repeating table column headings (<w:tblHeader/>)
 * - Dynamic Fig 1.1..Fig 1.N Event Pictures (2 per A4 page, omitted if 0 uploaded, zero unused placeholders)
 */
function buildEventReportDocxBuffer(reportData = {}) {
  const zip = new PizZip();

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

  const registerImageXml = ({ buffer, ext, widthPct, align, maxH = 5400000 }) => {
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
    const maxPrintableEmu = 5610000;
    const targetEmuW = Math.round(maxPrintableEmu * ((widthPct || 72) / 100));
    const ratio = (dims.height || 625) / Math.max(1, dims.width || 1000);
    let cx = Math.max(914400, targetEmuW);
    let cy = Math.round(cx * ratio);
    if (cy > maxH) {
      cy = maxH;
      cx = Math.max(914400, Math.round(cy / Math.max(0.05, ratio)));
    }
    const jc = align === 'left' ? 'left' : align === 'right' ? 'right' : 'center';

    return `<w:p><w:pPr><w:jc w:val="${jc}"/><w:spacing w:before="100" w:after="100"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docPrSeq}" name="${fileName}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrSeq}" name="${fileName}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></wp:drawing></w:r></w:p>`;
  };

  const renderDocxTable = (tblBlock) => {
    const colW = Math.floor(9602 / Math.max(1, tblBlock.colCount));
    const renderTr = (row, isHeader) => `
      <w:tr>
        <w:trPr>${isHeader ? '<w:tblHeader/>' : ''}<w:cantSplit/></w:trPr>
        ${row.cells
          .map(
            (cell) => `
          <w:tc>
            <w:tcPr>
              <w:tcW w:w="${colW}" w:type="dxa"/>
              ${isHeader ? '<w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>' : ''}
              <w:vAlign w:val="top"/>
            </w:tcPr>
            <w:p><w:pPr><w:spacing w:before="40" w:after="40"/></w:pPr>
              <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>${isHeader ? '<w:b/>' : ''}<w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">${escapeXml(cell.text || '')}</w:t></w:r>
            </w:p>
          </w:tc>`
          )
          .join('')}
      </w:tr>`;
    return `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9602" w:type="dxa"/>
          <w:tblBorders>
            <w:top w:val="single" w:sz="6" w:space="0" w:color="475569"/>
            <w:left w:val="single" w:sz="6" w:space="0" w:color="475569"/>
            <w:bottom w:val="single" w:sz="6" w:space="0" w:color="475569"/>
            <w:right w:val="single" w:sz="6" w:space="0" w:color="475569"/>
            <w:insideH w:val="single" w:sz="4" w:space="0" w:color="475569"/>
            <w:insideV w:val="single" w:sz="4" w:space="0" w:color="475569"/>
          </w:tblBorders>
          <w:tblLayout w:type="fixed"/>
        </w:tblPr>
        <w:tblGrid>${Array.from({ length: tblBlock.colCount }, () => `<w:gridCol w:w="${colW}"/>`).join('')}</w:tblGrid>
        ${(tblBlock.headerRows || []).map((r) => renderTr(r, true)).join('')}
        ${(tblBlock.bodyRows || []).map((r) => renderTr(r, false)).join('')}
      </w:tbl>
      <w:p><w:r><w:t></w:t></w:r></w:p>`;
  };

  const renderDocxBlocks = (blocks, pdfs = []) => {
    const htmlParts = (!blocks || blocks.length === 0)
      ? ['<w:p><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/></w:rPr><w:t></w:t></w:r></w:p>']
      : blocks.map((block) => {
          if (block.type === 'image') {
            const res = resolveImageSourceBuffer(block.src);
            return res ? registerImageXml({ buffer: res.buffer, ext: res.ext, widthPct: block.widthPct, align: block.align }) : '';
          }
          if (block.type === 'table') {
            return renderDocxTable(block);
          }
          const jc = block.align === 'justify' ? 'both' : (block.align || 'left');
          const indXml = block.type === 'list-item' ? '<w:ind w:left="480" w:hanging="240"/>' : '';
          const keepNextXml = block.keepWithNext ? '<w:keepNext/>' : '';
          const bulletPrefix = block.type === 'list-item'
            ? `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="23"/></w:rPr><w:t xml:space="preserve">${escapeXml(block.listBullet || '\u2022')} </w:t></w:r>`
            : '';
          const runsXml = block.runs
            .map((r) => {
              const szHalfPt = Math.round((r.sizePt || 11.5) * 2);
              return `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>${r.bold ? '<w:b/>' : ''}${r.italic ? '<w:i/>' : ''}${r.underline ? '<w:u w:val="single"/>' : ''}<w:color w:val="0F172A"/><w:sz w:val="${szHalfPt}"/></w:rPr><w:t xml:space="preserve">${escapeXml(r.text)}</w:t></w:r>`;
            })
            .join('');
          return `<w:p><w:pPr><w:jc w:val="${jc}"/>${indXml}${keepNextXml}<w:spacing w:after="100" w:line="276" w:lineRule="auto"/></w:pPr>${bulletPrefix}${runsXml}</w:p>`;
        });

    for (const pdf of Array.isArray(pdfs) ? pdfs : []) {
      htmlParts.push(
        `<w:p><w:pPr><w:spacing w:before="120" w:after="120"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:i/><w:color w:val="475569"/><w:sz w:val="21"/></w:rPr><w:t>[Attached Multipage PDF: ${escapeXml(pdf.name || 'Document.pdf')} — ${Number(pdf.pageCount) || 1} page(s) preserved in PDF export]</w:t></w:r></w:p>`
      );
    }
    return htmlParts.join('\n');
  };

  const pageHeading = (txt) =>
    `<w:p><w:pPr><w:jc w:val="center"/><w:keepNext/><w:spacing w:before="80" w:after="200"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:color w:val="0F172A"/><w:sz w:val="32"/></w:rPr><w:t>${escapeXml(txt)}</w:t></w:r></w:p>`;

  const pageBreak = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';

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
          <w:trPr><w:trHeight w:val="420" w:hRule="atLeast"/></w:trPr>
          <w:tc>
            <w:tcPr><w:tcW w:w="2900" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>
            <w:p><w:pPr>${row.indent ? `<w:ind w:left="${row.indent}"/>` : ''}<w:spacing w:before="40" w:after="40"/></w:pPr>
              <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>${row.boldLabel ? '<w:b/>' : ''}<w:sz w:val="23"/></w:rPr><w:t xml:space="preserve">${escapeXml(row.label)}</w:t></w:r>
            </w:p>
          </w:tc>
          <w:tc>
            <w:tcPr><w:tcW w:w="280" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>
            <w:p><w:pPr><w:spacing w:before="40" w:after="40"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="23"/></w:rPr><w:t>:</w:t></w:r></w:p>
          </w:tc>
          <w:tc>
            <w:tcPr>
              <w:tcW w:w="6422" w:type="dxa"/>
              <w:tcBorders><w:bottom w:val="single" w:sz="6" w:space="0" w:color="64748B"/></w:tcBorders>
              <w:vAlign w:val="top"/>
            </w:tcPr>
            <w:p><w:pPr><w:spacing w:before="40" w:after="40"/></w:pPr>
              <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="23"/></w:rPr><w:t xml:space="preserve">${escapeXml(row.value)}</w:t></w:r>
            </w:p>
          </w:tc>
        </w:tr>`
        )
        .join('')}
    </w:tbl>
  `;

  const briefHeading =
    '<w:p><w:pPr><w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="3" w:color="64748B"/></w:pBdr><w:spacing w:before="280" w:after="140"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="24"/></w:rPr><w:t>Brief Report on the Event</w:t></w:r></w:p>';
  const briefBodyXml = renderDocxBlocks(parseRichHtmlToBlocks(reportData.briefReportHtml || ''), reportData.briefPdfs || []);

  const outcomesList = Array.isArray(reportData.outcomes) && reportData.outcomes.length > 0
    ? reportData.outcomes
    : DEFAULT_STIC_OUTCOMES;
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

  const permBodyXml = renderDocxBlocks(parseRichHtmlToBlocks(reportData.permissionLetterHtml || ''), reportData.permissionPdfs || []);
  const flyerBodyXml = renderDocxBlocks(parseRichHtmlToBlocks(reportData.eventFlyerHtml || ''), reportData.flyerPdfs || []);

  // Omit Pictures of Event completely when 0 pictures uploaded; paginate 2 per page with Fig 1.1..Fig 1.N
  const validPictures = (Array.isArray(reportData.eventPictures) ? reportData.eventPictures : [])
    .filter((p) => p && typeof p.imageDataUrl === 'string' && p.imageDataUrl.trim().length > 0);

  let picturesSectionXml = '';
  if (validPictures.length > 0) {
    const picChunks = [];
    for (let i = 0; i < validPictures.length; i += 2) {
      const pair = validPictures.slice(i, i + 2);
      const pairXml = pair
        .map((pic, j) => {
          const idx = i + j;
          const res = resolveImageSourceBuffer(pic.imageDataUrl);
          if (!res) return '';
          const imgXml = registerImageXml({ buffer: res.buffer, ext: res.ext, widthPct: 92, align: 'center', maxH: 3000000 });
          const figNum = `Fig 1.${idx + 1}`;
          const cap = typeof pic.caption === 'string' ? pic.caption.trim() : '';
          return `
            ${imgXml}
            <w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="40" w:after="${cap ? '30' : '180'}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="23"/><w:color w:val="0F172A"/></w:rPr><w:t>${escapeXml(figNum)}</w:t></w:r></w:p>
            ${cap ? `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="180"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="21"/><w:color w:val="334155"/></w:rPr><w:t>${escapeXml(cap)}</w:t></w:r></w:p>` : ''}
          `;
        })
        .join('\n');
      picChunks.push(`${pageBreak}\n${pageHeading('Pictures of Event')}\n${pairXml}`);
    }
    picturesSectionXml = picChunks.join('\n');
  }

  const feedbackBodyXml = renderDocxBlocks(parseRichHtmlToBlocks(reportData.feedbackFormHtml || ''), reportData.feedbackPdfs || []);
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
        <w:trPr><w:cantSplit/></w:trPr>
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

  const footerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr><w:jc w:val="center"/><w:spacing w:before="60" w:after="0"/></w:pPr>
    <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="17"/><w:color w:val="64748B"/></w:rPr><w:t xml:space="preserve">Page </w:t></w:r>
    <w:r><w:fldChar w:fldCharType="begin"/></w:r>
    <w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>
    <w:r><w:fldChar w:fldCharType="separate"/></w:r>
    <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="17"/><w:color w:val="64748B"/></w:rPr><w:t>1</w:t></w:r>
    <w:r><w:fldChar w:fldCharType="end"/></w:r>
    <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="17"/><w:color w:val="64748B"/></w:rPr><w:t xml:space="preserve"> of </w:t></w:r>
    <w:r><w:fldChar w:fldCharType="begin"/></w:r>
    <w:r><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r>
    <w:r><w:fldChar w:fldCharType="separate"/></w:r>
    <w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="17"/><w:color w:val="64748B"/></w:rPr><w:t>1</w:t></w:r>
    <w:r><w:fldChar w:fldCharType="end"/></w:r>
  </w:p>
</w:ftr>`;

  zip.file('word/header1.xml', headerXml);
  zip.file('word/footer1.xml', footerXml);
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
    ${picturesSectionXml}
    ${pageBreak}
    ${pageHeading('Feedback Form')}
    ${feedbackBodyXml}
    ${signatureTableXml}
    <w:sectPr>
      <w:headerReference w:type="default" r:id="rIdHdr1"/>
      <w:footerReference w:type="default" r:id="rIdFtr1"/>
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
  <Relationship Id="rIdFtr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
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
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>`
  );

  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

module.exports = {
  buildEventReportPdfBuffer,
  buildEventReportDocxBuffer,
  parseRichHtmlToBlocks,
  getImageDimensions
};
