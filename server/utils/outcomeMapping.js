const { rgb } = require('pdf-lib');

const OUTCOME_ROWS = ['CO1', 'CO2', 'CO3', 'CO4'];
const OUTCOME_COLUMNS = [
  'PO1', 'PO2', 'PO3', 'PO4', 'PO5', 'PO6',
  'PO7', 'PO8', 'PO9', 'PO10', 'PO11', 'PO12',
  'PSO1', 'PSO2', 'PSO3'
];

const VALID_COL_INDEX = new Map(OUTCOME_COLUMNS.map((c, idx) => [c, idx]));

function createEmptyOutcomeMapping() {
  return { CO1: [], CO2: [], CO3: [], CO4: [] };
}

function normalizeOutcomeMapping(raw) {
  let source = raw;
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source);
    } catch {
      source = null;
    }
  }
  const clean = createEmptyOutcomeMapping();
  if (!source || typeof source !== 'object') return clean;

  OUTCOME_ROWS.forEach((row) => {
    const arr = Array.isArray(source[row]) ? source[row] : [];
    const seen = new Set();
    arr.forEach((col) => {
      const key = String(col || '').trim().toUpperCase();
      if (VALID_COL_INDEX.has(key)) seen.add(key);
    });
    clean[row] = Array.from(seen).sort(
      (a, b) => VALID_COL_INDEX.get(a) - VALID_COL_INDEX.get(b)
    );
  });

  return clean;
}

function countOutcomeSelections(mapping) {
  const norm = normalizeOutcomeMapping(mapping);
  return OUTCOME_ROWS.reduce((sum, r) => sum + norm[r].length, 0);
}

function formatOutcomeMappingLines(mapping, { includeEmpty = false } = {}) {
  const norm = normalizeOutcomeMapping(mapping);
  return OUTCOME_ROWS
    .map((row) => {
      const cols = norm[row];
      if (!cols.length && !includeEmpty) return null;
      return `${row} → ${cols.length ? cols.join(', ') : 'None'}`;
    })
    .filter(Boolean);
}

/**
 * Build a native editable OOXML Word (<w:tbl>) block matching the CO1-CO4 x PO1-PSO3 grid.
 * Unselected cells remain strictly blank; selected cells display a bold emerald tick.
 */
