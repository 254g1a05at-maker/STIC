/**
 * Shared Universal A4 Pagination & Measurement Engine (Isomorphic ES Module)
 * Used by BOTH Real-Time Browser Preview (React/Vite) AND Server PDF Export (pdf-lib).
 * Ensures 1:1 identical page breaks, table header repetition, figure numbering,
 * orphan-heading protection, and multipage PDF attachment pagination.
 */

export const A4_PT = {
  width: 595.28,
  height: 841.89,
  marginLeft: 42,
  marginRight: 42,
  printableWidth: 511.28, // 595.28 - 42 - 42
  contentTopY: 706, // y below repeated SRIT masthead + CSE-STIC divider
  bottomReserve: 46, // y reserved for bottom margin + page number footer
  bodyHeight: 660 // 706 - 46 = 660pt printable height per A4 sheet
};

export const PX_PER_PT = 96 / 72; // Exact 1.3333333 CSS px per PDF point (595.28pt -> 793.7px ≈ 794px)

export const DEFAULT_STIC_OUTCOMES = [
  'Student projects aligned with global impact',
  'Improved research output and innovation',
  'Strong industry\u2013academia collaboration',
  'Contribution to NAAC / NBA / NIRF / AQAR metrics'
];

export const OUTCOME_HIGHLIGHT_PHRASES = [
  'global impact',
  'research output and innovation',
  'industry\u2013academia collaboration',
  'industry-academia collaboration',
  'NAAC / NBA / NIRF / AQAR metrics'
];

// Times-Roman / Times-Bold approximate normalized glyph advance widths (units per 1000 em)
const TIMES_REGULAR_WIDTHS = {
  ' ': 250, '!': 333, '"': 408, '#': 500, '$': 500, '%': 833, '&': 778, "'": 180,
  '(': 333, ')': 333, '*': 500, '+': 564, ',': 250, '-': 333, '.': 250, '/': 278,
  '0': 500, '1': 500, '2': 500, '3': 500, '4': 500, '5': 500, '6': 500, '7': 500, '8': 500, '9': 500,
  ':': 278, ';': 278, '<': 564, '=': 564, '>': 564, '?': 444, '@': 921,
  A: 722, B: 667, C: 667, D: 722, E: 611, F: 556, G: 722, H: 722, I: 333, J: 389,
  K: 722, L: 611, M: 889, N: 722, O: 722, P: 556, Q: 722, R: 667, S: 556, T: 611,
  U: 722, V: 722, W: 944, X: 722, Y: 722, Z: 611,
  '[': 333, '\\': 278, ']': 333, '^': 469, '_': 500, '`': 333,
  a: 444, b: 500, c: 444, d: 500, e: 444, f: 333, g: 500, h: 500, i: 278, j: 278,
  k: 500, l: 278, m: 778, n: 500, o: 500, p: 500, q: 500, r: 333, s: 389, t: 278,
  u: 500, v: 500, w: 722, x: 500, y: 500, z: 444,
  '{': 480, '|': 200, '}': 480, '~': 541
};

export function measureTextWidthPt(text, sizePt = 11.5, bold = false) {
  const str = String(text || '');
  let total = 0;
  const boldFactor = bold ? 1.045 : 1.0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    const w = TIMES_REGULAR_WIDTHS[ch] ?? 500;
    total += w;
  }
  return (total / 1000) * sizePt * boldFactor;
}

export function toWinAnsiSafe(str) {
  return String(str || '')
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E]/g, ' ');
}

