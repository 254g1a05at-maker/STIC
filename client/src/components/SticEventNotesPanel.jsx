import React, { useEffect, useRef } from 'react';
import {
  Bot,
  Save,
  Sparkles,
  Check,
  Loader2,
  RotateCcw,
  Undo2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  CheckCircle2
} from 'lucide-react';

export const BRIEF_PROGRESS_STEPS = [
  { key: 'read_template', label: 'Reading template information' },
  { key: 'retrieve_notes', label: 'Retrieving saved event notes' },
  { key: 'analyze_photos', label: 'Analyzing uploaded photographs' },
  { key: 'extract_docs', label: 'Extracting document information' },
  { key: 'generate_report', label: 'Generating professional brief report' },
  { key: 'insert_report', label: 'Inserting report into template' }
];

/**
 * Right-side Liquid Glass typing & AI control panel ("STIC AI – Event Notes").
 * Collapses into an interactive drawer on smaller screens / mobile,
 * and is strictly excluded (.no-print) from printed/downloaded PDF & Word reports.
 */
export default function SticEventNotesPanel({
  notes,
  onNotesChange,
  onSaveNotes,
  savingNotes = false,
  saveStatusMsg = '',
  lastSavedAt = null,
  onRequestGenerate,
  onConfirmReplace,
  onCancelReplace,
  showReplaceConfirm = false,
  generating = false,
  progressState = {},
  onRegenerate,
  onUndo,
  canUndo = false,
  hasGeneratedOnce = false,
  lastWordCount = 0,
  conflicts = [],
  errorMsg = '',
  isMobileDrawerOpen = false,
  onToggleMobileDrawer
}) {
  const textareaRef = useRef(null);

  // Smooth auto-expand height when user types or pastes long notes
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(340, Math.max(138, el.scrollHeight))}px`;
  }, [notes]);

  const formatLastSaved = (iso) => {
    if (!iso) return '';
    try {
      const dt = new Date(iso);
      return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      return String(iso);
    }
  };

  const completedCount = BRIEF_PROGRESS_STEPS.filter((s) => progressState[s.key] === 'done').length;
  const showProgressList = generating || completedCount > 0;

  return (
    <aside
      className={`stic-notes-panel no-print ${isMobileDrawerOpen ? 'is-mobile-open' : ''}`}
      data-testid="stic-event-notes-panel"
      aria-label="STIC AI – Event Notes"
    >
      {/* Mobile Drawer Toggle Header */}
      <button
        type="button"
        className="stic-notes-mobile-toggle"
        onClick={onToggleMobileDrawer}
        data-testid="mobile-notes-drawer-toggle"
      >
        <span className="stic-notes-head-title">
          <Bot size={16} color="#ea580c" />
          <span>STIC AI – Event Notes</span>
        </span>
        {isMobileDrawerOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>

      <div className="stic-notes-body-wrap">
        {/* Desktop Panel Header */}
        <div className="stic-notes-header">
          <div className="stic-notes-head-title">
            <span className="stic-notes-icon-badge">
              <Bot size={16} color="#ffffff" />
            </span>
            <div>
              <h3>STIC AI &ndash; Event Notes</h3>
              <span>English &middot; Telugu &middot; Tenglish supported</span>
            </div>
          </div>
        </div>

        {/* Multilingual Expandable Event Notes Box */}
        <div className="stic-notes-input-wrap">
          <textarea
            ref={textareaRef}
            className="stic-notes-textarea"
            dir="auto"
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
            placeholder="Enter event details, activities, highlights, achievements or any additional information here..."
            data-testid="stic-event-notes-textarea"
            aria-label="STIC AI Event Notes"
          />
          <div className="stic-notes-meta-row">
            <span>{notes.trim() ? `${notes.trim().split(/\s+/).length} words` : 'Empty notes'}</span>
            {lastSavedAt && (
              <span className="stic-notes-last-saved" data-testid="stic-notes-last-saved">
                <Clock size={11} />
                <span>Saved {formatLastSaved(lastSavedAt)}</span>
              </span>
            )}
          </div>
        </div>

        {/* Primary Actions: Save to STIC AI + Generate Brief Report */}
        <div className="stic-notes-actions-stack">
          <button
            type="button"
            className="btn btn-outline stic-notes-save-btn"
            onClick={onSaveNotes}
            disabled={savingNotes}
            data-testid="save-ai-notes-btn"
          >
            {savingNotes ? <Loader2 size={15} className="spin" /> : <Save size={15} />}
            <span>{savingNotes ? 'Saving to STIC AI...' : 'Save to STIC AI'}</span>
          </button>

          {saveStatusMsg && (
            <div className="stic-notes-save-confirm" data-testid="save-ai-notes-confirm">
              <CheckCircle2 size={13} />
              <span>{saveStatusMsg}</span>
            </div>
          )}

          <button
            type="button"
            className="btn btn-primary stic-notes-gen-btn"
            onClick={onRequestGenerate}
            disabled={generating}
            data-testid="generate-brief-report-btn"
          >
            {generating ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
            <span>{generating ? 'Generating Brief Report...' : 'Generate Brief Report'}</span>
          </button>

          {(hasGeneratedOnce || canUndo) && !generating && (
            <div className="stic-notes-secondary-row">
              {hasGeneratedOnce && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={onRegenerate}
                  data-testid="regenerate-brief-report-btn"
                >
                  <RotateCcw size={13} />
                  <span>Regenerate</span>
                </button>
              )}
              {canUndo && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={onUndo}
                  data-testid="undo-brief-report-btn"
                >
                  <Undo2 size={13} />
                  <span>Undo</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Replace Confirmation Dialog when manual Brief Report already exists */}
        {showReplaceConfirm && (
          <div className="stic-notes-confirm-box" data-testid="replace-brief-confirm-box">
            <p>
              An existing manually written <strong>Brief Report on the Event</strong> was found. Replace it with AI-generated content?
            </p>
            <div className="stic-notes-confirm-btns">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={onConfirmReplace}
                data-testid="confirm-replace-brief-btn"
              >
                Replace Brief Report
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={onCancelReplace}
                data-testid="cancel-replace-brief-btn"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Real-Time Backend-Verified Progress Checklist */}
        {showProgressList && (
          <div className="stic-notes-progress-card" data-testid="ai-brief-progress-list">
            <div className="stic-notes-progress-head">
              <span>AI Generation Pipeline</span>
              {lastWordCount > 0 && !generating && (
                <span className="stic-notes-wc-badge">{lastWordCount} words</span>
              )}
            </div>
            <ul className="stic-notes-steps-ul">
              {BRIEF_PROGRESS_STEPS.map((step) => {
                const st = progressState[step.key];
                return (
                  <li key={step.key} className={`stic-step-item ${st || 'pending'}`} data-step-key={step.key} data-step-status={st || 'pending'}>
                    <span className="stic-step-icon">
                      {st === 'done' ? <Check size={12} strokeWidth={3} /> : st === 'active' ? <Loader2 size={12} className="spin" /> : <span className="stic-step-dot" />}
                    </span>
                    <span className="stic-step-label">{step.label}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Flagged Conflicts Review Box */}
        {Array.isArray(conflicts) && conflicts.length > 0 && (
          <div className="stic-notes-conflict-box" data-testid="ai-brief-conflicts-box">
            <div className="stic-conflict-head">
              <AlertTriangle size={14} color="#b45309" />
              <strong>Conflicting Details Flagged for Review</strong>
            </div>
            <ul>
              {conflicts.map((c, idx) => (
                <li key={`conf-${idx}`}>{c}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Real AI / Upload Error Display */}
        {errorMsg && (
          <div className="stic-notes-error-box" data-testid="ai-brief-error-box">
            <AlertTriangle size={14} color="#dc2626" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>
    </aside>
  );
}