function buildDocxOutcomeMappingTableXml(rawMapping) {
  const mapping = normalizeOutcomeMapping(rawMapping);

  // Printable A4 width inside 1440dxa margins = 11906 - 2880 = 9026 dxa
  const firstColW = 776;
  const colW = 550; // 15 * 550 + 776 = 9026 dxa

  const borderXml = `
    <w:top w:val="single" w:sz="6" w:space="0" w:color="334155"/>
    <w:left w:val="single" w:sz="6" w:space="0" w:color="334155"/>
    <w:bottom w:val="single" w:sz="6" w:space="0" w:color="334155"/>
    <w:right w:val="single" w:sz="6" w:space="0" w:color="334155"/>
  `;

  const gridColsXml = [
    `<w:gridCol w:w="${firstColW}"/>`,
    ...OUTCOME_COLUMNS.map(() => `<w:gridCol w:w="${colW}"/>`)
  ].join('');

  const buildHeaderCell = (label, width) => `
    <w:tc>
      <w:tcPr>
        <w:tcW w:w="${width}" w:type="dxa"/>
        <w:tcBorders>${borderXml}</w:tcBorders>
        <w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>
        <w:vAlign w:val="center"/>
      </w:tcPr>
      <w:p>
        <w:pPr><w:jc w:val="center"/><w:spacing w:before="40" w:after="40"/></w:pPr>
        ${label ? `<w:r><w:rPr><w:b/><w:color w:val="0F172A"/><w:sz w:val="16"/></w:rPr><w:t>${label}</w:t></w:r>` : ''}
      </w:p>
    </w:tc>
  `;

  const buildDataCell = (isSelected) => `
    <w:tc>
      <w:tcPr>
        <w:tcW w:w="${colW}" w:type="dxa"/>
        <w:tcBorders>${borderXml}</w:tcBorders>
        ${isSelected ? '<w:shd w:val="clear" w:color="auto" w:fill="ECFDF5"/>' : ''}
        <w:vAlign w:val="center"/>
      </w:tcPr>
      <w:p>
        <w:pPr><w:jc w:val="center"/><w:spacing w:before="40" w:after="40"/></w:pPr>
        ${isSelected ? '<w:r><w:rPr><w:b/><w:color w:val="059669"/><w:sz w:val="20"/></w:rPr><w:t>&#x2713;</w:t></w:r>' : ''}
      </w:p>
    </w:tc>
  `;

  const headerRowXml = `
    <w:tr>
      <w:trPr><w:trHeight w:val="420" w:hRule="atLeast"/><w:tblHeader/></w:trPr>
      ${buildHeaderCell('', firstColW)}
      ${OUTCOME_COLUMNS.map((c) => buildHeaderCell(c, colW)).join('')}
    </w:tr>
  `;

  const dataRowsXml = OUTCOME_ROWS.map((row) => {
    const selectedSet = new Set(mapping[row] || []);
    return `
      <w:tr>
        <w:trPr><w:trHeight w:val="420" w:hRule="atLeast"/><w:cantSplit/></w:trPr>
        ${buildHeaderCell(row, firstColW)}
        ${OUTCOME_COLUMNS.map((col) => buildDataCell(selectedSet.has(col))).join('')}
      </w:tr>
    `;
  }).join('');

  return `
    <w:p>
      <w:pPr><w:spacing w:before="220" w:after="100"/><w:keepNext/></w:pPr>
      <w:r><w:rPr><w:b/><w:color w:val="0F172A"/><w:sz w:val="24"/></w:rPr><w:t>Outcome Mapping</w:t></w:r>
    </w:p>
    <w:tbl>
      <w:tblPr>
        <w:tblW w:w="9026" w:type="dxa"/>
        <w:tblBorders>
          <w:top w:val="single" w:sz="8" w:space="0" w:color="334155"/>
          <w:left w:val="single" w:sz="8" w:space="0" w:color="334155"/>
          <w:bottom w:val="single" w:sz="8" w:space="0" w:color="334155"/>
          <w:right w:val="single" w:sz="8" w:space="0" w:color="334155"/>
          <w:insideH w:val="single" w:sz="6" w:space="0" w:color="334155"/>
          <w:insideV w:val="single" w:sz="6" w:space="0" w:color="334155"/>
        </w:tblBorders>
        <w:tblLayout w:type="fixed"/>
      </w:tblPr>
      <w:tblGrid>${gridColsXml}</w:tblGrid>
      ${headerRowXml}
      ${dataRowsXml}
    </w:tbl>
    <w:p><w:pPr><w:spacing w:after="100"/></w:pPr><w:r><w:t></w:t></w:r></w:p>
  `;
}

/**
 * Draw crisp bordered Outcome Mapping vector table onto a pdf-lib PDFDocument.
 * Draws checkmarks with two crisp vector line segments so StandardFonts WinAnsi encoding never fails.
 */
