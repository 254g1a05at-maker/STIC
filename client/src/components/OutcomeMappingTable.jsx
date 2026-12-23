import React from 'react';
import { RotateCcw, Check } from 'lucide-react';
import {
  OUTCOME_ROWS,
  OUTCOME_COLUMNS,
  normalizeOutcomeMapping,
  countSelectedMappings
} from '../utils/outcomeMapping';

/**
 * Interactive CO-PO / PSO Outcome Mapping matrix (4 x 15 = 60 selectable cells).
 */
export default function OutcomeMappingTable({
  value,
  onChange,
  readOnly = false,
  compact = false,
  title = 'Outcome Mapping'
}) {
  const mapping = normalizeOutcomeMapping(value);
  const selectedCount = countSelectedMappings(mapping);

  const handleToggleCell = (rowKey, colKey) => {
    if (readOnly || typeof onChange !== 'function') return;
    const currentRow = mapping[rowKey] || [];
    const exists = currentRow.includes(colKey);
    const nextRow = exists
      ? currentRow.filter((c) => c !== colKey)
      : [...currentRow, colKey];

    const next = normalizeOutcomeMapping({
      ...mapping,
      [rowKey]: nextRow
    });
    onChange(next);
  };

  const handleClearAll = () => {
    if (readOnly || typeof onChange !== 'function' || selectedCount === 0) return;
    onChange(normalizeOutcomeMapping(null));
  };

  return (
    <div className={`outcome-mapping-panel ${compact ? 'is-compact' : ''} ${readOnly ? 'is-readonly' : ''}`}>
      <div className="outcome-mapping-header">
        <div className="outcome-mapping-title-wrap">
          <h4 className="outcome-mapping-title">{title}</h4>
          <div className="outcome-mapping-rule" aria-hidden="true" />
        </div>

        <div className="outcome-mapping-actions">
          <span
            className={`outcome-count-pill ${selectedCount > 0 ? 'has-selections' : ''}`}
            data-testid="outcome-selected-count"
          >
            {selectedCount} / 60 selected
          </span>
          {!readOnly && (
            <button
              type="button"
              className="btn btn-outline btn-sm outcome-clear-btn"
              onClick={handleClearAll}
              disabled={selectedCount === 0}
              title="Clear all selected Outcome Mapping cells"
            >
              <RotateCcw size={13} />
              <span>Clear All</span>
            </button>
          )}
        </div>
      </div>

      <div className="outcome-table-scroll">
        <table className="outcome-mapping-table" role="grid" aria-label="Course Outcome to Program Outcome Mapping">
          <thead>
            <tr>
              <th scope="col" className="outcome-corner-cell" aria-label="Course Outcomes" />
              {OUTCOME_COLUMNS.map((col) => (
                <th key={col} scope="col" className="outcome-col-header">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {OUTCOME_ROWS.map((row) => {
              const rowCols = mapping[row] || [];
              return (
                <tr key={row}>
                  <th scope="row" className="outcome-row-header">
                    {row}
                  </th>
                  {OUTCOME_COLUMNS.map((col) => {
                    const isSelected = rowCols.includes(col);
                    return (
                      <td
                        key={`${row}-${col}`}
                        className={`outcome-cell-td ${isSelected ? 'is-selected' : ''}`}
                      >
                        {readOnly ? (
                          <div
                            className={`outcome-cell-static ${isSelected ? 'is-selected' : ''}`}
                            aria-label={`${row} ${col} ${isSelected ? 'mapped' : 'unmapped'}`}
                          >
                            {isSelected && (
                              <span className="outcome-tick" aria-hidden="true">
                                <Check size={compact ? 14 : 16} strokeWidth={2.8} />
                              </span>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            className={`outcome-cell-btn ${isSelected ? 'is-selected' : ''}`}
                            onClick={() => handleToggleCell(row, col)}
                            aria-pressed={isSelected}
                            aria-label={`Map ${row} to ${col}`}
                            data-cell={`${row}-${col}`}
                          >
                            {isSelected && (
                              <span className="outcome-tick" aria-hidden="true">
                                <Check size={compact ? 14 : 16} strokeWidth={2.8} />
                              </span>
                            )}
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
