import React, { useEffect, useRef, useState } from 'react';
import {
  Undo2,
  Redo2,
  Scissors,
  Copy,
  ClipboardPaste,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ImagePlus,
  ZoomIn,
  ZoomOut,
  Save,
  Eye,
  Sparkles,
  FileDown,
  FileText,
  FilePlus2,
  FolderUp,
  Bot,
  Plus,
  X,
  ArrowUp,
  Loader2,
  Printer,
  Trash2,
  CheckCircle2,
  Maximize2,
  Minimize2
} from 'lucide-react';
import { api } from '../api';
import RichA4EditorBlock from './RichA4EditorBlock';
import OutcomeMappingTable from './OutcomeMappingTable';
import {
  OUTCOME_HIGHLIGHT_PHRASES,
  createDefaultEventReportData,
  normalizeEventReportData,
  normalizeImageFileToDataUrl
} from '../utils/eventReportTemplateDefaults';
import {
  createEmptyOutcomeMapping,
  normalizeOutcomeMapping,
  countSelectedMappings
} from '../utils/outcomeMapping';

const ZOOM_STEPS = [0.55, 0.7, 0.85, 1.0, 1.15, 1.25];

function renderOutcomeBoldReact(text) {
  const str = String(text || '');
  for (const phrase of OUTCOME_HIGHLIGHT_PHRASES) {
    const idx = str.toLowerCase().indexOf(phrase.toLowerCase());
    if (idx !== -1) {
      return (
        <>
          {str.slice(0, idx)}
          <strong>{str.slice(idx, idx + phrase.length)}</strong>
          {str.slice(idx + phrase.length)}
        </>
      );
    }
  }
  return str;
}

function SritMasterHeader() {
  return (
    <div className="a4-master-header">
      <div className="a4-srit-masthead">
        <img src="/srit_logo_exact_light.png" alt="SRIT Crest Logo" className="a4-srit-crest-logo" />
        <div className="a4-srit-title-stack">
          <div className="a4-srit-college-name">Srinivasa Ramanujan</div>
          <div className="a4-srit-college-subname">Institute of Technology</div>
          <div className="a4-srit-sub-auto">
            AUTONOMOUS<span className="is-sep">|</span>NBA<span className="is-sep">|</span>NAAC &ldquo;A&rdquo; GRADE
          </div>
        </div>
      </div>
      <div className="a4-club-subline">
        <span className="a4-club-code">CSE-STIC</span>
        <span className="a4-club-pipe">|</span>
        <span className="a4-club-full">Sustainable Technology &amp; Innovation Club</span>
      </div>
      <div className="a4-header-rule" />
    </div>
  );
}