function drawPdfOutcomeMappingTable(pdfDoc, currentPage, startY, { mapping: rawMapping, fontBold, margin, pageWidth, pageHeight }) {
  const mapping = normalizeOutcomeMapping(rawMapping);
  const tableWidth = pageWidth - margin * 2;
  const firstColW = 42;
  const colW = (tableWidth - firstColW) / OUTCOME_COLUMNS.length;
  const rowH = 26;
  const totalHeight = 28 + rowH * (OUTCOME_ROWS.length + 1);

  let page = currentPage;
  let y = startY;

  if (y - totalHeight < margin) {
    page = pdfDoc.addPage([pageWidth, pageHeight]);
    y = pageHeight - margin;
  }

  // Heading: "Outcome Mapping" + subtle horizontal rule matching reference layout
  page.drawText('Outcome Mapping', {
    x: margin,
    y: y - 12,
    size: 12.5,
    font: fontBold,
    color: rgb(0.06, 0.09, 0.16)
  });
  page.drawLine({
    start: { x: margin + 114, y: y - 8 },
    end: { x: margin + tableWidth, y: y - 8 },
    thickness: 0.7,
    color: rgb(0.8, 0.84, 0.89)
  });

  y -= 24;

  const borderColor = rgb(0.22, 0.27, 0.35);
  const headerFill = rgb(0.95, 0.96, 0.98);
  const selectedFill = rgb(0.92, 0.99, 0.96);
  const headerTextColor = rgb(0.06, 0.09, 0.16);
  const tickColor = rgb(0.02, 0.59, 0.41);

  const drawCenteredBold = (text, cellX, cellBottomY, cellW, cellH, fontSize) => {
    if (!text) return;
    const textW = fontBold.widthOfTextAtSize(text, fontSize);
    page.drawText(text, {
      x: cellX + Math.max(2, (cellW - textW) / 2),
      y: cellBottomY + (cellH - fontSize * 0.72) / 2,
      size: fontSize,
      font: fontBold,
      color: headerTextColor
    });
  };

  // Header row (Row 0)
  const headerBottomY = y - rowH;
  page.drawRectangle({
    x: margin,
    y: headerBottomY,
    width: firstColW,
    height: rowH,
    color: headerFill,
    borderColor,
    borderWidth: 0.8
  });

  OUTCOME_COLUMNS.forEach((col, cIdx) => {
    const cx = margin + firstColW + cIdx * colW;
    page.drawRectangle({
      x: cx,
      y: headerBottomY,
      width: colW,
      height: rowH,
      color: headerFill,
      borderColor,
      borderWidth: 0.8
    });
    const fSize = col.length >= 4 ? 7.2 : 8;
    drawCenteredBold(col, cx, headerBottomY, colW, rowH, fSize);
  });

  // CO1-CO4 rows
  OUTCOME_ROWS.forEach((rowLabel, rIdx) => {
    const rowBottomY = y - rowH * (rIdx + 2);
    const selectedSet = new Set(mapping[rowLabel] || []);

    // Row header cell
    page.drawRectangle({
      x: margin,
      y: rowBottomY,
      width: firstColW,
      height: rowH,
      color: headerFill,
      borderColor,
      borderWidth: 0.8
    });
    drawCenteredBold(rowLabel, margin, rowBottomY, firstColW, rowH, 8.5);

    // 15 mapping cells
    OUTCOME_COLUMNS.forEach((colLabel, cIdx) => {
      const cx = margin + firstColW + cIdx * colW;
      const isSelected = selectedSet.has(colLabel);
      page.drawRectangle({
        x: cx,
        y: rowBottomY,
        width: colW,
        height: rowH,
        color: isSelected ? selectedFill : undefined,
        borderColor,
        borderWidth: 0.8
      });

      if (isSelected) {
        const midX = cx + colW / 2;
        const midY = rowBottomY + rowH / 2;
        // Vector checkmark (✓)
        page.drawLine({
          start: { x: midX - 4.5, y: midY - 0.5 },
          end: { x: midX - 1.2, y: midY - 3.8 },
          thickness: 1.6,
          color: tickColor
        });
        page.drawLine({
          start: { x: midX - 1.2, y: midY - 3.8 },
          end: { x: midX + 4.8, y: midY + 4.2 },
          thickness: 1.6,
          color: tickColor
        });
      }
    });
  });

  return {
    page,
    y: y - rowH * (OUTCOME_ROWS.length + 1) - 14
  };
}

module.exports = {
  OUTCOME_ROWS,
  OUTCOME_COLUMNS,
  createEmptyOutcomeMapping,
  normalizeOutcomeMapping,
  countOutcomeSelections,
  formatOutcomeMappingLines,
  buildDocxOutcomeMappingTableXml,
  drawPdfOutcomeMappingTable
};