export function decodeHtmlEntities(str) {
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

function stripTags(html) {
  return decodeHtmlEntities(String(html || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extract PNG/JPEG/WEBP pixel dimensions from a base64 Data URL purely in JS
 * (browser + Node compatible without Buffer).
 */
export function getDataUrlImageDimensions(dataUrl) {
  try {
    const m = String(dataUrl || '').match(/^data:image\/([a-zA-Z0-9+]+);base64,([A-Za-z0-9+/=]+)/);
    if (!m) return null;
    const ext = m[1].toLowerCase().replace('jpeg', 'jpg');
    const b64Head = m[2].slice(0, 8192);
    const bin = typeof atob === 'function' ? atob(b64Head) : Buffer.from(b64Head, 'base64').toString('binary');
    const len = bin.length;
    const byte = (i) => bin.charCodeAt(i) & 0xff;
    if (len >= 24 && byte(0) === 0x89 && byte(1) === 0x50 && byte(2) === 0x4e && byte(3) === 0x47) {
      const w = ((byte(16) << 24) | (byte(17) << 16) | (byte(18) << 8) | byte(19)) >>> 0;
      const h = ((byte(20) << 24) | (byte(21) << 16) | (byte(22) << 8) | byte(23)) >>> 0;
      if (w > 0 && h > 0) return { width: w, height: h, ext };
    }
    if (len >= 12 && byte(0) === 0xff && byte(1) === 0xd8) {
      let i = 2;
      while (i + 9 < len) {
        if (byte(i) !== 0xff) {
          i += 1;
          continue;
        }
        const marker = byte(i + 1);
        if (
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf)
        ) {
          const h = (byte(i + 5) << 8) | byte(i + 6);
          const w = (byte(i + 7) << 8) | byte(i + 8);
          if (w > 0 && h > 0) return { width: w, height: h, ext };
        }
        const blockLen = (byte(i + 2) << 8) | byte(i + 3);
        if (!blockLen || blockLen < 2) break;
        i += 2 + blockLen;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function splitOutcomeBoldRuns(text) {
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
 * Parse rich HTML into structured blocks:
 * - paragraph
 * - heading (keepWithNext = true)
 * - list-item (bullet or ordered index)
 * - image
 * - table ({ headerRows, bodyRows })
 */
export function parseRichHtmlToBlocks(html) {
  const rawHtml = String(html || '').trim();
  if (!rawHtml) return [];

  // Pre-extract <table>...</table> segments cleanly so tables split cleanly row-by-row
  const parts = [];
  const tableRegex = /<table\b[^>]*>[\s\S]*?<\/table>/gi;
  let lastIdx = 0;
  let tm;
  while ((tm = tableRegex.exec(rawHtml)) !== null) {
    if (tm.index > lastIdx) {
      parts.push({ kind: 'html', content: rawHtml.slice(lastIdx, tm.index) });
    }
    parts.push({ kind: 'table', content: tm[0] });
    lastIdx = tm.index + tm[0].length;
  }
  if (lastIdx < rawHtml.length) {
    parts.push({ kind: 'html', content: rawHtml.slice(lastIdx) });
  }

  const allBlocks = [];
  for (const part of parts) {
    if (part.kind === 'table') {
      const tblBlock = parseHtmlTable(part.content);
      if (tblBlock) allBlocks.push(tblBlock);
    } else {
      const htmlBlocks = parseHtmlSegment(part.content);
      allBlocks.push(...htmlBlocks);
    }
  }
  return allBlocks;
}

function parseHtmlTable(tableHtml) {
  const headerRows = [];
  const bodyRows = [];
  const theadMatch = tableHtml.match(/<thead\b[^>]*>([\s\S]*?)<\/thead>/i);
  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  const cellRegex = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;

  const extractRows = (chunk) => {
    const out = [];
    let trM;
    while ((trM = trRegex.exec(chunk)) !== null) {
      const rowCells = [];
      let cM;
      cellRegex.lastIndex = 0;
      let isHeaderTag = false;
      while ((cM = cellRegex.exec(trM[1])) !== null) {
        if (cM[1].toLowerCase() === 'th') isHeaderTag = true;
        rowCells.push({
          text: stripTags(cM[2]),
          isHeader: cM[1].toLowerCase() === 'th'
        });
      }
      if (rowCells.length > 0) {
        out.push({ cells: rowCells, isHeaderRow: isHeaderTag });
      }
    }
    return out;
  };

  if (theadMatch) {
    const hRows = extractRows(theadMatch[1]).map((r) => ({ ...r, isHeaderRow: true }));
    headerRows.push(...hRows);
    const remaining = tableHtml.replace(/<thead\b[^>]*>[\s\S]*?<\/thead>/gi, '');
    bodyRows.push(...extractRows(remaining));
  } else {
    const rows = extractRows(tableHtml);
    if (rows.length > 0 && rows[0].isHeaderRow) {
      headerRows.push(rows[0]);
      bodyRows.push(...rows.slice(1));
    } else if (rows.length > 1) {
      // Promote first row as repeating header when explicit thead is omitted in pasted tables
      headerRows.push({
        cells: rows[0].cells.map((c) => ({ ...c, isHeader: true })),
        isHeaderRow: true
      });
      bodyRows.push(...rows.slice(1));
    } else {
      bodyRows.push(...rows);
    }
  }

  const colCount = Math.max(
    1,
    headerRows[0]?.cells.length || 0,
    bodyRows[0]?.cells.length || 0
  );
  if (headerRows.length === 0 && bodyRows.length === 0) return null;
  return {
    type: 'table',
    colCount,
    headerRows,
    bodyRows
  };
}

function parseHtmlSegment(rawSegment) {
  if (!rawSegment || !rawSegment.trim()) return [];

  const normalized = rawSegment
    .replace(/\r\n/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n</$1>');

  const blocks = [];
  const tokenRe = /(<\/?(?:p|div|h[1-6]|li|ul|ol|strong|b|em|i|u|span|font|img|figure|figcaption)\b[^>]*>|[^<]+)/gi;
  const styleStack = [{ bold: false, italic: false, underline: false, sizePt: 11.5, align: 'left' }];
  let listTypeStack = [];
  let listCounters = [];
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
        listBullet: currentBlock.listBullet || null,
        keepWithNext: Boolean(currentBlock.keepWithNext),
        runs: cleanedRuns
      });
    }
    currentBlock = null;
  };

  const startBlock = (type, align, extra = {}) => {
    flushBlock();
    currentBlock = { type, align: align || 'left', runs: [], ...extra };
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
        const natWMatch = attrs.match(/\bdata-nat-w\s*=\s*["']?(\d+)["']?/i);
        const natHMatch = attrs.match(/\bdata-nat-h\s*=\s*["']?(\d+)["']?/i);
        const align = extractAlign(attrs, curStyle().align);
        const src = srcMatch ? srcMatch[1] : '';
        if (src) {
          const detected = getDataUrlImageDimensions(src);
          blocks.push({
            type: 'image',
            src,
            align: align === 'justify' ? 'center' : align,
            widthPct: widthPctMatch ? Math.min(100, Math.max(20, parseFloat(widthPctMatch[1]))) : 72,
            natWidth: natWMatch ? Number(natWMatch[1]) : detected?.width || 1000,
            natHeight: natHMatch ? Number(natHMatch[1]) : detected?.height || 625
          });
        }
        continue;
      }

      if (tag === 'ul' || tag === 'ol') {
        if (isClose) {
          listTypeStack.pop();
          listCounters.pop();
        } else {
          listTypeStack.push(tag);
          listCounters.push(0);
        }
        continue;
      }

      if (tag === 'figure' || tag === 'figcaption') continue;

      if (isClose) {
        if (tag === 'p' || tag === 'div' || tag === 'li' || /^h[1-6]$/.test(tag)) {
          flushBlock();
        }
        if (styleStack.length > 1) styleStack.pop();
        continue;
      }

      const prev = curStyle();
      const next = {
        bold: prev.bold || tag === 'b' || tag === 'strong' || /^h[1-6]$/.test(tag) || /font-weight\s*:\s*(bold|[6-9]00)/i.test(attrs),
        italic: prev.italic || tag === 'i' || tag === 'em' || /font-style\s*:\s*italic/i.test(attrs),
        underline: prev.underline || tag === 'u' || /text-decoration[^;]*underline/i.test(attrs),
        sizePt: tag === 'h1' ? 16 : tag === 'h2' ? 14 : tag === 'h3' ? 12.5 : extractSizePt(attrs, prev.sizePt),
        align: extractAlign(attrs, prev.align)
      };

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
        const listKind = listTypeStack[listTypeStack.length - 1] || 'ul';
        let bullet = '\u2022';
        if (listKind === 'ol' && listCounters.length > 0) {
          listCounters[listCounters.length - 1] += 1;
          bullet = `${listCounters[listCounters.length - 1]}.`;
        }
        startBlock('list-item', next.align, { listBullet: bullet });
      } else if (/^h[1-6]$/.test(tag)) {
        startBlock('heading', next.align, { keepWithNext: true });
      } else if (tag === 'p' || tag === 'div') {
        startBlock('paragraph', next.align);
      }
    } else {
      const parts = token.split('\n');
      parts.forEach((part, pIdx) => {
        if (pIdx > 0) flushBlock();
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

  const wrapperRe = /<div\b([^>]*doc-inline-img-wrap[^>]*)>[\s\S]*?<img\b([^>]*)>/gi;
  let wm;
  let imgIndex = 0;
  const imgBlocks = blocks.filter((b) => b.type === 'image');
  while ((wm = wrapperRe.exec(rawSegment)) !== null && imgIndex < imgBlocks.length) {
    const divAttrs = wm[1] || '';
    const alignM = divAttrs.match(/data-align\s*=\s*["'](left|center|right)["']/i);
    const widthM = divAttrs.match(/width\s*:\s*(\d+(?:\.\d+)?)%/i);
    if (alignM) imgBlocks[imgIndex].align = alignM[1].toLowerCase();
    if (widthM) imgBlocks[imgIndex].widthPct = Math.min(100, Math.max(20, parseFloat(widthM[1])));
    imgIndex++;
  }

  return blocks;
}

/**
 * Wrap a rich-run paragraph or text string into measured visual lines
 * matching pdf-lib TimesRoman glyph metrics.
 */
export function wrapRunsToLines(runs, maxWidthPt) {
  const wordTokens = [];
  for (const run of runs) {
    const safe = toWinAnsiSafe(run.text);
    const pieces = safe.split(/(\s+)/);
    for (const piece of pieces) {
      if (!piece) continue;
      wordTokens.push({
        text: piece,
        isSpace: /^\s+$/.test(piece),
        bold: Boolean(run.bold),
        italic: Boolean(run.italic),
        underline: Boolean(run.underline),
        sizePt: run.sizePt || 11.5
      });
    }
  }

  const lines = [];
  let currentLine = [];
  let currentW = 0;

  for (const tok of wordTokens) {
    const tokW = measureTextWidthPt(tok.text, tok.sizePt, tok.bold);
    if (tok.isSpace && currentLine.length === 0) continue;

    // Handle single extra-long unbreakable token cleanly by slicing characters
    if (!tok.isSpace && tokW > maxWidthPt && currentLine.length === 0) {
      let chunk = '';
      for (const ch of tok.text) {
        if (measureTextWidthPt(chunk + ch, tok.sizePt, tok.bold) > maxWidthPt && chunk) {
          lines.push([{ ...tok, text: chunk }]);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      if (chunk) {
        currentLine = [{ ...tok, text: chunk }];
        currentW = measureTextWidthPt(chunk, tok.sizePt, tok.bold);
      }
      continue;
    }

    if (currentW + tokW > maxWidthPt && currentLine.length > 0 && !tok.isSpace) {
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

  return lines;
}

export function wrapPlainTextToLines(text, maxWidthPt, sizePt = 11.5, bold = false) {
  return wrapRunsToLines([{ text: String(text || ''), bold, italic: false, underline: false, sizePt }], maxWidthPt).map((toks) =>
    toks.map((t) => t.text).join('')
  );
}

/**
 * Measure a table row cleanly for multi-page table pagination.
 */
function measureTableRow(row, colCount, colWidthPt) {
  const cellUsableW = Math.max(24, colWidthPt - 10);
  const padV = 6;
  const lineH = 14;
  let maxLines = 1;
  const wrappedCells = [];
  for (let c = 0; c < colCount; c++) {
    const cell = row.cells[c] || { text: '', isHeader: row.isHeaderRow };
    const lines = wrapPlainTextToLines(cell.text || '', cellUsableW, 9.8, Boolean(cell.isHeader || row.isHeaderRow));
    const safeLines = lines.length > 0 ? lines : [''];
    maxLines = Math.max(maxLines, safeLines.length);
    wrappedCells.push({
      lines: safeLines,
      isHeader: Boolean(cell.isHeader || row.isHeaderRow)
    });
  }
  const heightPt = maxLines * lineH + padV * 2;
  return {
    cells: wrappedCells,
    heightPt,
    isHeaderRow: Boolean(row.isHeaderRow)
  };
}

/**
 * Paginate the complete Event Report across dynamic A4 pages in exact section order:
 * 1. Event Report (wrapped key-value metadata + Brief Report)
 * 2. CSE-STIC Outcomes & Outcome Mapping
 * 3. Permission Letter
 * 4. Event Flyer
 * 5. Pictures of Event (omitted if 0 uploaded images; 2 per page; continuous Fig 1.1..1.N)
 * 6. Feedback Form (+ indivisible bottom signatures)
 */
export function paginateEventReport(reportData = {}, outcomeMapping = null, { imageDimensionsMap = {} } = {}) {
  const pages = [];
  const marginBottom = A4_PT.bottomReserve;
  const usableW = A4_PT.printableWidth;

  let currentPage = null;

  const startNewPage = (sectionKey, sectionTitle, { includeHeading = false, headingText = '' } = {}) => {
    currentPage = {
      pageNumber: pages.length + 1,
      sectionKey,
      sectionTitle,
      yCursor: A4_PT.contentTopY,
      items: []
    };
    pages.push(currentPage);

    if (includeHeading && headingText) {
      currentPage.items.push({
        type: 'section-heading',
        text: headingText,
        yTop: currentPage.yCursor,
        height: 28
      });
      currentPage.yCursor -= 28;
    }
    return currentPage;
  };

  const remainingH = () => (currentPage ? currentPage.yCursor - marginBottom : 0);

  /**
   * Append parsed rich HTML blocks + PDF attachments to the active section with automatic
   * orphan heading protection, repeating table column headers, and aspect-preserved images.
   */
  const flowRichContent = (html, pdfAttachments, { sectionKey, sectionTitle, sectionHeading }) => {
    const blocks = parseRichHtmlToBlocks(html);

    for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
      const block = blocks[bIdx];

      if (block.type === 'image') {
        const dims = imageDimensionsMap[block.src] || getDataUrlImageDimensions(block.src) || {
          width: block.natWidth || 1000,
          height: block.natHeight || 625
        };
        const targetW = usableW * ((block.widthPct || 72) / 100);
        const maxPageImgH = A4_PT.bodyHeight - 36;
        const sc = Math.min(targetW / Math.max(1, dims.width), maxPageImgH / Math.max(1, dims.height));
        const drawW = Math.max(24, dims.width * sc);
        const drawH = Math.max(24, dims.height * sc);

        if (remainingH() < drawH + 10) {
          startNewPage(sectionKey, sectionTitle);
        }

        let drawX = A4_PT.marginLeft + (usableW - drawW) / 2;
        if (block.align === 'left') drawX = A4_PT.marginLeft;
        else if (block.align === 'right') drawX = A4_PT.width - A4_PT.marginRight - drawW;

        currentPage.items.push({
          type: 'inline-image',
          src: block.src,
          align: block.align,
          x: drawX,
          yTop: currentPage.yCursor,
          width: drawW,
          height: drawH
        });
        currentPage.yCursor -= drawH + 14;
        continue;
      }

      if (block.type === 'table') {
        const colW = usableW / Math.max(1, block.colCount);
        const measuredHeaders = block.headerRows.map((hr) => measureTableRow(hr, block.colCount, colW));
        const measuredBodies = block.bodyRows.map((br) => measureTableRow(br, block.colCount, colW));
        const headerHeightSum = measuredHeaders.reduce((s, r) => s + r.heightPt, 0);

        let bodyIdx = 0;
        let isContinuation = false;

        // Edge case: table has header rows only
        if (measuredBodies.length === 0 && measuredHeaders.length > 0) {
          if (remainingH() < headerHeightSum + 12) {
            startNewPage(sectionKey, sectionTitle);
          }
          currentPage.items.push({
            type: 'table-chunk',
            colCount: block.colCount,
            colWidth: colW,
            headerRows: measuredHeaders,
            rows: [],
            yTop: currentPage.yCursor,
            height: headerHeightSum + 8
          });
          currentPage.yCursor -= headerHeightSum + 12;
          continue;
        }

        while (bodyIdx < measuredBodies.length) {
          const firstNeeded = headerHeightSum + measuredBodies[bodyIdx].heightPt;
          if (remainingH() < firstNeeded + 6) {
            startNewPage(sectionKey, sectionTitle);
            isContinuation = true;
          }

          const chunkRows = [];
          let chunkBodyH = 0;
          while (bodyIdx < measuredBodies.length) {
            const rowH = measuredBodies[bodyIdx].heightPt;
            if (headerHeightSum + chunkBodyH + rowH <= remainingH() - 6 || chunkRows.length === 0) {
              chunkRows.push(measuredBodies[bodyIdx]);
              chunkBodyH += rowH;
              bodyIdx += 1;
            } else {
              break;
            }
          }

          const totalChunkH = headerHeightSum + chunkBodyH;
          currentPage.items.push({
            type: 'table-chunk',
            colCount: block.colCount,
            colWidth: colW,
            headerRows: measuredHeaders,
            rows: chunkRows,
            isContinuation,
            yTop: currentPage.yCursor,
            height: totalChunkH
          });
          currentPage.yCursor -= totalChunkH + 12;

          if (bodyIdx < measuredBodies.length) {
            startNewPage(sectionKey, sectionTitle);
            isContinuation = true;
          }
        }
        continue;
      }

      // Text block (heading / paragraph / list-item)
      const indent = block.type === 'list-item' ? 18 : 0;
      const lineMaxW = usableW - indent;
      const baseSize = block.runs[0]?.sizePt || 11.5;
      const lineH = baseSize * 1.48;
      const lines = wrapRunsToLines(block.runs, lineMaxW);

      if (lines.length === 0) {
        if (remainingH() >= lineH * 0.65) {
          currentPage.yCursor -= lineH * 0.65;
        }
        continue;
      }

      // Orphan heading protection: never leave a heading alone without at least 1 next block line
      if (block.keepWithNext) {
        const minFollowSpace = lines.length * lineH + lineH * 2.2;
        if (remainingH() < minFollowSpace && currentPage.items.length > 0) {
          startNewPage(sectionKey, sectionTitle);
        }
      }

      let lineIdx = 0;
      while (lineIdx < lines.length) {
        if (remainingH() < lineH + 4) {
          startNewPage(sectionKey, sectionTitle);
        }
        const fitCount = Math.max(1, Math.floor((remainingH() - 4) / lineH));
        const take = lines.slice(lineIdx, lineIdx + fitCount);
        const chunkH = take.length * lineH;

        currentPage.items.push({
          type: 'rich-lines',
          blockType: block.type,
          align: block.align,
          indent,
          lineH,
          listBullet: lineIdx === 0 ? block.listBullet : null,
          lines: take,
          yTop: currentPage.yCursor,
          height: chunkH
        });

        currentPage.yCursor -= chunkH;
        lineIdx += take.length;
        if (lineIdx < lines.length) {
          startNewPage(sectionKey, sectionTitle);
        }
      }
      currentPage.yCursor -= 5;
    }

    // Render all pages of uploaded multipage PDF attachments cleanly in exact order
    const safePdfs = Array.isArray(pdfAttachments) ? pdfAttachments : [];
    for (const pdf of safePdfs) {
      const count = Math.max(1, Number(pdf?.pageCount) || pdf?.pageSizes?.length || 1);
      for (let pIdx = 0; pIdx < count; pIdx++) {
        // Put each uploaded PDF page on a crisp full printable A4 frame with repeated SRIT header
        const currentIsFreshEmpty =
          currentPage.items.length === 0 ||
          (currentPage.items.length === 1 && currentPage.items[0].type === 'section-heading');
        if (!currentIsFreshEmpty) {
          startNewPage(sectionKey, sectionTitle, {
            includeHeading: Boolean(sectionHeading),
            headingText: sectionHeading ? `${sectionHeading} (${pdf.name || 'Document'} · Page ${pIdx + 1}/${count})` : ''
          });
        }
        const availH = remainingH() - 6;
        const pageSize = (pdf.pageSizes && pdf.pageSizes[pIdx]) || { width: 595.28, height: 841.89 };
        const sc = Math.min(usableW / Math.max(1, pageSize.width), availH / Math.max(1, pageSize.height));
        const drawW = pageSize.width * sc;
        const drawH = pageSize.height * sc;
        currentPage.items.push({
          type: 'pdf-page',
          pdfId: pdf.id || pdf.name,
          name: pdf.name || 'Uploaded Document.pdf',
          dataUrl: pdf.dataUrl || '',
          pageIndex: pIdx,
          totalPdfPages: count,
          textExcerpt: (pdf.pageTexts && pdf.pageTexts[pIdx]) || '',
          x: A4_PT.marginLeft + (usableW - drawW) / 2,
          yTop: currentPage.yCursor,
          width: drawW,
          height: drawH
        });
        currentPage.yCursor -= drawH + 8;
      }
    }
  };

  // ==================== 1. EVENT REPORT (METADATA + BRIEF REPORT) ====================
  startNewPage('event-report', 'Event Report', { includeHeading: true, headingText: 'Event Report' });

  const formRows = [
    { label: 'Event Title', value: reportData.title || '', indent: 20, boldLabel: true },
    { label: '1.  Event Type', value: reportData.eventType || '' },
    { label: '2.  Date(s)', value: reportData.dates || '' },
    { label: '3.  Organized by', value: reportData.organizedBy || 'CSE-STIC, Department of CSE' },
    { label: '4.  Target Audience', value: reportData.targetAudience || '' },
    { label: '5.  Event Coordinator(s)', value: reportData.coordinators || '' },
    { label: '6.  Professional Bodies', value: reportData.professionalBodies || '' }
  ];

  const colonOffset = 158;
  const valOffset = 172;
  const valWidth = usableW - valOffset;

  for (const row of formRows) {
    const valLines = wrapPlainTextToLines(row.value || '', valWidth - 6, 11.5, false);
    const wrapped = valLines.length > 0 ? valLines : [''];
    const rowH = Math.max(27, wrapped.length * 16 + 11);

    if (remainingH() < rowH) {
      startNewPage('event-report', 'Event Report');
    }

    currentPage.items.push({
      type: 'meta-row',
      label: row.label,
      boldLabel: Boolean(row.boldLabel),
      indent: row.indent || 0,
      colonOffset,
      valOffset,
      valueLines: wrapped,
      yTop: currentPage.yCursor,
      height: rowH
    });
    currentPage.yCursor -= rowH;
  }

  // Keep "Brief Report on the Event" together with first content line
  currentPage.yCursor -= 10;
  if (remainingH() < 64) {
    startNewPage('event-report', 'Event Report');
  }
  currentPage.items.push({
    type: 'brief-heading',
    text: 'Brief Report on the Event',
    yTop: currentPage.yCursor,
    height: 22
  });
  currentPage.yCursor -= 22;

  flowRichContent(reportData.briefReportHtml || '', reportData.briefPdfs || [], {
    sectionKey: 'event-report',
    sectionTitle: 'Event Report'
  });

  // ==================== 2. CSE-STIC OUTCOMES & OUTCOME MAPPING ====================
  startNewPage('outcomes', 'CSE-STIC Outcomes', { includeHeading: true, headingText: 'CSE-STIC Outcomes' });

  const outcomes = Array.isArray(reportData.outcomes) && reportData.outcomes.length > 0
    ? reportData.outcomes
    : DEFAULT_STIC_OUTCOMES;

  for (const oText of outcomes) {
    const clean = String(oText || '').trim();
    if (!clean) continue;
    const lines = wrapRunsToLines(splitOutcomeBoldRuns(clean), usableW - 18);
    const lineH = 17.5;
    const blockH = lines.length * lineH + 7;
    if (remainingH() < blockH) {
      startNewPage('outcomes', 'CSE-STIC Outcomes', {
        includeHeading: true,
        headingText: 'CSE-STIC Outcomes (cont.)'
      });
    }
    currentPage.items.push({
      type: 'rich-lines',
      blockType: 'list-item',
      align: 'left',
      indent: 18,
      lineH,
      listBullet: '\u2022',
      lines,
      yTop: currentPage.yCursor,
      height: lines.length * lineH
    });
    currentPage.yCursor -= blockH;
  }

  // Place Outcome Mapping table directly below outcomes with clean spacing
  const mappingHeightNeeded = 165;
  currentPage.yCursor -= 14;
  if (remainingH() < mappingHeightNeeded) {
    startNewPage('outcomes', 'CSE-STIC Outcomes');
  }
  currentPage.items.push({
    type: 'outcome-mapping',
    outcomeMapping,
    yTop: currentPage.yCursor,
    height: mappingHeightNeeded
  });
  currentPage.yCursor -= mappingHeightNeeded;

  // ==================== 3. PERMISSION LETTER ====================
  startNewPage('permission', 'Permission Letter', { includeHeading: true, headingText: 'Permission Letter' });
  flowRichContent(reportData.permissionLetterHtml || '', reportData.permissionPdfs || [], {
    sectionKey: 'permission',
    sectionTitle: 'Permission Letter',
    sectionHeading: 'Permission Letter'
  });

  // ==================== 4. EVENT FLYER ====================
  startNewPage('flyer', 'Event Flyer', { includeHeading: true, headingText: 'Event Flyer' });
  flowRichContent(reportData.eventFlyerHtml || '', reportData.flyerPdfs || [], {
    sectionKey: 'flyer',
    sectionTitle: 'Event Flyer',
    sectionHeading: 'Event Flyer'
  });

  // ==================== 5. PICTURES OF EVENT (OMITTED IF 0 UPLOADED) ====================
  const validPictures = (Array.isArray(reportData.eventPictures) ? reportData.eventPictures : [])
    .filter((p) => p && typeof p.imageDataUrl === 'string' && p.imageDataUrl.trim().length > 0);

  if (validPictures.length > 0) {
    startNewPage('pictures', 'Pictures of Event', { includeHeading: true, headingText: 'Pictures of Event' });
    let picsOnCurrentPage = 0;

    for (let idx = 0; idx < validPictures.length; idx++) {
      const pic = validPictures[idx];
      const figLabel = `Fig 1.${idx + 1}`;
      const caption = typeof pic.caption === 'string' ? pic.caption.trim() : '';

      const dims = imageDimensionsMap[pic.imageDataUrl] || getDataUrlImageDimensions(pic.imageDataUrl) || {
        width: Number(pic.width) || 1200,
        height: Number(pic.height) || 800
      };

      const maxPicW = usableW - 12;
      // Compute generous aspect-preserving slot height so 2 pictures fit comfortably on 1 page
      const captionLines = caption ? wrapPlainTextToLines(caption, usableW - 24, 10.5, false) : [];
      const metaLabelH = 18 + (captionLines.length > 0 ? captionLines.length * 14 + 4 : 0) + 18;
      const maxTwoPerPagePicH = Math.floor((A4_PT.bodyHeight - 36 - metaLabelH * 2) / 2); // ~238pt max per pic for crisp 2-up layout
      const sc = Math.min(maxPicW / Math.max(1, dims.width), maxTwoPerPagePicH / Math.max(1, dims.height));
      const drawW = Math.max(36, dims.width * sc);
      const drawH = Math.max(36, dims.height * sc);
      const totalItemH = drawH + metaLabelH;

      if (picsOnCurrentPage >= 2 || remainingH() < totalItemH) {
        startNewPage('pictures', 'Pictures of Event', { includeHeading: true, headingText: 'Pictures of Event' });
        picsOnCurrentPage = 0;
      }

      currentPage.items.push({
        type: 'event-picture',
        figNumber: figLabel,
        caption,
        captionLines,
        src: pic.imageDataUrl,
        x: A4_PT.marginLeft + (usableW - drawW) / 2,
        yTop: currentPage.yCursor,
        imgWidth: drawW,
        imgHeight: drawH,
        height: totalItemH
      });

      currentPage.yCursor -= totalItemH;
      picsOnCurrentPage += 1;
    }
  }

  // ==================== 6. FEEDBACK FORM + INDIVISIBLE SIGNATURES ====================
  startNewPage('feedback', 'Feedback Form', { includeHeading: true, headingText: 'Feedback Form' });
  flowRichContent(reportData.feedbackFormHtml || '', reportData.feedbackPdfs || [], {
    sectionKey: 'feedback',
    sectionTitle: 'Feedback Form',
    sectionHeading: 'Feedback Form'
  });

  // Always keep Event Coordinator & Head of the Department signature block intact together at the end
  const sigHeightNeeded = 42;
  if (remainingH() < sigHeightNeeded) {
    startNewPage('feedback', 'Feedback Form');
  }
  currentPage.items.push({
    type: 'signatures',
    leftLabel: reportData.coordinatorSignature || 'Event Coordinator',
    rightLabel: reportData.hodSignature || 'Head of the Department',
    yBottom: marginBottom + 8,
    height: sigHeightNeeded
  });

  // Re-index total page numbers dynamically
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    p.pageNumber = idx + 1;
    p.totalPages = totalPages;
  });

  return { totalPages, pages };
}