export default function EventReportTemplateEditor({
  allPrograms = [],
  outcomeMapping,
  onOutcomeMappingChange,
  showToast,
  onSavedToProgramDocs
}) {
  const [reportData, setReportData] = useState(() => createDefaultEventReportData());
  const [syncVersion, setSyncVersion] = useState(0);
  const [selectedProgramId, setSelectedProgramId] = useState('');
  const [activeDraftId, setActiveDraftId] = useState(null);
  const [drafts, setDrafts] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState('Ready');

  // Toolbar, Zoom & Page Navigation state (default 100% — no transform jitter)
  const [zoom, setZoom] = useState(1.0);
  const [activePageNav, setActivePageNav] = useState(1);
  const [pageViewMode, setPageViewMode] = useState('all'); // 'all' | 'single'
  const [isExpanded, setIsExpanded] = useState(false);
  const [fontSizePt, setFontSizePt] = useState('11.5pt');
  const [savingDraft, setSavingDraft] = useState(false);
  const [exportingFormat, setExportingFormat] = useState('');
  const [lastExportResult, setLastExportResult] = useState(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [savingToDocs, setSavingToDocs] = useState(false);

  // Stic AI Template Assistant (inline collapsible bar)
  const [showAiAssist, setShowAiAssist] = useState(false);
  const [aiNotes, setAiNotes] = useState('');
  const [aiAssistFiles, setAiAssistFiles] = useState([]);
  const [aiFilling, setAiFilling] = useState(false);
  const [aiNoteBanner, setAiNoteBanner] = useState('');

  // DOM references
  const activeEditorRef = useRef(null);
  const cursorImgInputRef = useRef(null);
  const aiAssistImgInputRef = useRef(null);
  const pictureSlotInputRef = useRef(null);
  const activePictureSlotIdxRef = useRef(0);
  const workspaceRef = useRef(null);
  const pageRefs = {
    1: useRef(null),
    2: useRef(null),
    3: useRef(null),
    4: useRef(null),
    5: useRef(null),
    6: useRef(null)
  };
  const autoSaveTimerRef = useRef(null);
  const [dragPictureIdx, setDragPictureIdx] = useState(null);

  const normalizedMapping = normalizeOutcomeMapping(outcomeMapping);
  const mappingSelectedCount = countSelectedMappings(normalizedMapping);

  const loadDrafts = async () => {
    try {
      const res = await api.getDocumentDrafts();
      const templateDrafts = (res?.data || []).filter(
        (d) => d.category === 'Event Report Template' || Boolean(d.report_data)
      );
      setDrafts(templateDrafts);
    } catch {
      setDrafts([]);
    }
  };

  useEffect(() => {
    loadDrafts();
    document.documentElement.setAttribute('data-static-backdrop', 'true');
    return () => {
      document.documentElement.removeAttribute('data-static-backdrop');
    };
  }, []);

  useEffect(() => {
    if (isExpanded) {
      document.documentElement.setAttribute('data-template-expanded', 'true');
    } else {
      document.documentElement.removeAttribute('data-template-expanded');
    }
    return () => {
      document.documentElement.removeAttribute('data-template-expanded');
    };
  }, [isExpanded]);

  const updateField = (field, val) => {
    setReportData((prev) => ({ ...prev, [field]: val }));
    setDirty(true);
    setAutoSaveState('Unsaved changes');
  };

  const updateOutcomeLine = (idx, val) => {
    setReportData((prev) => {
      const next = [...(prev.outcomes || [])];
      next[idx] = val;
      return { ...prev, outcomes: next };
    });
    setDirty(true);
    setAutoSaveState('Unsaved changes');
  };

  // Two-way Outcome Mapping change marks draft dirty
  const handleTemplateOutcomeChange = (nextMap) => {
    if (typeof onOutcomeMappingChange === 'function') {
      onOutcomeMappingChange(normalizeOutcomeMapping(nextMap));
    }
    setDirty(true);
    setAutoSaveState('Unsaved changes');
  };

  const persistDraft = async ({ silent = false } = {}) => {
    const payload = {
      program_id: selectedProgramId && selectedProgramId !== '__general__' ? Number(selectedProgramId) : null,
      title: reportData.title?.trim() || 'Untitled Event Report',
      category: 'Event Report Template',
      output_format: 'pdf',
      matter: reportData.briefReportHtml || '',
      outcome_mapping: normalizedMapping,
      report_data: reportData,
      generated_result: lastExportResult
    };
    try {
      setSavingDraft(true);
      setAutoSaveState('Saving...');
      if (activeDraftId) {
        const res = await api.updateDocumentDraft(activeDraftId, payload);
        if (res?.data?.id) setActiveDraftId(res.data.id);
      } else {
        const res = await api.createDocumentDraft(payload);
        if (res?.data?.id) setActiveDraftId(res.data.id);
      }
      setDirty(false);
      setAutoSaveState('Auto-saved');
      await loadDrafts();
      if (!silent && showToast) {
        showToast('success', 'Draft Saved', '6-page Event Report Template draft & Outcome Mapping saved.');
      }
    } catch (err) {
      setAutoSaveState('Save error');
      if (!silent && showToast) showToast('error', 'Save Failed', err.message);
    } finally {
      setSavingDraft(false);
    }
  };

  // Debounced auto-save when edited
  useEffect(() => {
    if (!dirty) return;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      persistDraft({ silent: true });
    }, 2400);
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [dirty, reportData, normalizedMapping]);

  const handleResetBlankTemplate = () => {
    setActiveDraftId(null);
    setSelectedProgramId('');
    setReportData(createDefaultEventReportData());
    setSyncVersion((v) => v + 1);
    setLastExportResult(null);
    setAiNoteBanner('');
    setDirty(false);
    setAutoSaveState('Ready');
    if (typeof onOutcomeMappingChange === 'function') {
      onOutcomeMappingChange(createEmptyOutcomeMapping());
    }
    if (showToast) showToast('info', 'Fresh Master Template', 'Reset all 6 pages and cleared Outcome Mapping.');
  };

  const handleLoadDraft = (draft) => {
    if (!draft) return;
    const restored = draft.report_data
      ? normalizeEventReportData(draft.report_data)
      : normalizeEventReportData({ title: draft.title || '' });
    setActiveDraftId(draft.id);
    setSelectedProgramId(draft.program_id ? String(draft.program_id) : '');
    setReportData(restored);
    setSyncVersion((v) => v + 1);
    setLastExportResult(draft.generated_result || null);
    setDirty(false);
    setAutoSaveState('Loaded draft');
    if (typeof onOutcomeMappingChange === 'function') {
      onOutcomeMappingChange(normalizeOutcomeMapping(draft.outcome_mapping));
    }
    if (showToast) showToast('success', 'Draft Reopened', `Restored "${restored.title || draft.title}".`);
  };

  const handleSetPictureSlotFile = async (slotIndex, files) => {
    const firstImg = Array.from(files || []).find((f) => {
      const mime = (f.type || '').toLowerCase();
      const ext = (f.name || '').split('.').pop().toLowerCase();
      return /^image\/(png|jpe?g|webp|gif)$/i.test(mime) || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext);
    });
    if (!firstImg) return;
    try {
      const { dataUrl, name } = await normalizeImageFileToDataUrl(firstImg);
      setReportData((prev) => {
        const pics = Array.isArray(prev.eventPictures) ? [...prev.eventPictures] : [];
        if (pics[slotIndex]) {
          pics[slotIndex] = { ...pics[slotIndex], imageDataUrl: dataUrl, name };
        }
        return { ...prev, eventPictures: pics };
      });
      setDirty(true);
      setAutoSaveState('Unsaved changes');
    } catch (err) {
      if (showToast) showToast('error', 'Picture Upload Failed', err.message);
    }
  };

  const handleUpdatePictureCaption = (slotIndex, val) => {
    setReportData((prev) => {
      const pics = Array.isArray(prev.eventPictures) ? [...prev.eventPictures] : [];
      if (pics[slotIndex]) {
        pics[slotIndex] = { ...pics[slotIndex], label: val };
      }
      return { ...prev, eventPictures: pics };
    });
    setDirty(true);
    setAutoSaveState('Unsaved changes');
  };

  const handleClearPictureSlot = (slotIndex) => {
    setReportData((prev) => {
      const pics = Array.isArray(prev.eventPictures) ? [...prev.eventPictures] : [];
      if (pics[slotIndex]) {
        pics[slotIndex] = { ...pics[slotIndex], imageDataUrl: '', name: '' };
      }
      return { ...prev, eventPictures: pics };
    });
    setDirty(true);
    setAutoSaveState('Unsaved changes');
  };

  const handleAddExtraPictureSlot = () => {
    setReportData((prev) => {
      const pics = Array.isArray(prev.eventPictures) ? [...prev.eventPictures] : [];
      const nextNum = pics.length + 1;
      pics.push({
        id: `fig-1-${nextNum}-${Date.now()}`,
        label: `Fig 1.${nextNum}`,
        imageDataUrl: '',
        name: ''
      });
      return { ...prev, eventPictures: pics };
    });
    setDirty(true);
    setAutoSaveState('Unsaved changes');
  };

  const handleDeleteDraft = async (id) => {
    try {
      await api.deleteDocumentDraft(id);
      if (Number(activeDraftId) === Number(id)) setActiveDraftId(null);
      await loadDrafts();
      if (showToast) showToast('info', 'Draft Deleted', 'Removed saved report draft.');
    } catch (err) {
      if (showToast) showToast('error', 'Delete Failed', err.message);
    }
  };

  // Word-style Formatting Commands on Active Rich Editor
  const execFormat = (cmd, value = null) => {
    const active = activeEditorRef.current;
    if (active?.el) {
      active.el.focus();
      const sel = window.getSelection();
      const savedRange = active.getRange?.();
      if (savedRange && sel && sel.rangeCount === 0) {
        sel.addRange(savedRange);
      }
    }
    try {
      document.execCommand(cmd, false, value);
      if (active?.syncHtml) active.syncHtml();
    } catch (e) {
      console.warn('[FORMAT EXEC WARN]', e.message);
    }
  };

  const applyFontSize = (ptLabel) => {
    setFontSizePt(ptLabel);
    const active = activeEditorRef.current;
    if (!active?.el) return;
    active.el.focus();
    try {
      const map = { '10pt': '2', '11.5pt': '3', '12.5pt': '3', '14pt': '4', '16pt': '5', '18pt': '6' };
      document.execCommand('fontSize', false, map[ptLabel] || '3');
      // Convert legacy <font size="..."> tags into exact pt CSS spans for uniform PDF & Word export
      const fontEls = active.el.querySelectorAll('font[size]');
      fontEls.forEach((fEl) => {
        const span = document.createElement('span');
        span.style.fontSize = ptLabel;
        while (fEl.firstChild) span.appendChild(fEl.firstChild);
        fEl.parentNode?.replaceChild(span, fEl);
      });
      if (active.syncHtml) active.syncHtml();
    } catch {}
  };

  const handleClipboardAction = async (action) => {
    const active = activeEditorRef.current;
    if (active?.el) active.el.focus();
    if (action === 'cut' || action === 'copy') {
      document.execCommand(action);
      if (action === 'cut' && active?.syncHtml) active.syncHtml();
      return;
    }
    if (action === 'paste') {
      try {
        const txt = await navigator.clipboard.readText();
        if (txt) {
          document.execCommand('insertText', false, txt);
          if (active?.syncHtml) active.syncHtml();
        }
      } catch {
        if (showToast) showToast('info', 'Use Ctrl+V', 'Click inside any document page and press Ctrl+V to paste text or screenshots.');
      }
    }
  };

  const handleInsertImageAtCursor = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    const target = activeEditorRef.current;
    if (target?.insertImages) {
      await target.insertImages(fileList);
      return;
    }
    // If no page editor was clicked yet, insert cleanly into Page 1 Brief Report
    const items = [];
    for (const f of Array.from(fileList)) {
      const { dataUrl, name } = await normalizeImageFileToDataUrl(f);
      items.push(`<div class="doc-inline-img-wrap" data-align="center" style="width: 72%;" contenteditable="false"><img src="${dataUrl}" alt="${name}" style="width: 100%; height: auto; display: block;" /></div><p><br></p>`);
    }
    if (items.length > 0) {
      setReportData((prev) => ({
        ...prev,
        briefReportHtml: `${prev.briefReportHtml || ''}${items.join('')}`
      }));
      setSyncVersion((v) => v + 1);
      setDirty(true);
    }
  };

  const scrollToPage = (pageNum) => {
    setActivePageNav(pageNum);
    const ws = workspaceRef.current;
    if (!ws) return;
    if (pageViewMode === 'single') {
      ws.scrollTop = 0;
      return;
    }
    requestAnimationFrame(() => {
      const target = pageRefs[pageNum]?.current;
      if (!target) return;
      if (ws.scrollHeight > ws.clientHeight + 10) {
        const wsRect = ws.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        ws.scrollTop = Math.max(0, ws.scrollTop + (targetRect.top - wsRect.top) - 16);
      } else {
        target.scrollIntoView({ behavior: 'auto', block: 'start' });
      }
    });
  };

  // Stic AI Auto-Fill into 4-Page Template
  const handleAiFillTemplate = async () => {
    if (!aiNotes.trim() && aiAssistFiles.length === 0) {
      if (showToast) showToast('error', 'Notes or Images Needed', 'Enter rough notes or attach/paste images for Stic AI.');
      return;
    }
    try {
      setAiFilling(true);
      const fd = new FormData();
      fd.append('notes', aiNotes.trim());
      fd.append('outcome_mapping', JSON.stringify(normalizedMapping));
      fd.append(
        'existing_report_data',
        JSON.stringify({
          title: reportData.title || '',
          eventType: reportData.eventType || '',
          dates: reportData.dates || '',
          organizedBy: reportData.organizedBy || 'CSE-STIC, Department of CSE',
          targetAudience: reportData.targetAudience || '',
          coordinators: reportData.coordinators || '',
          professionalBodies: reportData.professionalBodies || '',
          briefReportHtml: (reportData.briefReportHtml || '').replace(/src="data:image\/[^"]+"/gi, 'src=""'),
          outcomeMapping: normalizedMapping
        })
      );
      aiAssistFiles.forEach((item) => fd.append('pictures', item.file));

      const res = await api.aiFillEventReport(fd);
      const filled = res?.data;
      if (!filled) return;

      setReportData((prev) => ({
        ...prev,
        title: prev.title?.trim() || filled.title || '',
        eventType: prev.eventType?.trim() || filled.eventType || '',
        dates: prev.dates?.trim() || filled.dates || '',
        organizedBy: prev.organizedBy?.trim() || filled.organizedBy || 'CSE-STIC, Department of CSE',
        targetAudience: prev.targetAudience?.trim() || filled.targetAudience || '',
        coordinators: prev.coordinators?.trim() || filled.coordinators || '',
        professionalBodies: prev.professionalBodies?.trim() || filled.professionalBodies || '',
        briefReportHtml: filled.briefAppendHtml
          ? `${prev.briefReportHtml ? `${prev.briefReportHtml}<p><br></p>` : ''}${filled.briefAppendHtml}`
          : prev.briefReportHtml,
        permissionLetterHtml: filled.permissionAppendHtml
          ? `${prev.permissionLetterHtml ? `${prev.permissionLetterHtml}<p><br></p>` : ''}${filled.permissionAppendHtml}`
          : prev.permissionLetterHtml,
        feedbackFormHtml: filled.feedbackAppendHtml
          ? `${prev.feedbackFormHtml ? `${prev.feedbackFormHtml}<p><br></p>` : ''}${filled.feedbackAppendHtml}`
          : prev.feedbackFormHtml
      }));
      setSyncVersion((v) => v + 1);
      setDirty(true);
      setAiNoteBanner(filled.aiSummaryNote || 'Template populated from your notes without altering Outcome Mapping.');
      if (showToast) showToast('success', 'Stic AI Populated Template', 'Review or edit any section directly on the pages.');
    } catch (err) {
      if (showToast) showToast('error', 'Stic AI Auto-Fill Failed', err.message);
    } finally {
      setAiFilling(false);
    }
  };

  // Generate Report / Download PDF / Download Word (.docx)
  const handleExportReport = async (format, { openPreview = false, triggerDownload = true } = {}) => {
    try {
      setExportingFormat(format);
      const res = await api.exportEventReport({
        reportData: { ...reportData, outcomeMapping: normalizedMapping },
        format,
        outcomeMapping: normalizedMapping
      });
      const exported = res?.data;
      setLastExportResult(exported);

      if (triggerDownload && exported?.download_url) {
        const link = document.createElement('a');
        link.href = exported.download_url;
        link.download = exported.file_name || `STIC_Event_Report.${format}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }

      if (openPreview) {
        setIsPreviewOpen(true);
      }

      if (dirty) {
        await persistDraft({ silent: true });
      }

      if (showToast) {
        showToast(
          'success',
          format === 'pdf' ? 'Event Report PDF Ready' : 'Event Report Word (.docx) Ready',
          `Compiled ${exported?.file_name || format.toUpperCase()} matching the SRIT master template.`
        );
      }
      return exported;
    } catch (err) {
      if (showToast) showToast('error', 'Export Failed', err.message);
      return null;
    } finally {
      setExportingFormat('');
    }
  };

  const handleGenerateCompleteReport = async () => {
    await persistDraft({ silent: true });
    await handleExportReport('pdf', { openPreview: true, triggerDownload: false });
  };

  const handleSaveExportToProgramDocs = async () => {
    let targetExport = lastExportResult;
    if (!targetExport) {
      targetExport = await handleExportReport('pdf', { openPreview: false, triggerDownload: false });
    }
    if (!targetExport) return;
    try {
      setSavingToDocs(true);
      await api.saveGeneratedDocumentToProgram({
        title: reportData.title?.trim() || 'CSE-STIC Event Report',
        description: `6-Page Event Report (${mappingSelectedCount} Outcome Mapping cells)`,
        file_url: targetExport.download_url,
        file_name: targetExport.file_name,
        file_size: targetExport.file_size,
        file_type: targetExport.file_type,
        category: 'Report',
        program_id: selectedProgramId && selectedProgramId !== '__general__' ? Number(selectedProgramId) : null,
        outcome_mapping: normalizedMapping
      });
      if (onSavedToProgramDocs) await onSavedToProgramDocs();
      if (showToast) showToast('success', 'Saved to Program Documents', 'Event Report archived in Program Documents.');
    } catch (err) {
      if (showToast) showToast('error', 'Archive Save Failed', err.message);
    } finally {
      setSavingToDocs(false);
    }
  };

  return (
    <div
      className={`event-template-editor-shell ${isExpanded ? 'is-expanded' : ''}`}
      data-testid="event-report-template-editor"
    >
      <input
        ref={cursorImgInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        style={{ display: 'none' }}
        onChange={(e) => {
          handleInsertImageAtCursor(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={pictureSlotInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        style={{ display: 'none' }}
        onChange={(e) => {
          handleSetPictureSlotFile(activePictureSlotIdxRef.current, e.target.files);
          e.target.value = '';
        }}
      />

      {/* TOP LIQUID GLASS DOCUMENT STUDIO BAR */}
      <div className="template-ribbon-glass no-print">
        {/* Row 1: Meta + Primary Action Buttons */}
        <div className="template-ribbon-top">
          <div className="template-ribbon-meta">
            <select
              className="form-control template-program-select"
              value={selectedProgramId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedProgramId(nextId);
                const prog = allPrograms.find((p) => String(p.id) === nextId);
                if (prog && !reportData.title?.trim()) {
                  setReportData((prev) => ({
                    ...prev,
                    title: prev.title || prog.name || '',
                    dates: prev.dates || prog.event_date || ''
                  }));
                }
                setDirty(true);
              }}
              aria-label="Link Event Report to Program"
            >
              <option value="">-- Link Program (Optional) --</option>
              {allPrograms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.program_code})
                </option>
              ))}
              <option value="__general__">General STIC Archive</option>
            </select>

            <span className={`template-autosave-pill ${dirty ? 'is-dirty' : ''}`}>
              {autoSaveState}
            </span>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleResetBlankTemplate}
              title="Reset master template for a new event report"
            >
              <FilePlus2 size={14} />
              <span>New Blank</span>
            </button>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setIsExpanded((v) => !v)}
              title={isExpanded ? 'Exit Enlarged Full Screen' : 'Enlarge Screen for Comfortable Editing'}
              data-testid="toggle-enlarge-editor-btn"
            >
              {isExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              <span>{isExpanded ? 'Exit Enlarge' : 'Enlarge Screen'}</span>
            </button>

            <button
              type="button"
              className={`btn btn-sm ${showAiAssist ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setShowAiAssist((s) => !s)}
              data-testid="toggle-ai-fill-bar"
            >
              <Bot size={14} />
              <span>Stic AI Auto-Fill</span>
            </button>
          </div>

          <div className="template-ribbon-actions">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => persistDraft({ silent: false })}
              disabled={savingDraft}
              data-testid="template-save-draft-btn"
            >
              <Save size={14} />
              <span>{savingDraft ? 'Saving...' : 'Save Draft'}</span>
            </button>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setIsPreviewOpen(true)}
              data-testid="template-preview-btn"
            >
              <Eye size={14} />
              <span>Preview Document</span>
            </button>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleGenerateCompleteReport}
              disabled={Boolean(exportingFormat)}
              data-testid="template-generate-report-btn"
            >
              {exportingFormat === 'pdf' && isPreviewOpen === false ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
              <span>Generate Report</span>
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleExportReport('pdf')}
              disabled={Boolean(exportingFormat)}
              data-testid="template-download-pdf-btn"
            >
              {exportingFormat === 'pdf' ? <Loader2 size={14} className="spin" /> : <FileDown size={14} />}
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleExportReport('docx')}
              disabled={Boolean(exportingFormat)}
              data-testid="template-download-docx-btn"
            >
              {exportingFormat === 'docx' ? <Loader2 size={14} className="spin" /> : <FileText size={14} />}
              <span>Download Word (.docx)</span>
            </button>
          </div>
        </div>

        {/* Saved Drafts Switcher Row */}
        {drafts.length > 0 && (
          <div className="template-drafts-strip">
            <span className="template-drafts-label">Saved Report Drafts ({drafts.length}):</span>
            <div className="draft-chips-row">
              {drafts.slice(0, 8).map((dr) => {
                const isAct = Number(activeDraftId) === Number(dr.id);
                const cnt = countSelectedMappings(dr.outcome_mapping);
                return (
                  <div key={dr.id} className={`draft-chip ${isAct ? 'is-active' : ''}`}>
                    <button
                      type="button"
                      className="draft-chip-open"
                      onClick={() => handleLoadDraft(dr)}
                      title={`Reopen "${dr.title}"`}
                    >
                      <span className="draft-chip-title">{dr.title}</span>
                      {cnt > 0 && <span className="draft-chip-count">{cnt} CO</span>}
                    </button>
                    <button
                      type="button"
                      className="draft-chip-del"
                      onClick={() => handleDeleteDraft(dr.id)}
                      title="Delete draft"
                    >
                      <X size={11} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Collapsible Stic AI Notes & Screenshot Auto-Fill Bar */}
        {showAiAssist && (
          <div className="template-ai-assist-panel" data-testid="template-ai-assist-panel">
            <div className="template-ai-assist-head">
              <div>
                <strong>Stic AI · Populate Event Report from Rough Notes &amp; Images</strong>
                <span>Fills template fields &amp; Brief Report from your notes without inventing facts or changing Outcome Mapping.</span>
              </div>
              {aiNoteBanner && <span className="template-ai-note-pill">{aiNoteBanner}</span>}
            </div>

            <div className="chatgpt-composer-box">
              <input
                ref={aiAssistImgInputRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const chosen = Array.from(e.target.files || []).filter((f) => /^image\/(png|jpe?g|webp)$/i.test(f.type));
                  setAiAssistFiles((prev) => [
                    ...prev,
                    ...chosen.slice(0, 12 - prev.length).map((f) => ({
                      id: `ai-f-${Date.now()}-${Math.random()}`,
                      file: f,
                      previewUrl: URL.createObjectURL(f),
                      name: f.name
                    }))
                  ]);
                  e.target.value = '';
                }}
              />
              {aiAssistFiles.length > 0 && (
                <div className="composer-thumbs-row">
                  {aiAssistFiles.map((af) => (
                    <div key={af.id} className="composer-thumb-item">
                      <div className="composer-thumb-preview-btn">
                        <img src={af.previewUrl} alt={af.name} />
                      </div>
                      <button
                        type="button"
                        className="composer-thumb-remove-btn"
                        onClick={() => setAiAssistFiles((prev) => prev.filter((x) => x.id !== af.id))}
                        aria-label={`Remove ${af.name}`}
                      >
                        <X size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <textarea
                className="chatgpt-composer-textarea"
                rows={3}
                value={aiNotes}
                onChange={(e) => setAiNotes(e.target.value)}
                onPaste={(e) => {
                  const imgs = Array.from(e.clipboardData?.items || [])
                    .filter((i) => i.kind === 'file' && /^image\//i.test(i.type))
                    .map((i) => i.getAsFile())
                    .filter(Boolean);
                  if (imgs.length) {
                    setAiAssistFiles((prev) => [
                      ...prev,
                      ...imgs.slice(0, 12 - prev.length).map((f, i) => ({
                        id: `ai-paste-${Date.now()}-${i}`,
                        file: f,
                        previewUrl: URL.createObjectURL(f),
                        name: f.name || 'pasted_image.png'
                      }))
                    ]);
                  }
                }}
                placeholder="Enter rough event notes (e.g. Title, Type, Date, Audience, what happened...) or paste/attach images for Stic AI to populate..."
              />
              <div className="chatgpt-composer-bar">
                <div className="chatgpt-composer-left">
                  <button
                    type="button"
                    className="composer-attach-btn"
                    onClick={() => aiAssistImgInputRef.current?.click()}
                    title="Attach images for AI report population"
                  >
                    <Plus size={17} />
                  </button>
                  <span className="composer-hint-text">Attach or paste images · Stic AI preserves all facts &amp; manual edits</span>
                </div>
                <button
                  type="button"
                  className="composer-send-btn"
                  onClick={handleAiFillTemplate}
                  disabled={aiFilling}
                  title="Populate Template with Stic AI"
                  data-testid="ai-fill-submit-btn"
                >
                  {aiFilling ? <Loader2 size={17} className="spin" /> : <ArrowUp size={17} />}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Row 2: Rich Formatting Ribbon + Page Jump + Zoom */}
        <div className="template-format-bar">
          <div className="template-format-tools">
            <button type="button" className="fmt-btn" onClick={() => execFormat('undo')} title="Undo"><Undo2 size={14} /></button>
            <button type="button" className="fmt-btn" onClick={() => execFormat('redo')} title="Redo"><Redo2 size={14} /></button>
            <span className="fmt-sep" />
            <button type="button" className="fmt-btn" onClick={() => handleClipboardAction('cut')} title="Cut"><Scissors size={14} /></button>
            <button type="button" className="fmt-btn" onClick={() => handleClipboardAction('copy')} title="Copy"><Copy size={14} /></button>
            <button type="button" className="fmt-btn" onClick={() => handleClipboardAction('paste')} title="Paste"><ClipboardPaste size={14} /></button>
            <span className="fmt-sep" />
            <button type="button" className="fmt-btn" onClick={() => execFormat('bold')} title="Bold"><Bold size={14} /></button>
            <button type="button" className="fmt-btn" onClick={() => execFormat('italic')} title="Italic"><Italic size={14} /></button>
            <button type="button" className="fmt-btn" onClick={() => execFormat('underline')} title="Underline"><Underline size={14} /></button>

            <select
              className="fmt-select"
              value={fontSizePt}
              onChange={(e) => applyFontSize(e.target.value)}
              title="Font Size"
              aria-label="Font Size"
            >
              <option value="10pt">10 pt</option>
              <option value="11.5pt">11.5 pt</option>
              <option value="12.5pt">12.5 pt</option>
              <option value="14pt">14 pt</option>
              <option value="16pt">16 pt</option>
              <option value="18pt">18 pt</option>
            </select>

            <span className="fmt-sep" />
            <button type="button" className="fmt-btn" onClick={() => execFormat('justifyLeft')} title="Align Left"><AlignLeft size={14} /></button>
            <button type="button" className="fmt-btn" onClick={() => execFormat('justifyCenter')} title="Align Center"><AlignCenter size={14} /></button>
            <button type="button" className="fmt-btn" onClick={() => execFormat('justifyRight')} title="Align Right"><AlignRight size={14} /></button>
            <button type="button" className="fmt-btn" onClick={() => execFormat('justifyFull')} title="Justify"><AlignJustify size={14} /></button>
            <span className="fmt-sep" />
            <button type="button" className="fmt-btn" onClick={() => execFormat('insertUnorderedList')} title="Bullet List"><List size={14} /></button>

            <button
              type="button"
              className="fmt-btn is-accent"
              onClick={() => cursorImgInputRef.current?.click()}
              title="Insert Image at Cursor Position"
              data-testid="ribbon-insert-img-btn"
            >
              <ImagePlus size={14} />
              <span>Insert Image</span>
            </button>
          </div>

          <div className="template-nav-zoom">
            <div className="template-page-pills">
              <button
                type="button"
                className={`page-jump-btn ${pageViewMode === 'single' ? 'is-active' : ''}`}
                onClick={() => {
                  setPageViewMode((m) => (m === 'single' ? 'all' : 'single'));
                  if (workspaceRef.current) workspaceRef.current.scrollTop = 0;
                }}
                title="Switch between Viewing Single Page cleanly or All 6 Pages stacked"
                data-testid="toggle-single-page-btn"
              >
                {pageViewMode === 'single' ? 'Single Page' : 'All 6 Pages'}
              </button>
              {[
                { num: 1, label: 'P1 Report' },
                { num: 2, label: 'P2 Outcomes' },
                { num: 3, label: 'P3 Permission' },
                { num: 4, label: 'P4 Flyer' },
                { num: 5, label: 'P5 Pictures' },
                { num: 6, label: 'P6 Feedback' }
              ].map((pg) => (
                <button
                  key={pg.num}
                  type="button"
                  className={`page-jump-btn ${activePageNav === pg.num ? 'is-active' : ''}`}
                  onClick={() => scrollToPage(pg.num)}
                >
                  {pg.label}
                </button>
              ))}
            </div>

            <div className="template-zoom-ctrl">
              <button
                type="button"
                className="fmt-btn"
                onClick={() => {
                  const idx = ZOOM_STEPS.findIndex((z) => z >= zoom - 0.02);
                  setZoom(ZOOM_STEPS[Math.max(0, (idx <= 0 ? 1 : idx) - 1)]);
                }}
                title="Zoom Out"
              >
                <ZoomOut size={14} />
              </button>
              <span className="zoom-label">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                className="fmt-btn"
                onClick={() => {
                  const idx = ZOOM_STEPS.findIndex((z) => z >= zoom - 0.02);
                  setZoom(ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, (idx < 0 ? 2 : idx) + 1)]);
                }}
                title="Zoom In"
              >
                <ZoomIn size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* DOCUMENT WORKSPACE CANVAS (4 WHITE A4 SHEETS ON LIQUID GLASS DESK) */}
      <div ref={workspaceRef} className="a4-workspace-scroll">
        <div
          className="a4-pages-stack"
          style={zoom !== 1 ? { zoom } : undefined}
        >
          {/* ==================== PAGE 1: EVENT REPORT ==================== */}
          <section
            ref={pageRefs[1]}
            className={`a4-sheet ${pageViewMode === 'single' && activePageNav !== 1 ? 'is-hidden-page' : ''}`}
            data-testid="a4-page-1"
          >
            <SritMasterHeader />
            <h2 className="a4-page-heading">Event Report</h2>

            <div className="a4-meta-grid">
              <div className="a4-meta-row is-title-row">
                <label className="a4-meta-label is-bold">Event Title</label>
                <span className="a4-meta-colon">:</span>
                <input
                  type="text"
                  className="a4-meta-input"
                  data-testid="tpl-event-title"
                  value={reportData.title}
                  onChange={(e) => updateField('title', e.target.value)}
                  placeholder="Enter official event title..."
                />
              </div>

              <div className="a4-meta-row">
                <label className="a4-meta-label">1.&nbsp;&nbsp;&nbsp;Event Type</label>
                <span className="a4-meta-colon">:</span>
                <input
                  type="text"
                  className="a4-meta-input"
                  data-testid="tpl-event-type"
                  value={reportData.eventType}
                  onChange={(e) => updateField('eventType', e.target.value)}
                  placeholder="Workshop / Hackathon / Seminar / Technical Talk"
                />
              </div>

              <div className="a4-meta-row">
                <label className="a4-meta-label">2.&nbsp;&nbsp;&nbsp;Date(s)</label>
                <span className="a4-meta-colon">:</span>
                <input
                  type="text"
                  className="a4-meta-input"
                  data-testid="tpl-event-dates"
                  value={reportData.dates}
                  onChange={(e) => updateField('dates', e.target.value)}
                  placeholder="DD/MM/YYYY"
                />
              </div>

              <div className="a4-meta-row">
                <label className="a4-meta-label">3.&nbsp;&nbsp;&nbsp;Organized by</label>
                <span className="a4-meta-colon">:</span>
                <input
                  type="text"
                  className="a4-meta-input"
                  data-testid="tpl-organized-by"
                  value={reportData.organizedBy}
                  onChange={(e) => updateField('organizedBy', e.target.value)}
                />
              </div>

              <div className="a4-meta-row">
                <label className="a4-meta-label">4.&nbsp;&nbsp;&nbsp;Target Audience</label>
                <span className="a4-meta-colon">:</span>
                <input
                  type="text"
                  className="a4-meta-input"
                  data-testid="tpl-target-audience"
                  value={reportData.targetAudience}
                  onChange={(e) => updateField('targetAudience', e.target.value)}
                  placeholder="e.g. II & III Year B.Tech CSE Students"
                />
              </div>

              <div className="a4-meta-row">
                <label className="a4-meta-label">5.&nbsp;&nbsp;&nbsp;Event Coordinator(s)</label>
                <span className="a4-meta-colon">:</span>
                <input
                  type="text"
                  className="a4-meta-input"
                  data-testid="tpl-coordinators"
                  value={reportData.coordinators}
                  onChange={(e) => updateField('coordinators', e.target.value)}
                  placeholder="Faculty & Student Coordinator names"
                />
              </div>

              <div className="a4-meta-row">
                <label className="a4-meta-label">6.&nbsp;&nbsp;&nbsp;Professional Bodies</label>
                <span className="a4-meta-colon">:</span>
                <input
                  type="text"
                  className="a4-meta-input"
                  data-testid="tpl-professional-bodies"
                  value={reportData.professionalBodies}
                  onChange={(e) => updateField('professionalBodies', e.target.value)}
                  placeholder="e.g. IEEE / ACM / CSI / IEI / IIC"
                />
              </div>
            </div>

            <div className="a4-brief-heading-row">
              <div className="a4-brief-heading">Brief Report on the Event</div>
              <div className="a4-brief-rule" />
            </div>
            <RichA4EditorBlock
              editorId="briefReport"
              html={reportData.briefReportHtml}
              syncVersion={syncVersion}
              onChange={(html) => updateField('briefReportHtml', html)}
              onActiveEditor={(refObj) => {
                activeEditorRef.current = refObj;
              }}
              printableHeightPx={465}
              placeholder="Click directly here to write the Brief Report on the Event, paste screenshots (Ctrl+V), or insert images..."
              onToast={showToast}
            />
          </section>

          {/* ==================== PAGE 2: CSE-STIC OUTCOMES ==================== */}
          <section
            ref={pageRefs[2]}
            className={`a4-sheet ${pageViewMode === 'single' && activePageNav !== 2 ? 'is-hidden-page' : ''}`}
            data-testid="a4-page-2"
          >
            <SritMasterHeader />
            <h2 className="a4-page-heading">CSE-STIC Outcomes</h2>

            <ul className="a4-outcomes-list">
              {(reportData.outcomes || []).slice(0, 4).map((item, idx) => (
                <li key={`outcome-edit-${idx}`} className="a4-outcome-li">
                  <textarea
                    rows={2}
                    className="a4-outcome-textarea"
                    data-testid={`tpl-outcome-${idx}`}
                    value={item}
                    onChange={(e) => updateOutcomeLine(idx, e.target.value)}
                    placeholder={`Enter CSE-STIC Outcome ${idx + 1}...`}
                  />
                </li>
              ))}
            </ul>

            <div className="a4-outcome-table-embed">
              <OutcomeMappingTable
                value={normalizedMapping}
                onChange={handleTemplateOutcomeChange}
                title="Outcome Mapping"
              />
            </div>
          </section>

          {/* ==================== PAGE 3: PERMISSION LETTER ==================== */}
          <section
            ref={pageRefs[3]}
            className={`a4-sheet ${pageViewMode === 'single' && activePageNav !== 3 ? 'is-hidden-page' : ''}`}
            data-testid="a4-page-3"
          >
            <SritMasterHeader />
            <h2 className="a4-page-heading">Permission Letter</h2>

            <RichA4EditorBlock
              editorId="permissionLetter"
              html={reportData.permissionLetterHtml}
              syncVersion={syncVersion}
              onChange={(html) => updateField('permissionLetterHtml', html)}
              onActiveEditor={(refObj) => {
                activeEditorRef.current = refObj;
              }}
              printableHeightPx={800}
              placeholder="Click to type the official Permission Letter text, paste (Ctrl+V) a scanned permission letter image, or drag & drop files..."
              onToast={showToast}
            />
          </section>

          {/* ==================== PAGE 4: EVENT FLYER ==================== */}
          <section
            ref={pageRefs[4]}
            className={`a4-sheet ${pageViewMode === 'single' && activePageNav !== 4 ? 'is-hidden-page' : ''}`}
            data-testid="a4-page-4"
          >
            <SritMasterHeader />
            <h2 className="a4-page-heading">Event Flyer</h2>

            <RichA4EditorBlock
              editorId="eventFlyer"
              html={reportData.eventFlyerHtml}
              syncVersion={syncVersion}
              onChange={(html) => updateField('eventFlyerHtml', html)}
              onActiveEditor={(refObj) => {
                activeEditorRef.current = refObj;
              }}
              printableHeightPx={800}
              placeholder="Click here to paste (Ctrl+V), drag & drop, or Insert Image for the official Event Flyer..."
              onToast={showToast}
            />
          </section>

          {/* ==================== PAGE 5: PICTURES OF EVENT (Fig 1.1 & Fig 1.2) ==================== */}
          <section
            ref={pageRefs[5]}
            className={`a4-sheet ${pageViewMode === 'single' && activePageNav !== 5 ? 'is-hidden-page' : ''}`}
            data-testid="a4-page-5"
          >
            <SritMasterHeader />
            <h2 className="a4-page-heading">Pictures of Event</h2>

            <div className="a4-pictures-stack">
              {(reportData.eventPictures || []).map((pic, idx) => (
                <div key={pic.id || `pic-slot-${idx}`} className="a4-picture-slot" data-testid={`tpl-picture-slot-${idx}`}>
                  <div
                    className={`a4-picture-frame ${dragPictureIdx === idx ? 'is-drag-over' : ''}`}
                    tabIndex={0}
                    role="button"
                    aria-label={`${pic.label || `Fig 1.${idx + 1}`} Upload Box`}
                    onClick={() => {
                      activePictureSlotIdxRef.current = idx;
                      pictureSlotInputRef.current?.click();
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragPictureIdx(idx);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget)) {
                        setDragPictureIdx(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragPictureIdx(null);
                      if (e.dataTransfer?.files?.length) {
                        handleSetPictureSlotFile(idx, e.dataTransfer.files);
                      }
                    }}
                    onPaste={(e) => {
                      const imgs = Array.from(e.clipboardData?.items || [])
                        .filter((item) => item.kind === 'file' && /^image\//i.test(item.type))
                        .map((item) => item.getAsFile())
                        .filter(Boolean);
                      if (imgs.length) {
                        e.preventDefault();
                        handleSetPictureSlotFile(idx, imgs);
                      }
                    }}
                  >
                    {pic.imageDataUrl ? (
                      <>
                        <img src={pic.imageDataUrl} alt={pic.label || `Fig 1.${idx + 1}`} />
                        <div className="a4-picture-frame-actions no-print" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="a4-picture-action-btn"
                            onClick={() => {
                              activePictureSlotIdxRef.current = idx;
                              pictureSlotInputRef.current?.click();
                            }}
                          >
                            <ImagePlus size={12} />
                            <span>Replace</span>
                          </button>
                          <button
                            type="button"
                            className="a4-picture-action-btn is-danger"
                            onClick={() => handleClearPictureSlot(idx)}
                          >
                            <Trash2 size={12} />
                            <span>Remove</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="a4-picture-empty-prompt">
                        <ImagePlus size={26} color="#ea580c" />
                        <strong>Click, Drop, or Paste (Ctrl+V) Picture</strong>
                        <span>Preserves exact aspect ratio inside {pic.label || `Fig 1.${idx + 1}`} frame</span>
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    className="a4-picture-caption-input"
                    data-testid={`tpl-picture-caption-${idx}`}
                    value={pic.label}
                    onChange={(e) => handleUpdatePictureCaption(idx, e.target.value)}
                    placeholder={`Fig 1.${idx + 1}`}
                    aria-label={`Picture ${idx + 1} Caption`}
                  />
                </div>
              ))}
            </div>

            <div className="a4-pictures-extra-bar no-print">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleAddExtraPictureSlot}
                data-testid="add-picture-slot-btn"
              >
                <Plus size={14} />
                <span>Add Picture Box (Fig 1.{(reportData.eventPictures || []).length + 1})</span>
              </button>
            </div>
          </section>

          {/* ==================== PAGE 6: FEEDBACK FORM ==================== */}
          <section
            ref={pageRefs[6]}
            className={`a4-sheet a4-sheet-page6 ${pageViewMode === 'single' && activePageNav !== 6 ? 'is-hidden-page' : ''}`}
            data-testid="a4-page-6"
          >
            <SritMasterHeader />
            <h2 className="a4-page-heading">Feedback Form</h2>

            <div className="a4-page6-body">
              <RichA4EditorBlock
                editorId="feedbackForm"
                html={reportData.feedbackFormHtml}
                syncVersion={syncVersion}
                onChange={(html) => updateField('feedbackFormHtml', html)}
                onActiveEditor={(refObj) => {
                  activeEditorRef.current = refObj;
                }}
                printableHeightPx={720}
                placeholder="Click to add Feedback Form notes, summary metrics, Google Form screenshots (Ctrl+V), or feedback images..."
                onToast={showToast}
              />
            </div>

            <div className="a4-signatures-footer">
              <input
                type="text"
                className="a4-sig-input is-left"
                value={reportData.coordinatorSignature}
                onChange={(e) => updateField('coordinatorSignature', e.target.value)}
                aria-label="Event Coordinator Signature Label"
              />
              <input
                type="text"
                className="a4-sig-input is-right"
                value={reportData.hodSignature}
                onChange={(e) => updateField('hodSignature', e.target.value)}
                aria-label="Head of Department Signature Label"
              />
            </div>
          </section>
        </div>
      </div>

      {/* ==================== PREVIEW DOCUMENT / GENERATED REPORT MODAL ==================== */}
      {isPreviewOpen && (
        <div
          className="modal-overlay a4-preview-overlay"
          data-testid="template-preview-modal"
          onClick={() => setIsPreviewOpen(false)}
        >
          <div className="modal-card a4-preview-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header no-print">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <CheckCircle2 size={20} color="#059669" />
                <h3 style={{ margin: 0, fontSize: '1.02rem' }}>
                  {reportData.title?.trim() || 'CSE-STIC Event Report'} · Preview
                </h3>
                {lastExportResult && (
                  <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                    Compiled Ready
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleExportReport('pdf')}
                  disabled={Boolean(exportingFormat)}
                >
                  <FileDown size={14} />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleExportReport('docx')}
                  disabled={Boolean(exportingFormat)}
                >
                  <FileText size={14} />
                  <span>Download Word (.docx)</span>
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleSaveExportToProgramDocs}
                  disabled={savingToDocs}
                >
                  <FolderUp size={14} />
                  <span>{savingToDocs ? 'Saving...' : 'Save to Program Docs'}</span>
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()}>
                  <Printer size={14} />
                  <span>Print</span>
                </button>
                <button type="button" className="btn-icon" onClick={() => setIsPreviewOpen(false)} aria-label="Close Preview">
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="modal-body a4-preview-body">
              <div className="a4-preview-pages">
                {/* Preview Page 1 */}
                <div className="a4-sheet is-preview">
                  <SritMasterHeader />
                  <h2 className="a4-page-heading">Event Report</h2>
                  <div className="a4-meta-grid">
                    <div className="a4-meta-row is-title-row">
                      <span className="a4-meta-label is-bold">Event Title</span>
                      <span className="a4-meta-colon">:</span>
                      <div className="a4-meta-static">{reportData.title}</div>
                    </div>
                    <div className="a4-meta-row">
                      <span className="a4-meta-label">1.&nbsp;&nbsp;&nbsp;Event Type</span>
                      <span className="a4-meta-colon">:</span>
                      <div className="a4-meta-static">{reportData.eventType}</div>
                    </div>
                    <div className="a4-meta-row">
                      <span className="a4-meta-label">2.&nbsp;&nbsp;&nbsp;Date(s)</span>
                      <span className="a4-meta-colon">:</span>
                      <div className="a4-meta-static">{reportData.dates}</div>
                    </div>
                    <div className="a4-meta-row">
                      <span className="a4-meta-label">3.&nbsp;&nbsp;&nbsp;Organized by</span>
                      <span className="a4-meta-colon">:</span>
                      <div className="a4-meta-static">{reportData.organizedBy}</div>
                    </div>
                    <div className="a4-meta-row">
                      <span className="a4-meta-label">4.&nbsp;&nbsp;&nbsp;Target Audience</span>
                      <span className="a4-meta-colon">:</span>
                      <div className="a4-meta-static">{reportData.targetAudience}</div>
                    </div>
                    <div className="a4-meta-row">
                      <span className="a4-meta-label">5.&nbsp;&nbsp;&nbsp;Event Coordinator(s)</span>
                      <span className="a4-meta-colon">:</span>
                      <div className="a4-meta-static">{reportData.coordinators}</div>
                    </div>
                    <div className="a4-meta-row">
                      <span className="a4-meta-label">6.&nbsp;&nbsp;&nbsp;Professional Bodies</span>
                      <span className="a4-meta-colon">:</span>
                      <div className="a4-meta-static">{reportData.professionalBodies}</div>
                    </div>
                  </div>
                  <div className="a4-brief-heading-row">
                    <div className="a4-brief-heading">Brief Report on the Event</div>
                    <div className="a4-brief-rule" />
                  </div>
                  <div className="a4-preview-rich" dangerouslySetInnerHTML={{ __html: reportData.briefReportHtml || '' }} />
                </div>

                {/* Preview Page 2 */}
                <div className="a4-sheet is-preview">
                  <SritMasterHeader />
                  <h2 className="a4-page-heading">CSE-STIC Outcomes</h2>
                  <ul className="a4-outcomes-list is-preview">
                    {(reportData.outcomes || []).map((o, i) => (
                      <li key={`prev-o-${i}`} className="a4-outcome-li is-preview">{renderOutcomeBoldReact(o)}</li>
                    ))}
                  </ul>
                  <div className="a4-outcome-table-embed">
                    <OutcomeMappingTable value={normalizedMapping} readOnly title="Outcome Mapping" />
                  </div>
                </div>

                {/* Preview Page 3 */}
                <div className="a4-sheet is-preview">
                  <SritMasterHeader />
                  <h2 className="a4-page-heading">Permission Letter</h2>
                  <div className="a4-preview-rich" dangerouslySetInnerHTML={{ __html: reportData.permissionLetterHtml || '' }} />
                </div>

                {/* Preview Page 4 */}
                <div className="a4-sheet is-preview">
                  <SritMasterHeader />
                  <h2 className="a4-page-heading">Event Flyer</h2>
                  <div className="a4-preview-rich" dangerouslySetInnerHTML={{ __html: reportData.eventFlyerHtml || '' }} />
                </div>

                {/* Preview Page 5 */}
                <div className="a4-sheet is-preview">
                  <SritMasterHeader />
                  <h2 className="a4-page-heading">Pictures of Event</h2>
                  <div className="a4-pictures-stack">
                    {(reportData.eventPictures || []).map((pic, idx) => (
                      <div key={`prev-pic-${idx}`} className="a4-picture-slot">
                        <div className="a4-picture-frame is-preview" style={{ cursor: 'default' }}>
                          {pic.imageDataUrl ? (
                            <img src={pic.imageDataUrl} alt={pic.label || `Fig 1.${idx + 1}`} />
                          ) : null}
                        </div>
                        <div className="a4-picture-caption-static">{pic.label || `Fig 1.${idx + 1}`}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Preview Page 6 */}
                <div className="a4-sheet is-preview a4-sheet-page6">
                  <SritMasterHeader />
                  <h2 className="a4-page-heading">Feedback Form</h2>
                  <div className="a4-page6-body">
                    <div className="a4-preview-rich" dangerouslySetInnerHTML={{ __html: reportData.feedbackFormHtml || '' }} />
                  </div>
                  <div className="a4-signatures-footer">
                    <span className="a4-sig-static">{reportData.coordinatorSignature || 'Event Coordinator'}</span>
                    <span className="a4-sig-static">{reportData.hodSignature || 'Head of the Department'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
