import React from 'react';
import { Sparkles, Layers } from 'lucide-react';

/**
 * Temporary comparison pill toggle switching cleanly between Original UI and Apple-inspired Liquid Glass UI.
 */
export default function UiStyleSwitch({ uiStyle = 'liquid', onToggleUiStyle, compact = false }) {
  const isLiquid = uiStyle === 'liquid';

  return (
    <div
      className={`ui-style-switch ${compact ? 'is-compact' : ''}`}
      role="group"
      aria-label="Interface visual theme comparison"
    >
      <button
        type="button"
        className={`ui-style-option ${!isLiquid ? 'active' : ''}`}
        onClick={() => isLiquid && onToggleUiStyle?.('original')}
        title="Switch to Original Clean Enterprise UI"
      >
        <Layers size={13} />
        <span>{compact ? 'Orig' : 'Original'}</span>
      </button>
      <button
        type="button"
        className={`ui-style-option ${isLiquid ? 'active' : ''}`}
        onClick={() => !isLiquid && onToggleUiStyle?.('liquid')}
        title="Switch to Apple-inspired Liquid Glass UI"
      >
        <Sparkles size={13} />
        <span>{compact ? 'Glass' : 'Liquid Glass'}</span>
      </button>
    </div>
  );
}
