export const OUTCOME_ROWS = ['CO1', 'CO2', 'CO3', 'CO4'];

export const OUTCOME_COLUMNS = [
  'PO1', 'PO2', 'PO3', 'PO4', 'PO5', 'PO6',
  'PO7', 'PO8', 'PO9', 'PO10', 'PO11', 'PO12',
  'PSO1', 'PSO2', 'PSO3'
];

const VALID_COL_INDEX = new Map(OUTCOME_COLUMNS.map((c, idx) => [c, idx]));

/**
 * Create a fresh empty CO -> PO/PSO mapping object (all 60 cells unselected).
 */
export function createEmptyOutcomeMapping() {
  return {
    CO1: [],
    CO2: [],
    CO3: [],
    CO4: []
  };
}

/**
 * Normalize raw/JSON/partial mapping data into canonical column-ordered arrays.
 */
export function normalizeOutcomeMapping(raw) {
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

export function countSelectedMappings(mapping) {
  const norm = normalizeOutcomeMapping(mapping);
  return OUTCOME_ROWS.reduce((acc, row) => acc + norm[row].length, 0);
}

/**
 * Build concise academic summary lines matching:
 * CO1 → PO5, PO7
 */
export function formatOutcomeMappingLines(mapping, { includeEmpty = false } = {}) {
  const norm = normalizeOutcomeMapping(mapping);
  return OUTCOME_ROWS
    .map((row) => {
      const cols = norm[row];
      if (!cols.length && !includeEmpty) return null;
      return `${row} → ${cols.length ? cols.join(', ') : 'None'}`;
    })
    .filter(Boolean);
}

export function formatOutcomeMappingSummary(mapping) {
  return formatOutcomeMappingLines(mapping, { includeEmpty: false }).join('\n');
}
