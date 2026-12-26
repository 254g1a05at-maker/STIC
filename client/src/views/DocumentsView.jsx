import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  FileText,
  Trash2,
  Eye,
  Sparkles,
  X,
  Upload,
  Download,
  Bot,
  ExternalLink,
  FolderOpen,
  ImagePlus,
  Paperclip,
  Send,
  Loader2,
  Save,
  FolderUp,
  History,
  FilePlus2,
  CheckCircle2,
  Printer,
  Edit3,
  Search,
  ChevronDown,
  ShieldCheck,
  LayoutTemplate,
  Lock,
  Check
} from 'lucide-react';
import { api } from '../api';
import A4PaginatedPreview from '../components/A4PaginatedPreview';
import EventReportTemplateEditor from '../components/EventReportTemplateEditor';
import { paginateEventReport } from '../../../shared/eventReportPaginator.mjs';
import {
  DEFAULT_TEMPLATE_META,
  createDefaultEventReportData,
  normalizeEventReportData
} from '../utils/eventReportTemplateDefaults';
import {
  createEmptyOutcomeMapping,
  normalizeOutcomeMapping
} from '../utils/outcomeMapping';
import './DocumentsChatStudio.css';

/**
 * Safely converts plain text or rich HTML (such as "<p style=...>") into clean React elements
 * without exposing raw HTML tags to the user or using unsafe innerHTML injection.
 */
function renderCleanChatContent(rawText) {
  const input = String(rawText || '').trim();
  if (!input) return null;
  const hasHtmlTags = /<\/?(?:p|div|br|strong|b|em|i|u|ul|ol|li|h[1-6]|span|blockquote|code)\b[^>]*>/i.test(input);
  if (!hasHtmlTags) {
    return <div style={{ whiteSpace: 'pre-wrap' }}>{input}</div>;
  }

  try {
    const parser = new DOMParser();
    const parsedDoc = parser.parseFromString(input, 'text/html');
    const convertNode = (node, keyPrefix) => {
      if (node.nodeType === 3) {
        return node.textContent;
      }
      if (node.nodeType !== 1) return null;
      const tag = node.tagName.toLowerCase();
      if (tag === 'script' || tag === 'style' || tag === 'iframe') return null;

      const children = Array.from(node.childNodes)
        .map((c, idx) => convertNode(c, `${keyPrefix}-${idx}`))
        .filter((x) => x !== null && x !== '');

      if (tag === 'br') return <br key={keyPrefix} />;
      if (tag === 'strong' || tag === 'b') return <strong key={keyPrefix}>{children}</strong>;
      if (tag === 'em' || tag === 'i') return <em key={keyPrefix}>{children}</em>;
      if (tag === 'u') return <u key={keyPrefix}>{children}</u>;
      if (tag === 'code') return <code key={keyPrefix}>{children}</code>;
      if (tag === 'ul') return <ul key={keyPrefix}>{children}</ul>;
      if (tag === 'ol') return <ol key={keyPrefix}>{children}</ol>;
      if (tag === 'li') return <li key={keyPrefix}>{children}</li>;
      if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
        return (
          <div key={keyPrefix} style={{ fontWeight: 700, marginTop: '4px' }}>
            {children}
          </div>
        );
      }
      if (tag === 'p' || tag === 'div' || tag === 'blockquote') {
        return children.length > 0 ? <p key={keyPrefix}>{children}</p> : null;
      }
      return <React.Fragment key={keyPrefix}>{children}</React.Fragment>;
    };

    const rendered = Array.from(parsedDoc.body.childNodes)
      .map((n, i) => convertNode(n, `nd-${i}`))
      .filter(Boolean);

    if (rendered.length === 0) {
      return <div>{parsedDoc.body.textContent || ''}</div>;
    }
    return <div className="docs-clean-chat-body">{rendered}</div>;
  } catch {
    const plainFallback = input
      .replace(/<\/(p|div|li|h\d)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .trim();
    return <div style={{ whiteSpace: 'pre-wrap' }}>{plainFallback}</div>;
  }
}

export default function DocumentsView({
  showToast,
  allPrograms = [],
  openAddTrigger,
  onCloseAddTrigger,
  outcomeMapping: propOutcomeMapping,
  onOutcomeMappingChange
}) {
  const [programsList, setProgramsList] = useState(allPrograms);

  useEffect(() => {
    setProgramsList(allPrograms || []);
  }, [allPrograms]);

  useEffect(() => {
    let mounted = true;
    api.getPrograms()
      .then((res) => {
        if (mounted && Array.isArray(res?.data) && res.data.length > 0) {
          setProgramsList(res.data);
        }
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, []);

  // View Switcher within Content & Documentation: 'stic-ai' | 'templates' | 'program-docs'
  const [activeTab, setActiveTab] = useState('stic-ai');

  // Active Event Report Session State (Original SRIT Event Report Template by default)
  const [reportData, setReportData] = useState(() => createDefaultEventReportData());
  const [editorSyncVersion, setEditorSyncVersion] = useState(0);
  const [editorInitialLevel, setEditorInitialLevel] = useState('content');
  const [needsRecompile, setNeedsRecompile] = useState(false);

  const [localOutcomeMapping, setLocalOutcomeMapping] = useState(() => createEmptyOutcomeMapping());
  const outcomeMapping = propOutcomeMapping
    ? normalizeOutcomeMapping(propOutcomeMapping)
    : localOutcomeMapping;

  const setOutcomeMapping = (next) => {
    const clean = normalizeOutcomeMapping(next);
    setNeedsRecompile(true);
    if (typeof onOutcomeMappingChange === 'function') {
      onOutcomeMappingChange(clean);
    } else {
      setLocalOutcomeMapping(clean);
    }
  };

  // Templates Management State (Official Copy of REPORT_STIC.pdf + Saved Variants + Custom Uploads)
  const [savedTemplates, setSavedTemplates] = useState([]);
  const [customTemplates, setCustomTemplates] = useState([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [activeTemplateId, setActiveTemplateId] = useState('srit-official-master');
  const [activeTemplateLabel, setActiveTemplateLabel] = useState('SRIT Event Report Template (Official Master)');
  const [isMasterPreviewOpen, setIsMasterPreviewOpen] = useState(false);
  const [masterPreviewMode, setMasterPreviewMode] = useState('pdf'); // 'pdf' | 'interactive'
  const [masterPdfBlobUrl, setMasterPdfBlobUrl] = useState('');
  const [masterPdfLoading, setMasterPdfLoading] = useState(false);
  const [isTemplateUploadOpen, setIsTemplateUploadOpen] = useState(false);
  const [tplUploadForm, setTplUploadForm] = useState({ name: '', category: 'SRIT Custom Template', description: '', file: null });
  const [tplUploading, setTplUploading] = useState(false);
  const [previewCustomTpl, setPreviewCustomTpl] = useState(null);
  const [previewCustomTplUrl, setPreviewCustomTplUrl] = useState('');

  // Conversation & Composer State
  const [chatMessages, setChatMessages] = useState([]);
  const [composerText, setComposerText] = useState('');
  const [attachedImages, setAttachedImages] = useState([]); // { id, file, previewUrl, name }
  const [attachedFiles, setAttachedFiles] = useState([]);   // { id, file, name, ext, size }
  const [isComposerDragOver, setIsComposerDragOver] = useState(false);

  // Compiled Report Outputs (from Original SRIT Event Report Template)
  const [compiledPdf, setCompiledPdf] = useState(null);
  const [compiledDocx, setCompiledDocx] = useState(null);
  const [transferSignature, setTransferSignature] = useState('');
  const [transferredSignatures, setTransferredSignatures] = useState(() => new Set());

  // Processing & Modals State
  const [processing, setProcessing] = useState(false);
  const [processingStage, setProcessingStage] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);
  const [downloadingFmt, setDownloadingFmt] = useState('');
  const [activeDraftId, setActiveDraftId] = useState(null);
  const [draftsList, setDraftsList] = useState([]);

  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isEditTemplateOpen, setIsEditTemplateOpen] = useState(false);
  const [isDraftsModalOpen, setIsDraftsModalOpen] = useState(false);

  // Transfer to Program Document Modal State
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferProgramId, setTransferProgramId] = useState('');
  const [transferSearch, setTransferSearch] = useState('');
  const [isTransferDropdownOpen, setIsTransferDropdownOpen] = useState(false);
  const [transferring, setTransferring] = useState(false);

  // Program Documents Archive State
  const [programDocs, setProgramDocs] = useState([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [selectedProgramFilter, setSelectedProgramFilter] = useState('');
  const [isDocUploadOpen, setIsDocUploadOpen] = useState(false);
  const [docForm, setDocForm] = useState({ program_id: '', title: '', category: 'Report', description: '', file: null });
  const [docUploading, setDocUploading] = useState(false);

  // Clean White A4 Paper Viewer State (Program Documents)
  const [viewerDoc, setViewerDoc] = useState(null);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerData, setViewerData] = useState(null);
  const [viewerBlobUrl, setViewerBlobUrl] = useState('');

  const composerInputRef = useRef(null);
  const imagePickerRef = useRef(null);
  const filePickerRef = useRef(null);
  const chatFeedRef = useRef(null);
  const blobUrlsRef = useRef([]);

  const paginatedPreview = useMemo(
    () => paginateEventReport(reportData, outcomeMapping),
    [reportData, outcomeMapping]
  );

  const hasReportContent = useMemo(() => {
    return Boolean(
      compiledPdf ||
      String(reportData.title || '').trim() ||
      String(reportData.briefReportHtml || '').replace(/<[^>]+>/g, '').trim() ||
      (Array.isArray(reportData.eventPictures) && reportData.eventPictures.length > 0) ||
      (Array.isArray(reportData.permissionPdfs) && reportData.permissionPdfs.length > 0) ||
      (Array.isArray(reportData.flyerPdfs) && reportData.flyerPdfs.length > 0) ||
      (Array.isArray(reportData.feedbackPdfs) && reportData.feedbackPdfs.length > 0)
    );
  }, [compiledPdf, reportData]);

  const isAlreadyTransferred = Boolean(
    transferSignature && transferredSignatures.has(transferSignature)
  );

  const fetchProgramDocuments = async () => {
    try {
      setDocsLoading(true);
      const params = selectedProgramFilter ? { program_id: selectedProgramFilter } : {};
      const res = await api.getDocuments(params);
      setProgramDocs(res.data || []);
    } catch (err) {
      showToast('error', 'Error', err.message);
    } finally {
      setDocsLoading(false);
    }
  };

  const fetchDrafts = async () => {
    try {
      const res = await api.getDocumentDrafts();
      setDraftsList(res?.data || []);
    } catch {
      setDraftsList([]);
    }
  };

  const fetchAllTemplates = async () => {
    try {
      setTemplatesLoading(true);
      const [tplRes, customRes] = await Promise.all([
        api.getTemplates().catch(() => ({ data: [] })),
        api.getCustomTemplates().catch(() => ({ data: [] }))
      ]);
      setSavedTemplates(Array.isArray(tplRes?.data) ? tplRes.data : []);
      setCustomTemplates(Array.isArray(customRes?.data) ? customRes.data : []);
    } finally {
      setTemplatesLoading(false);
    }
  };

  useEffect(() => {
    fetchProgramDocuments();
  }, [selectedProgramFilter]);

  useEffect(() => {
    fetchDrafts();
    fetchAllTemplates();
  }, []);

  useEffect(() => {
    if (openAddTrigger) {
      setActiveTab('program-docs');
      setDocForm({ program_id: '', title: '', category: 'Report', description: '', file: null });
      setIsDocUploadOpen(true);
      if (onCloseAddTrigger) onCloseAddTrigger();
    }
  }, [openAddTrigger]);

  useEffect(() => {
    return () => {
      blobUrlsRef.current.forEach((u) => {
        if (u && u.startsWith('blob:')) URL.revokeObjectURL(u);
      });
      if (viewerBlobUrl && viewerBlobUrl.startsWith('blob:')) {
        URL.revokeObjectURL(viewerBlobUrl);
      }
    };
  }, [viewerBlobUrl]);

  const scrollFeedToBottom = () => {
    setTimeout(() => {
      if (chatFeedRef.current) {
        chatFeedRef.current.scrollTop = chatFeedRef.current.scrollHeight;
      }
    }, 60);
  };

  const adjustTextareaHeight = () => {
    const el = composerInputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  };

  // Attachment handlers
  const handleAddImages = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    const allowed = /\.(png|jpe?g|webp|gif|bmp)$/i;
    const valid = Array.from(fileList).filter((f) => {
      const mime = (f.type || '').toLowerCase();
      return mime.startsWith('image/') || allowed.test(f.name || '');
    });
    if (valid.length === 0) {
      showToast('error', 'Unsupported Image', 'Please attach PNG, JPG, JPEG, or WEBP photographs.');
      return;
    }

    const room = Math.max(0, 20 - attachedImages.length);
    const slice = valid.slice(0, room);
    if (slice.length === 0) {
      showToast('error', 'Limit Reached', 'Maximum 20 images per message.');
      return;
    }

    const mapped = slice.map((file, idx) => {
      const previewUrl = URL.createObjectURL(file);
      blobUrlsRef.current.push(previewUrl);
      return {
        id: `img-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        previewUrl,
        name: file.name || `photo_${idx + 1}.png`
      };
    });
    setAttachedImages((prev) => [...prev, ...mapped]);
  };

  const handleAddFiles = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    const allowed = /\.(pdf|docx?|pptx?|txt|md|csv)$/i;
    const valid = Array.from(fileList).filter((f) => allowed.test(f.name || ''));
    if (valid.length === 0) {
      showToast('error', 'Unsupported Document', 'Please upload PDF, DOCX, DOC, PPTX, TXT, or CSV supporting files.');
      return;
    }
    const mapped = valid.slice(0, Math.max(0, 10 - attachedFiles.length)).map((file, idx) => ({
      id: `doc-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      name: file.name,
      ext: (file.name.split('.').pop() || '').toUpperCase(),
      size: file.size || 0
    }));
    setAttachedFiles((prev) => [...prev, ...mapped]);
  };

  const handleRemoveAttachedImage = (id) => {
    setAttachedImages((prev) => prev.filter((im) => im.id !== id));
  };

  const handleRemoveAttachedFile = (id) => {
    setAttachedFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleComposerPaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imgs = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type?.startsWith('image/')) {
        const f = items[i].getAsFile();
        if (f) imgs.push(f);
      }
    }
    if (imgs.length > 0) {
      e.preventDefault();
      handleAddImages(imgs);
    }
  };

  const handleComposerDrop = (e) => {
    e.preventDefault();
    setIsComposerDragOver(false);
    const dropped = Array.from(e.dataTransfer?.files || []);
    if (dropped.length === 0) return;
    const imgs = dropped.filter((f) => (f.type || '').startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(f.name));
    const docs = dropped.filter((f) => !imgs.includes(f));
    if (imgs.length > 0) handleAddImages(imgs);
    if (docs.length > 0) handleAddFiles(docs);
  };

  // Core Conversational AI Report Generation
  const handleSendOrGenerate = async ({ promptOverride = null } = {}) => {
    if (processing) return;
    const textToSend = (promptOverride !== null ? promptOverride : composerText).trim();
    const hasExistingSession = hasReportContent || chatMessages.length > 0;

    if (!textToSend && attachedImages.length === 0 && attachedFiles.length === 0) {
      if (hasExistingSession && promptOverride === null) {
        // User clicked "Generate Report" top button with no new text in composer -> compile/refresh report
        await handleSendOrGenerate({
          promptOverride: 'Generate and finalize the complete SRIT Event Report using our conversation details and attachments.'
        });
        return;
      }
      showToast('error', 'Describe Your Event', 'Enter your event details or attach photographs/supporting documents.');
      return;
    }

    const submittedImgs = [...attachedImages];
    const submittedFiles = [...attachedFiles];

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: textToSend || '(Attached files/photographs for the report)',
      images: submittedImgs.map((im) => ({ name: im.name, previewUrl: im.previewUrl })),
      files: submittedFiles.map((f) => ({ name: f.name, ext: f.ext })),
      ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    if (promptOverride === null) {
      setComposerText('');
      setAttachedImages([]);
      setAttachedFiles([]);
      if (composerInputRef.current) composerInputRef.current.style.height = 'auto';
    }
    scrollFeedToBottom();

    try {
      setProcessing(true);
      setProcessingStage('Analyzing your description and uploaded documents...');

      const stageTimer1 = setTimeout(() => {
        setProcessingStage('Inspecting photographs and placing them in the SRIT template...');
      }, 1100);
      const stageTimer2 = setTimeout(() => {
        setProcessingStage('Generating PDF and editable Word report from original SRIT template...');
      }, 2400);

      const fd = new FormData();
      fd.append('message', textToSend);
      fd.append(
        'conversation_history',
        JSON.stringify(
          chatMessages.map((m) => ({
            role: m.role,
            text: m.text || ''
          }))
        )
      );
      fd.append('existing_report_data', JSON.stringify({ ...reportData, outcomeMapping }));
      submittedImgs.forEach((im) => fd.append('images', im.file));
      submittedFiles.forEach((f) => fd.append('files', f.file));

      const res = await api.converseEventReport(fd);
      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);

      const d = res?.data;
      if (!d) throw new Error('STIC AI did not return a valid report response.');

      if (d.reportData) {
        setReportData(normalizeEventReportData(d.reportData));
        setEditorSyncVersion((v) => v + 1);
      }
      if (d.compiledPdf) setCompiledPdf(d.compiledPdf);
      if (d.compiledDocx) setCompiledDocx(d.compiledDocx);
      if (d.transferSignature) setTransferSignature(d.transferSignature);
      setNeedsRecompile(false);

      const aiMsg = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        text: d.assistantReply || 'Event report generated cleanly using the original SRIT Event Report Template.',
        placementsSummary: Array.isArray(d.placementsSummary) ? d.placementsSummary : [],
        missingFields: Array.isArray(d.missingFields) ? d.missingFields : [],
        pageCount: d.pageCount || paginatedPreview.totalPages,
        ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setChatMessages((prev) => [...prev, aiMsg]);
      scrollFeedToBottom();
      showToast('success', 'SRIT Event Report Ready', `Compiled ${aiMsg.pageCount} page(s) using original SRIT template.`);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          isError: true,
          text: err.message || 'Could not process this request. Please verify details and try again.',
          ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      scrollFeedToBottom();
      showToast('error', 'Generation Failed', err.message || 'Could not generate report.');
    } finally {
      setProcessing(false);
      setProcessingStage('');
    }
  };

  // Action 1: SAVE (Saves conversation, attachments snapshot & compiled template draft)
  const handleSaveSession = async () => {
    const cleanTitle =
      String(reportData.title || '').trim() ||
      (chatMessages[0]?.text ? chatMessages[0].text.slice(0, 56) : 'STIC Event Report Draft');
    const serializedSession = JSON.stringify({
      chatMessages: chatMessages.map((m) => ({
        ...m,
        images: (m.images || []).map((im) => ({ name: im.name }))
      }))
    });

    const payload = {
      title: cleanTitle,
      category: 'Event Report Template',
      output_format: 'pdf',
      matter: serializedSession,
      outcome_mapping: outcomeMapping,
      report_data: reportData,
      generated_result: { compiledPdf, compiledDocx, transferSignature }
    };

    try {
      setSavingDraft(true);
      if (activeDraftId) {
        await api.updateDocumentDraft(activeDraftId, payload);
        showToast('success', 'Draft Updated', `Saved "${cleanTitle}" and all session inputs.`);
      } else {
        const res = await api.createDocumentDraft(payload);
        if (res?.data?.id) setActiveDraftId(res.data.id);
        showToast('success', 'Saved as Draft', `"${cleanTitle}" saved cleanly.`);
      }
      await fetchDrafts();
    } catch (err) {
      showToast('error', 'Save Failed', err.message || 'Could not save session draft.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleLoadDraft = (dr) => {
    if (!dr) return;
    setActiveDraftId(dr.id);
    if (dr.report_data) {
      setReportData(normalizeEventReportData(dr.report_data));
    } else {
      setReportData(createDefaultEventReportData());
    }
    setOutcomeMapping(normalizeOutcomeMapping(dr.outcome_mapping));

    let restoredChat = [];
    if (dr.matter) {
      try {
        const parsed = JSON.parse(dr.matter);
        if (Array.isArray(parsed?.chatMessages)) restoredChat = parsed.chatMessages;
      } catch {
        if (String(dr.matter).trim()) {
          restoredChat = [{ id: `u-${Date.now()}`, role: 'user', text: dr.matter, ts: 'Saved' }];
        }
      }
    }
    setChatMessages(restoredChat);
    setCompiledPdf(dr.generated_result?.compiledPdf || null);
    setCompiledDocx(dr.generated_result?.compiledDocx || null);
    setTransferSignature(dr.generated_result?.transferSignature || '');
    setIsDraftsModalOpen(false);
    showToast('success', 'Draft Restored', `Loaded "${dr.title}".`);
  };

  const handleDeleteDraft = async (draftId) => {
    try {
      await api.deleteDocumentDraft(draftId);
      if (Number(activeDraftId) === Number(draftId)) setActiveDraftId(null);
      await fetchDrafts();
      showToast('info', 'Draft Deleted', 'Removed saved draft.');
    } catch (err) {
      showToast('error', 'Delete Failed', err.message);
    }
  };

  const handleEditorReportChange = (nextData) => {
    setReportData(normalizeEventReportData(nextData));
    setNeedsRecompile(true);
    setCompiledPdf(null);
    setCompiledDocx(null);
  };

  const openDocumentEditor = (level = 'content') => {
    setEditorInitialLevel(level === 'template' ? 'template' : 'content');
    setEditorSyncVersion((v) => v + 1);
    setIsPreviewOpen(false);
    setIsEditTemplateOpen(true);
  };

  const handleOpenMasterTemplatePreview = async (mode = 'pdf') => {
    setMasterPreviewMode(mode);
    setIsMasterPreviewOpen(true);
    if (!masterPdfBlobUrl) {
      try {
        setMasterPdfLoading(true);
        const url = await api.fetchMasterTemplatePdfBlobUrl();
        blobUrlsRef.current.push(url);
        setMasterPdfBlobUrl(url);
      } catch (err) {
        showToast('error', 'Preview Error', err.message || 'Could not load Copy of REPORT_STIC.pdf');
      } finally {
        setMasterPdfLoading(false);
      }
    }
  };

  const handleSelectMasterTemplate = ({ openEditor = false, editLevel = 'content' } = {}) => {
    setActiveTemplateId('srit-official-master');
    setActiveTemplateLabel('SRIT Event Report Template (Official Master)');
    setReportData((prev) => ({
      ...prev,
      templateMeta: {
        ...DEFAULT_TEMPLATE_META,
        sectionTitles: { ...DEFAULT_TEMPLATE_META.sectionTitles },
        fieldLabels: { ...DEFAULT_TEMPLATE_META.fieldLabels }
      }
    }));
    setEditorSyncVersion((v) => v + 1);
    setNeedsRecompile(true);
    if (openEditor) {
      openDocumentEditor(editLevel);
    } else {
      setActiveTab('stic-ai');
      showToast('success', 'SRIT Master Template Selected', 'Copy of REPORT_STIC.pdf (6 pages) is active for your report.');
    }
  };

  const handleUseSavedTemplateVariant = (tpl, { openEditor = false, editLevel = 'content' } = {}) => {
    let parsedVariant = null;
    if (tpl?.default_matter) {
      try {
        parsedVariant = JSON.parse(tpl.default_matter);
      } catch {
        parsedVariant = null;
      }
    }
    setActiveTemplateId(`variant-${tpl.id}`);
    setActiveTemplateLabel(tpl.name);
    if (parsedVariant?.kind === 'srit_template_variant' && parsedVariant.templateMeta) {
      setReportData((prev) => ({
        ...prev,
        templateMeta: {
          ...DEFAULT_TEMPLATE_META,
          ...parsedVariant.templateMeta,
          templateName: tpl.name,
          isMasterProtected: false
        },
        organizedBy: prev.organizedBy || parsedVariant.organizedBy || 'CSE-STIC, Department of CSE',
        outcomes: Array.isArray(parsedVariant.outcomes) && parsedVariant.outcomes.length > 0 ? parsedVariant.outcomes : prev.outcomes
      }));
    } else {
      setReportData((prev) => ({
        ...prev,
        templateMeta: {
          ...DEFAULT_TEMPLATE_META,
          templateId: `tpl-${tpl.id}`,
          templateName: tpl.name,
          isMasterProtected: false,
          sectionTitles: {
            ...DEFAULT_TEMPLATE_META.sectionTitles,
            report: tpl.header_title || 'Event Report'
          }
        }
      }));
    }
    setEditorSyncVersion((v) => v + 1);
    setNeedsRecompile(true);
    if (openEditor) {
      openDocumentEditor(editLevel);
    } else {
      setActiveTab('stic-ai');
      showToast('success', 'Template Applied', `Using "${tpl.name}" for report generation.`);
    }
  };

  const handleUploadCustomTemplate = async (e) => {
    e.preventDefault();
    if (!tplUploadForm.file) {
      showToast('error', 'Template File Required', 'Choose a PDF, DOCX, or PPTX template file.');
      return;
    }
    try {
      setTplUploading(true);
      const fd = new FormData();
      if (tplUploadForm.name.trim()) fd.append('name', tplUploadForm.name.trim());
      fd.append('category', tplUploadForm.category || 'SRIT Custom Template');
      if (tplUploadForm.description.trim()) fd.append('description', tplUploadForm.description.trim());
      fd.append('file', tplUploadForm.file);
      await api.uploadCustomTemplate(fd);
      showToast('success', 'Template Uploaded', 'Saved and ready for reuse in Templates.');
      setIsTemplateUploadOpen(false);
      setTplUploadForm({ name: '', category: 'SRIT Custom Template', description: '', file: null });
      await fetchAllTemplates();
    } catch (err) {
      showToast('error', 'Template Upload Failed', err.message || 'Could not upload template.');
    } finally {
      setTplUploading(false);
    }
  };

  const handleDeleteSavedTemplate = async (id, isCustomFile = false) => {
    try {
      if (isCustomFile) {
        await api.deleteCustomTemplate(id);
      } else {
        await api.deleteTemplate(id);
      }
      await fetchAllTemplates();
      showToast('info', 'Template Deleted', 'Removed custom template.');
    } catch (err) {
      showToast('error', 'Delete Failed', err.message || 'Could not delete template.');
    }
  };

  const handleOpenCustomTemplateFile = async (tpl) => {
    try {
      const url = await api.fetchCustomTemplateBlobUrl(tpl.id);
      blobUrlsRef.current.push(url);
      setPreviewCustomTpl(tpl);
      setPreviewCustomTplUrl(url);
    } catch (err) {
      showToast('error', 'Preview Unavailable', err.message || 'Could not open template file.');
    }
  };

  const handleNewChat = () => {
    setActiveDraftId(null);
    const fresh = createDefaultEventReportData();
    if (reportData?.templateMeta) {
      fresh.templateMeta = {
        ...reportData.templateMeta,
        sectionTitles: { ...reportData.templateMeta.sectionTitles },
        fieldLabels: { ...reportData.templateMeta.fieldLabels }
      };
    }
    setReportData(fresh);
    setEditorSyncVersion((v) => v + 1);
    setOutcomeMapping(createEmptyOutcomeMapping());
    setChatMessages([]);
    setComposerText('');
    setAttachedImages([]);
    setAttachedFiles([]);
    setCompiledPdf(null);
    setCompiledDocx(null);
    setTransferSignature('');
    setNeedsRecompile(false);
    setActiveTab('stic-ai');
    showToast('info', 'New Report Session', `Started a clean report with "${activeTemplateLabel}".`);
  };

  // Compile exact PDF/DOCX cleanly on demand (respects manual Document Editor changes)
  const ensureCompiledExport = async (fmt) => {
    const cleanFmt = fmt === 'docx' ? 'docx' : 'pdf';
    const cached = cleanFmt === 'pdf' ? compiledPdf : compiledDocx;
    if (!needsRecompile && cached && (cached.api_download_url || cached.download_url)) {
      return cached;
    }
    const res = await api.exportEventReport({
      reportData: { ...reportData, outcomeMapping },
      format: cleanFmt,
      outcomeMapping,
      desiredFileName: reportData.title || 'CSE-STIC Event Report'
    });
    const exported = res?.data;
    if (!exported) throw new Error('Export failed.');
    if (cleanFmt === 'pdf') setCompiledPdf(exported);
    else setCompiledDocx(exported);
    setNeedsRecompile(false);
    return exported;
  };

  // Action 4: DOWNLOAD (PDF or Word .docx matching preview 1:1)
  const handleDownloadFormat = async (fmt) => {
    const cleanFmt = fmt === 'docx' ? 'docx' : 'pdf';
    if (!hasReportContent) {
      showToast('error', 'Nothing to Download', 'Generate a report first before downloading.');
      return;
    }

    try {
      setDownloadingFmt(cleanFmt);
      const exported = await ensureCompiledExport(cleanFmt);
      await api.downloadBinaryFile(exported.api_download_url || exported.download_url, exported.file_name, {
        fallbackUrl: exported.download_url,
        expectPdf: cleanFmt === 'pdf'
      });
      showToast('success', `${cleanFmt.toUpperCase()} Downloaded`, `Saved ${exported.file_name} to your device.`);
    } catch (err) {
      showToast('error', 'Download Failed', err.message || `Could not download ${cleanFmt.toUpperCase()}.`);
    } finally {
      setDownloadingFmt('');
    }
  };

  // Action 5: TRANSFER TO PROGRAM DOCUMENT (Exact Completed Document Preservation)
  const handleOpenTransferModal = () => {
    if (!hasReportContent) {
      showToast('error', 'Generate Report First', 'Generate or edit a report before transferring to Program Documents.');
      return;
    }
    if (isAlreadyTransferred && !needsRecompile) {
      showToast('info', 'Already Transferred', 'This exact completed report is already saved in Program Documents.');
      return;
    }
    const titleLower = String(reportData.title || '').trim().toLowerCase();
    const matched = programsList.find(
      (p) => titleLower && (String(p.name || '').toLowerCase() === titleLower || titleLower.includes(String(p.name || '').toLowerCase()))
    );
    setTransferProgramId(matched ? String(matched.id) : '');
    setTransferSearch('');
    setIsTransferDropdownOpen(false);
    setIsTransferModalOpen(true);
  };

  const handleConfirmTransfer = async () => {
    if (!transferProgramId) {
      showToast('error', 'Select Program / Event', 'Please select the event under which this completed report should be stored.');
      return;
    }

    try {
      setTransferring(true);
      const exactPdf = await ensureCompiledExport('pdf');
      await api.transferReportToProgram({
        program_id: transferProgramId,
        title: reportData.title || exactPdf.title || 'CSE-STIC Event Report',
        compiledPdf: exactPdf,
        compiledDocx,
        reportData,
        outcomeMapping,
        transferSignature: needsRecompile ? `${exactPdf.disk_file_name || exactPdf.file_name}` : transferSignature
      });
      const sig = needsRecompile ? `${exactPdf.disk_file_name || exactPdf.file_name}` : transferSignature;
      if (sig) {
        setTransferSignature(sig);
        setTransferredSignatures((prev) => {
          const next = new Set(prev);
          next.add(sig);
          return next;
        });
      }
      await fetchProgramDocuments();
      setIsTransferModalOpen(false);
      showToast('success', 'Transferred to Program Documents', 'Completed report transferred intact with original formatting and photographs.');
    } catch (err) {
      showToast('error', 'Transfer Failed', err.message || 'Could not transfer document to Program Documents.');
    } finally {
      setTransferring(false);
    }
  };

  // Program Documents Archive Handlers
  const handleProgramDocUpload = async (e) => {
    e.preventDefault();
    if (!docForm.program_id) {
      showToast('error', 'Program Required', 'Please select which Program this document belongs to.');
      return;
    }
    if (!docForm.file) {
      showToast('error', 'File Required', 'Please choose a document file to upload.');
      return;
    }

    try {
      setDocUploading(true);
      const fd = new FormData();
      if (docForm.program_id !== '__general__') {
        fd.append('program_id', docForm.program_id);
      }
      if (docForm.title.trim()) fd.append('title', docForm.title.trim());
      fd.append('category', docForm.category || 'Report');
      if (docForm.description.trim()) fd.append('description', docForm.description.trim());
      fd.append('file', docForm.file);

      await api.uploadDocument(fd);
      showToast('success', 'Document Uploaded', 'Saved to Program Documents.');
      setIsDocUploadOpen(false);
      setDocForm({ program_id: '', title: '', category: 'Report', description: '', file: null });
      fetchProgramDocuments();
    } catch (err) {
      showToast('error', 'Upload Failed', err.message);
    } finally {
      setDocUploading(false);
    }
  };

  const handleDeleteProgramDoc = async (docId) => {
    if (!window.confirm('Delete this document?')) return;
    try {
      await api.deleteDocument(docId);
      showToast('success', 'Document Deleted', 'Document removed.');
      fetchProgramDocuments();
    } catch (err) {
      showToast('error', 'Delete Failed', err.message);
    }
  };

  const handleOpenDocument = async (doc) => {
    setViewerDoc(doc);
    setViewerLoading(true);
    setViewerData(null);
    if (viewerBlobUrl && viewerBlobUrl.startsWith('blob:')) {
      URL.revokeObjectURL(viewerBlobUrl);
    }
    setViewerBlobUrl('');

    try {
      const previewRes = await api.previewDocument(doc.id);
      const payload = previewRes.data;
      setViewerData(payload);

      if (payload.previewType === 'pdf' || payload.previewType === 'image' || payload.previewType === 'html') {
        const blobUrl = await api.fetchDocumentBlobUrl(doc.id);
        setViewerBlobUrl(blobUrl);
      }
    } catch (err) {
      showToast('error', 'Could Not Open Document', err.message);
      setViewerData({ previewType: 'error', errorMessage: err.message });
    } finally {
      setViewerLoading(false);
    }
  };

  const closeViewer = () => {
    if (viewerBlobUrl && viewerBlobUrl.startsWith('blob:')) {
      URL.revokeObjectURL(viewerBlobUrl);
    }
    setViewerBlobUrl('');
    setViewerDoc(null);
    setViewerData(null);
  };

  const handleSafeProgramDocDownload = async (doc) => {
    try {
      await api.downloadDocumentById(doc);
    } catch (err) {
      showToast('error', 'Download Failed', err.message || 'Could not download document.');
    }
  };

  return (
    <div className="page-container stic-chatgpt-docs-module" data-testid="content-documentation-module">
      {/* CLEAN MINIMAL HEADER */}
      <header className="docs-minimal-header no-print">
        <div className="docs-header-brand">
          <div className="docs-header-icon">
            <FileText size={20} />
          </div>
          <div>
            <h1>Content &amp; Documentation</h1>
            <div className="docs-header-sub">
              <span>STIC AI Event Report Assistant · SRIT Official Template</span>
              {reportData.title && (
                <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                  {reportData.title}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="docs-header-controls">
          <div className="docs-view-switcher" role="tablist" aria-label="Content and Documentation Views">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'stic-ai'}
              className={`docs-switch-btn ${activeTab === 'stic-ai' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('stic-ai')}
              data-testid="tab-stic-ai"
            >
              <Bot size={15} />
              <span>STIC AI</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'templates'}
              className={`docs-switch-btn ${activeTab === 'templates' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('templates')}
              data-testid="tab-templates"
            >
              <LayoutTemplate size={15} />
              <span>Templates ({1 + savedTemplates.filter((t) => { try { return JSON.parse(t.default_matter || '{}').kind === 'srit_template_variant'; } catch { return false; } }).length + customTemplates.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'program-docs'}
              className={`docs-switch-btn ${activeTab === 'program-docs' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('program-docs')}
              data-testid="tab-program-docs"
            >
              <FolderOpen size={15} />
              <span>Program Documents ({programDocs.length})</span>
            </button>
          </div>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setIsDraftsModalOpen(true)}
            data-testid="open-drafts-btn"
          >
            <History size={14} />
            <span>Drafts ({draftsList.length})</span>
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleNewChat}
            data-testid="new-chat-btn"
          >
            <FilePlus2 size={14} />
            <span>New Report</span>
          </button>

          {activeTab === 'templates' && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setIsTemplateUploadOpen(true)}
              data-testid="open-upload-template-btn"
            >
              <Upload size={14} />
              <span>Upload Template</span>
            </button>
          )}
          {activeTab === 'program-docs' && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setDocForm({ program_id: selectedProgramFilter || '', title: '', category: 'Report', description: '', file: null });
                setIsDocUploadOpen(true);
              }}
            >
              <Upload size={14} />
              <span>Upload Document</span>
            </button>
          )}
        </div>
      </header>

      {/* ================================================================== */}
      {/* FULL-FEATURED SRIT DOCUMENT EDITOR WORKSPACE (INLINE, NO OVERLAP)  */}
      {/* ================================================================== */}
      {isEditTemplateOpen ? (
        <div
          data-testid="document-editor-modal"
          style={{
            borderRadius: '18px',
            background: 'var(--card-bg, #ffffff)',
            border: '1px solid rgba(15, 23, 42, 0.12)',
            boxShadow: '0 8px 28px -10px rgba(15, 23, 42, 0.12)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
              padding: '12px 18px',
              borderBottom: '1px solid rgba(15, 23, 42, 0.08)',
              background: 'rgba(234, 88, 12, 0.04)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>SRIT Event Report Document Editor</h3>
              <span className="badge badge-info" style={{ fontSize: '0.72rem' }}>
                {activeTemplateLabel}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setIsEditTemplateOpen(false);
                  setIsPreviewOpen(true);
                }}
              >
                <Eye size={14} /> Apply &amp; Preview All Pages
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setIsEditTemplateOpen(false)}
                data-testid="close-document-editor-btn"
              >
                <X size={14} /> Back to Workspace
              </button>
            </div>
          </div>
          <div style={{ padding: '14px', overflowX: 'auto' }}>
            <EventReportTemplateEditor
              allPrograms={programsList}
              outcomeMapping={outcomeMapping}
              onOutcomeMappingChange={setOutcomeMapping}
              showToast={showToast}
              onSavedToProgramDocs={fetchProgramDocuments}
              externalReportData={reportData}
              onExternalReportDataChange={handleEditorReportChange}
              externalSyncVersion={editorSyncVersion}
              initialEditLevel={editorInitialLevel}
              canEditTemplate={true}
              hideRightAiNotesPanel={true}
              onSaveAsTemplateCopy={fetchAllTemplates}
            />
          </div>
        </div>
      ) : null}

      {/* ================================================================== */}
      {/* 1. CHATGPT-STYLE EVENT REPORT GENERATION SYSTEM                    */}
      {/* ================================================================== */}
      {!isEditTemplateOpen && activeTab === 'stic-ai' && (
        <>
          {/* ACTIVE SELECTED TEMPLATE BANNER + DIRECT EDITOR ENTRY */}
          <div className="docs-active-template-strip no-print" data-testid="active-template-strip">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <ShieldCheck size={16} color="#ea580c" />
              <span>
                Active Template: <strong>{activeTemplateLabel}</strong>
                {activeTemplateId === 'srit-official-master' ? ' · Copy of REPORT_STIC.pdf (6 Pages · Protected Master)' : ''}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => handleOpenMasterTemplatePreview('pdf')}
                data-testid="strip-preview-master-btn"
              >
                <Eye size={13} /> View SRIT Template (6 Pages)
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setActiveTab('templates')}
                data-testid="strip-change-template-btn"
              >
                <LayoutTemplate size={13} /> Switch Template
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => openDocumentEditor('content')}
                data-testid="open-document-editor-btn"
              >
                <Edit3 size={13} /> Open Document Editor
              </button>
            </div>
          </div>

          {/* ONLY FIVE ESSENTIAL DOCUMENT ACTIONS */}
          <div className="docs-five-actions-bar no-print" data-testid="five-essential-actions">
            <div className="docs-actions-group">
              {/* 1. SAVE */}
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleSaveSession}
                disabled={savingDraft || processing}
                data-testid="action-save-btn"
              >
                <Save size={14} />
                <span>{savingDraft ? 'Saving...' : 'Save'}</span>
              </button>

              {/* 2. GENERATE REPORT */}
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleSendOrGenerate()}
                disabled={processing}
                data-testid="action-generate-btn"
              >
                {processing ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
                <span>{processing ? 'Generating...' : 'Generate Report'}</span>
              </button>

              {/* 3. PREVIEW */}
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setIsPreviewOpen(true)}
                disabled={!hasReportContent}
                data-testid="action-preview-btn"
              >
                <Eye size={14} />
                <span>Preview ({paginatedPreview.totalPages})</span>
              </button>

              {/* 4. DOWNLOAD (PDF & Word) */}
              <div className="docs-download-split" data-testid="action-download-group">
                <span className="docs-download-split-label">
                  <Download size={13} /> Download
                </span>
                <button
                  type="button"
                  className="docs-download-fmt-btn"
                  onClick={() => handleDownloadFormat('pdf')}
                  disabled={!hasReportContent || Boolean(downloadingFmt)}
                  data-testid="action-download-pdf-btn"
                >
                  {downloadingFmt === 'pdf' ? '...' : 'PDF'}
                </button>
                <button
                  type="button"
                  className="docs-download-fmt-btn"
                  onClick={() => handleDownloadFormat('docx')}
                  disabled={!hasReportContent || Boolean(downloadingFmt)}
                  data-testid="action-download-docx-btn"
                >
                  {downloadingFmt === 'docx' ? '...' : 'Word (.docx)'}
                </button>
              </div>
            </div>

            {/* 5. TRANSFER TO PROGRAM DOCUMENT */}
            <button
              type="button"
              className={`docs-transfer-btn ${isAlreadyTransferred ? 'is-done' : ''}`}
              onClick={handleOpenTransferModal}
              disabled={!hasReportContent || transferring}
              data-testid="action-transfer-btn"
            >
              {isAlreadyTransferred ? <CheckCircle2 size={15} /> : <FolderUp size={15} />}
              <span>
                {isAlreadyTransferred ? 'TRANSFERRED TO PROGRAM DOCUMENT' : 'TRANSFER TO PROGRAM DOCUMENT'}
              </span>
            </button>
          </div>

          {/* CENTRAL CHATGPT CONVERSATION SHELL */}
          <div className="docs-chat-shell no-print">
            <div ref={chatFeedRef} className="docs-chat-feed" data-testid="stic-chat-feed">
              <div className="docs-chat-feed-inner">
                {chatMessages.length === 0 ? (
                  <div className="docs-welcome-empty">
                    <div className="docs-welcome-badge">
                      <Bot size={26} />
                    </div>
                    <h2>STIC AI · Event Report Generator</h2>
                    <p>
                      Describe your event and attach photographs or supporting files (PDF, DOCX, DOC).
                      I will populate the original SRIT Event Report Template and prepare your PDF and editable Word report.
                    </p>
                    <div className="docs-prompt-examples">
                      <button
                        type="button"
                        className="docs-example-chip"
                        onClick={() =>
                          setComposerText(
                            'Generate an event report for Sustainathon. It was a hackathon organized by the CSE department. Include event activities, outcomes, participation details and highlights.'
                          )
                        }
                      >
                        &ldquo;Generate an event report for Sustainathon organized by the CSE department...&rdquo;
                      </button>
                      <button
                        type="button"
                        className="docs-example-chip"
                        onClick={() =>
                          setComposerText(
                            'Create a report for our AI & Green Computing Workshop held by CSE-STIC with attached event photos and feedback.'
                          )
                        }
                      >
                        &ldquo;Create a report for our AI &amp; Green Computing Workshop with attached photos...&rdquo;
                      </button>
                    </div>
                  </div>
                ) : (
                  chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`docs-msg-row ${msg.role === 'user' ? 'is-user' : 'is-assistant'}`}
                    >
                      <div className={`docs-msg-bubble ${msg.role === 'user' ? 'is-user' : 'is-assistant'}`}>
                        <div className="docs-msg-head">
                          <span>{msg.role === 'user' ? 'You' : 'STIC AI'}</span>
                          <span>{msg.ts}</span>
                        </div>
                        {renderCleanChatContent(msg.text)}

                        {Array.isArray(msg.images) && msg.images.length > 0 && (
                          <div className="docs-msg-attachments-imgs">
                            {msg.images.map((im, idx) =>
                              im.previewUrl ? (
                                <img key={`m-img-${idx}`} src={im.previewUrl} alt={im.name} />
                              ) : (
                                <span key={`m-img-${idx}`} className="docs-msg-file-pill">
                                  <ImagePlus size={12} /> {im.name}
                                </span>
                              )
                            )}
                          </div>
                        )}

                        {Array.isArray(msg.files) && msg.files.length > 0 && (
                          <div className="docs-msg-attachments-files">
                            {msg.files.map((f, idx) => (
                              <span key={`m-f-${idx}`} className="docs-msg-file-pill">
                                <Paperclip size={12} /> {f.name}
                              </span>
                            ))}
                          </div>
                        )}

                        {Array.isArray(msg.placementsSummary) && msg.placementsSummary.length > 0 && (
                          <div className="docs-placement-pills">
                            {msg.placementsSummary.map((p, idx) => (
                              <span key={`pl-${idx}`} className="docs-placement-pill">
                                {p}
                              </span>
                            ))}
                          </div>
                        )}

                        {Array.isArray(msg.missingFields) && msg.missingFields.length > 0 && (
                          <div style={{ marginTop: '8px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            Optional fields left blank (share if available): {msg.missingFields.join(', ')}
                          </div>
                        )}

                        {msg.role === 'assistant' && !msg.isError && hasReportContent && (
                          <div className="docs-msg-actions-row">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => openDocumentEditor('content')}
                              data-testid="msg-open-editor-btn"
                            >
                              <Edit3 size={13} /> Edit Document
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => setIsPreviewOpen(true)}
                            >
                              <Eye size={13} /> Preview ({msg.pageCount || paginatedPreview.totalPages} Pages)
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleDownloadFormat('pdf')}
                            >
                              <Download size={13} /> PDF
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleDownloadFormat('docx')}
                            >
                              <Download size={13} /> Word (.docx)
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}

                {processing && (
                  <div className="docs-processing-card" data-testid="processing-indicator">
                    <Loader2 size={18} className="spin" />
                    <span>{processingStage || 'Generating report using original SRIT template...'}</span>
                  </div>
                )}
              </div>
            </div>

            {/* CHATGPT-STYLE MESSAGE COMPOSER */}
            <div className="docs-composer-dock">
              <div
                className={`docs-composer-box ${isComposerDragOver ? 'is-drag-over' : ''}`}
                data-testid="stic-chat-composer"
                onDragEnter={(e) => {
                  e.preventDefault();
                  setIsComposerDragOver(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsComposerDragOver(true);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) setIsComposerDragOver(false);
                }}
                onDrop={handleComposerDrop}
              >
                <input
                  ref={imagePickerRef}
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    handleAddImages(e.target.files);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={filePickerRef}
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.pptx,.txt,.md,.csv"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    handleAddFiles(e.target.files);
                    e.target.value = '';
                  }}
                />

                {(attachedImages.length > 0 || attachedFiles.length > 0) && (
                  <div className="docs-composer-attachments">
                    {attachedImages.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }} data-testid="composer-image-previews">
                        {attachedImages.map((im) => (
                          <div key={im.id} className="docs-thumb-wrap">
                            <img src={im.previewUrl} alt={im.name} title={im.name} />
                            <button
                              type="button"
                              className="docs-attach-remove-btn"
                              onClick={() => handleRemoveAttachedImage(im.id)}
                              aria-label={`Remove image ${im.name}`}
                              title="Remove photograph"
                            >
                              <X size={11} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {attachedFiles.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }} data-testid="composer-file-previews">
                        {attachedFiles.map((f) => (
                          <span key={f.id} className="docs-file-chip">
                            <FileText size={13} color="#ea580c" />
                            <span>{f.name}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveAttachedFile(f.id)}
                              aria-label={`Remove file ${f.name}`}
                              title="Remove file"
                            >
                              <X size={12} />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <textarea
                  ref={composerInputRef}
                  className="docs-composer-textarea"
                  rows={2}
                  data-testid="composer-text-input"
                  value={composerText}
                  onChange={(e) => {
                    setComposerText(e.target.value);
                    adjustTextareaHeight();
                  }}
                  onPaste={handleComposerPaste}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendOrGenerate();
                    }
                  }}
                  disabled={processing}
                  placeholder="Describe your event and what you want in your report..."
                />

                <div className="docs-composer-bottom">
                  <div className="docs-composer-tools">
                    <button
                      type="button"
                      className="docs-icon-attach-btn"
                      onClick={() => imagePickerRef.current?.click()}
                      disabled={processing}
                      data-testid="attach-images-btn"
                      title="Attach event photographs"
                    >
                      <ImagePlus size={15} color="#ea580c" />
                      <span>Photos</span>
                    </button>
                    <button
                      type="button"
                      className="docs-icon-attach-btn"
                      onClick={() => filePickerRef.current?.click()}
                      disabled={processing}
                      data-testid="attach-files-btn"
                      title="Attach supporting files (PDF, DOCX, DOC, TXT)"
                    >
                      <Paperclip size={15} color="#ea580c" />
                      <span>Files</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    className="docs-generate-submit-btn"
                    onClick={() => handleSendOrGenerate()}
                    disabled={processing}
                    data-testid="composer-generate-btn"
                  >
                    {processing ? <Loader2 size={15} className="spin" /> : <Send size={14} />}
                    <span>{processing ? 'Processing...' : 'Generate'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ================================================================== */}
      {/* 2. TEMPLATES SECTION (OFFICIAL COPY OF REPORT_STIC.PDF + CUSTOM)   */}
      {/* ================================================================== */}
      {!isEditTemplateOpen && activeTab === 'templates' && (
        <div className="docs-templates-workspace" data-testid="templates-section-view">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 style={{ fontSize: '1.12rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                Official SRIT Event Report &amp; Saved Templates
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', margin: '3px 0 0' }}>
                Select a template for STIC AI, preview all 6 pages, customize derivative copies safely, or upload additional templates.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setIsTemplateUploadOpen(true)}
              data-testid="templates-upload-btn"
            >
              <Upload size={14} /> Upload Additional Template
            </button>
          </div>

          {/* OFFICIAL PROTECTED MASTER CARD — Copy of REPORT_STIC.pdf */}
          <div className="docs-master-template-card" data-testid="master-template-card">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span
                  className="badge"
                  style={{
                    background: '#ea580c',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.7rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Lock size={11} /> Protected Official SRIT Master
                </span>
                <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>Default · 6 A4 Pages</span>
                {activeTemplateId === 'srit-official-master' && (
                  <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>Selected Active</span>
                )}
              </div>

              <h4 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: 'var(--text-main)' }}>
                SRIT Event Report Template (Copy of REPORT_STIC.pdf)
              </h4>
              <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                Complete 6-page official Srinivasa Ramanujan Institute of Technology format:
                <strong> 1. Event Report &amp; Brief Report</strong> · <strong>2. CSE-STIC Outcomes &amp; CO–PO/PSO Mapping</strong> ·{' '}
                <strong>3. Permission Letter</strong> · <strong>4. Event Flyer</strong> · <strong>5. Pictures of Event (Fig 1.1–1.2+)</strong> ·{' '}
                <strong>6. Feedback Form &amp; Signatures</strong>.
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => handleOpenMasterTemplatePreview('pdf')}
                data-testid="preview-master-6pages-btn"
              >
                <Eye size={14} /> Preview All 6 Pages
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => handleSelectMasterTemplate({ openEditor: true, editLevel: 'template' })}
                data-testid="open-master-template-editor-btn"
              >
                <Edit3 size={14} /> Template Editing Tools
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => api.downloadMasterTemplatePdf().catch((err) => showToast('error', 'Download Failed', err.message))}
              >
                <Download size={14} /> Copy of REPORT_STIC.pdf
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleSelectMasterTemplate({ openEditor: false })}
                data-testid="use-master-template-btn"
              >
                <Sparkles size={14} /> Use for New Report
              </button>
            </div>
          </div>

          {/* SAVED SRIT VARIANTS & UPLOADED TEMPLATES */}
          <div>
            <h4 style={{ fontSize: '0.96rem', fontWeight: 700, margin: '0 0 10px', color: 'var(--text-main)' }}>
              Saved &amp; Uploaded Templates
            </h4>

            {templatesLoading ? (
              <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading templates...</div>
            ) : (
              <div className="docs-templates-grid">
                {/* Saved SRIT Template Variants */}
                {savedTemplates
                  .filter((tpl) => {
                    try {
                      return JSON.parse(tpl.default_matter || '{}').kind === 'srit_template_variant';
                    } catch {
                      return false;
                    }
                  })
                  .map((tpl) => {
                    const isSelected = activeTemplateId === `variant-${tpl.id}`;
                    return (
                      <div key={`var-${tpl.id}`} className="docs-template-card" data-testid={`saved-variant-card-${tpl.id}`}>
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                            <span className="badge badge-info" style={{ fontSize: '0.68rem' }}>SRIT Variant · Editable Copy</span>
                            {isSelected && <span className="badge badge-success" style={{ fontSize: '0.68rem' }}>Selected</span>}
                          </div>
                          <strong style={{ fontSize: '0.95rem', display: 'block', marginBottom: '4px' }}>{tpl.name}</strong>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            {tpl.header_subtitle || 'Derived safely from Official SRIT Master'}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleUseSavedTemplateVariant(tpl, { openEditor: false })}
                          >
                            Use Template
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => handleUseSavedTemplateVariant(tpl, { openEditor: true, editLevel: 'template' })}
                          >
                            <Edit3 size={13} /> Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDeleteSavedTemplate(tpl.id, false)}
                            title="Delete saved template copy"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                {/* User Uploaded Custom Templates (PDF, DOCX, PPTX) */}
                {customTemplates.map((ct) => (
                  <div key={`ct-${ct.id}`} className="docs-template-card" data-testid={`custom-template-card-${ct.id}`}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                        <span className="badge badge-info" style={{ fontSize: '0.68rem' }}>
                          {String(ct.file_type || 'FILE').toUpperCase()} · {ct.category || 'Uploaded Template'}
                        </span>
                      </div>
                      <strong style={{ fontSize: '0.95rem', display: 'block', marginBottom: '4px' }}>{ct.name}</strong>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {ct.original_filename}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleOpenCustomTemplateFile(ct)}
                      >
                        <Eye size={13} /> Preview
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => api.downloadCustomTemplateById(ct).catch((err) => showToast('error', 'Download Failed', err.message))}
                      >
                        <Download size={13} /> Download
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDeleteSavedTemplate(ct.id, true)}
                        title="Delete uploaded template"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}

                {savedTemplates.filter((t) => {
                  try { return JSON.parse(t.default_matter || '{}').kind === 'srit_template_variant'; } catch { return false; }
                }).length === 0 && customTemplates.length === 0 && (
                  <div className="docs-template-card" style={{ borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                      No custom templates uploaded yet. Click <strong>Upload Additional Template</strong> or save a customized copy in Template Editing mode.
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* 3. PROGRAM DOCUMENTS ARCHIVE                                       */}
      {/* ================================================================== */}
      {!isEditTemplateOpen && activeTab === 'program-docs' && (
        <div data-testid="program-documents-view">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                Program Documents &amp; Archives ({programDocs.length})
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', margin: '3px 0 0' }}>
                Click any report filename to inspect it cleanly on A4 paper or download its completed file.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                className="filter-select"
                value={selectedProgramFilter}
                onChange={(e) => setSelectedProgramFilter(e.target.value)}
              >
                <option value="">All Programs ({programsList.length})</option>
                {programsList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.program_code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {docsLoading ? (
            <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading documents...</div>
          ) : programDocs.length === 0 ? (
            <div className="stic-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-subtle)' }}>
              No documents found. Generate a report with STIC AI and click Transfer to Program Document.
            </div>
          ) : (
            <div className="table-responsive stic-card" style={{ padding: 0 }}>
              <table className="stic-table">
                <thead>
                  <tr>
                    <th>Document Title</th>
                    <th>Program / Event</th>
                    <th>Category</th>
                    <th>File (Click to Open)</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {programDocs.map((doc) => (
                    <tr key={doc.id}>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{doc.title}</div>
                        {doc.description && (
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-subtle)' }}>{doc.description}</div>
                        )}
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--primary-light)', fontWeight: 600 }}>
                        {doc.program_name ? `${doc.program_name} (${doc.program_code})` : 'General STIC'}
                      </td>
                      <td>
                        <span className="badge badge-info">{doc.category}</span>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => handleOpenDocument(doc)}
                          title="Click to open document"
                          data-testid={`open-program-doc-${doc.id}`}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            color: '#ea580c',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                            textDecoration: 'underline',
                            textUnderlineOffset: '3px',
                            textAlign: 'left'
                          }}
                        >
                          <FileText size={14} />
                          <span>{doc.file_name}</span>
                        </button>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => handleOpenDocument(doc)}
                          >
                            <Eye size={13} /> Open
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleSafeProgramDocDownload(doc)}
                          >
                            <Download size={13} /> Download
                          </button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleDeleteProgramDoc(doc.id)}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ================================================================== */}
      {/* PREVIEW FULL SRIT EVENT REPORT MODAL                               */}
      {/* ================================================================== */}
      {isPreviewOpen && (
        <div
          className="modal-overlay a4-preview-overlay"
          data-testid="full-report-preview-modal"
          onClick={() => setIsPreviewOpen(false)}
        >
          <div className="modal-card a4-preview-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header no-print">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <CheckCircle2 size={20} color="#16a34a" />
                <h3 style={{ margin: 0, fontSize: '1.02rem' }}>
                  {reportData.title || 'SRIT Event Report'} · Preview ({paginatedPreview.totalPages} A4 Pages)
                </h3>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => openDocumentEditor('content')}
                  data-testid="preview-open-editor-btn"
                >
                  <Edit3 size={14} /> Open in Document Editor
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleDownloadFormat('pdf')}
                  disabled={Boolean(downloadingFmt)}
                >
                  <Download size={14} /> Download PDF
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleDownloadFormat('docx')}
                  disabled={Boolean(downloadingFmt)}
                >
                  <Download size={14} /> Download Word (.docx)
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()}>
                  <Printer size={14} /> Print
                </button>
                <button type="button" className="btn-icon" onClick={() => setIsPreviewOpen(false)} aria-label="Close Preview">
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="modal-body a4-preview-body">
              <div className="a4-preview-pages">
                <A4PaginatedPreview
                  reportData={reportData}
                  outcomeMapping={outcomeMapping}
                  paginatedResult={paginatedPreview}
                  zoom={1}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* OFFICIAL 6-PAGE SRIT MASTER TEMPLATE PREVIEW (COPY OF REPORT_STIC.PDF) */}
      {isMasterPreviewOpen && (() => {
        const blankFrameSvg =
          'data:image/svg+xml;utf8,' +
          encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="440"><rect x="2" y="2" width="796" height="436" fill="#ffffff" stroke="#94a3b8" stroke-width="2"/><text x="400" y="225" font-family="Arial,sans-serif" font-size="18" fill="#64748b" text-anchor="middle">Event Photograph Frame</text></svg>'
          );
        const masterStructurePreviewData = {
          ...createDefaultEventReportData(),
          eventPictures: [
            { id: 'bp-1', imageDataUrl: blankFrameSvg, width: 800, height: 440, caption: '' },
            { id: 'bp-2', imageDataUrl: blankFrameSvg, width: 800, height: 440, caption: '' }
          ]
        };
        return (
        <div
          className="modal-overlay a4-preview-overlay"
          style={{ zIndex: 1380 }}
          data-testid="master-template-preview-modal"
          onClick={() => setIsMasterPreviewOpen(false)}
        >
          <div className="modal-card a4-preview-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header no-print">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <ShieldCheck size={20} color="#ea580c" />
                <h3 style={{ margin: 0, fontSize: '1.02rem' }}>
                  Copy of REPORT_STIC.pdf · Official SRIT Master Template (6 Pages)
                </h3>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${masterPreviewMode === 'pdf' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setMasterPreviewMode('pdf')}
                >
                  Original Uploaded PDF (6 Pages)
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${masterPreviewMode === 'interactive' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setMasterPreviewMode('interactive')}
                >
                  6-Page Template Structure
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setIsMasterPreviewOpen(false);
                    handleSelectMasterTemplate({ openEditor: false });
                  }}
                >
                  <Sparkles size={14} /> Use in STIC AI
                </button>
                <button type="button" className="btn-icon" onClick={() => setIsMasterPreviewOpen(false)}>
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="modal-body a4-preview-body">
              {masterPreviewMode === 'pdf' ? (
                <div className="program-doc-a4-sheet" style={{ width: 'min(920px, 100%)' }}>
                  {masterPdfLoading ? (
                    <div style={{ padding: '60px', textAlign: 'center', color: '#475569' }}>Loading Copy of REPORT_STIC.pdf...</div>
                  ) : masterPdfBlobUrl ? (
                    <iframe
                      src={masterPdfBlobUrl}
                      title="Copy of REPORT_STIC.pdf"
                      style={{ width: '100%', height: '78vh', border: 'none', background: '#ffffff', display: 'block' }}
                    />
                  ) : (
                    <div style={{ padding: '40px', textAlign: 'center', color: '#475569' }}>Unable to load PDF stream.</div>
                  )}
                </div>
              ) : (
                <div className="a4-preview-pages">
                  <A4PaginatedPreview
                    reportData={masterStructurePreviewData}
                    outcomeMapping={createEmptyOutcomeMapping()}
                    zoom={0.95}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
        );
      })()}

      {/* UPLOAD ADDITIONAL TEMPLATE MODAL */}
      {isTemplateUploadOpen && (
        <div
          className="modal-overlay"
          style={{ zIndex: 1400 }}
          data-testid="upload-template-modal"
          onClick={() => !tplUploading && setIsTemplateUploadOpen(false)}
        >
          <div className="modal-card" style={{ maxWidth: '500px', width: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Upload Additional Template</h3>
              <button type="button" className="btn-icon" onClick={() => !tplUploading && setIsTemplateUploadOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleUploadCustomTemplate}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="form-group">
                  <label className="form-label" style={{ fontWeight: 600 }}>Template Name</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. SRIT Workshop Report Template"
                    value={tplUploadForm.name}
                    onChange={(e) => setTplUploadForm({ ...tplUploadForm, name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontWeight: 600 }}>Template File (.pdf, .docx, .pptx) *</label>
                  <input
                    type="file"
                    required
                    accept=".pdf,.docx,.pptx"
                    className="form-control"
                    onChange={(e) => setTplUploadForm({ ...tplUploadForm, file: e.target.files?.[0] || null })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontWeight: 600 }}>Category</label>
                  <input
                    type="text"
                    className="form-control"
                    value={tplUploadForm.category}
                    onChange={(e) => setTplUploadForm({ ...tplUploadForm, category: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" disabled={tplUploading} onClick={() => setIsTemplateUploadOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={tplUploading} data-testid="confirm-upload-template-btn">
                  <Upload size={14} /> {tplUploading ? 'Uploading...' : 'Save Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PREVIEW CUSTOM UPLOADED TEMPLATE MODAL */}
      {previewCustomTpl && (
        <div
          className="modal-overlay"
          style={{ zIndex: 1410 }}
          onClick={() => setPreviewCustomTpl(null)}
        >
          <div className="modal-card modal-lg" style={{ maxWidth: '900px', width: '92vw', maxHeight: '90vh' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>{previewCustomTpl.name} ({previewCustomTpl.original_filename})</h3>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => api.downloadCustomTemplateById(previewCustomTpl)}
                >
                  <Download size={14} /> Download
                </button>
                <button type="button" className="btn-icon" onClick={() => setPreviewCustomTpl(null)}>
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="modal-body program-doc-paper-stage">
              <div className="program-doc-a4-sheet">
                {String(previewCustomTpl.file_type || '').toLowerCase() === 'pdf' && previewCustomTplUrl ? (
                  <iframe
                    src={previewCustomTplUrl}
                    title={previewCustomTpl.name}
                    style={{ width: '100%', height: '72vh', border: 'none', background: '#ffffff', display: 'block' }}
                  />
                ) : (
                  <div style={{ padding: '32px', textAlign: 'center', color: '#475569' }}>
                    Template file <strong>{previewCustomTpl.original_filename}</strong> ({String(previewCustomTpl.file_type || '').toUpperCase()}) is ready to download and reuse.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* TRANSFER TO PROGRAM DOCUMENT MODAL                                 */}
      {/* ================================================================== */}
      {isTransferModalOpen && (() => {
        const filteredEvents = programsList.filter((p) => {
          const q = transferSearch.trim().toLowerCase();
          if (!q) return true;
          return `${p.name || ''} ${p.program_code || ''}`.toLowerCase().includes(q);
        });
        const selectedEv = programsList.find((p) => String(p.id) === String(transferProgramId));

        return (
          <div
            className="modal-overlay"
            style={{ zIndex: 1400 }}
            data-testid="transfer-program-modal"
            onClick={() => !transferring && setIsTransferModalOpen(false)}
          >
            <div
              className="modal-card"
              style={{ maxWidth: '480px', width: '94vw', overflow: 'visible' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <FolderUp size={18} color="#ea580c" />
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.04rem' }}>Transfer to Program Document</h3>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      Transfers exact completed report ({compiledPdf?.file_name || 'SRIT Event Report.pdf'}) intact
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-icon"
                  disabled={transferring}
                  onClick={() => setIsTransferModalOpen(false)}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px', overflow: 'visible' }}>
                <div className="form-group" style={{ position: 'relative' }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>
                    Select Program / Event *
                  </label>
                  <button
                    type="button"
                    className="form-control"
                    data-testid="transfer-event-combobox"
                    onClick={() => setIsTransferDropdownOpen((v) => !v)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      textAlign: 'left',
                      cursor: 'pointer'
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {selectedEv
                        ? `${selectedEv.name} (${selectedEv.program_code})`
                        : transferProgramId === '__general__'
                        ? 'General STIC Archive'
                        : '-- Choose Program / Event --'}
                    </span>
                    <ChevronDown size={15} />
                  </button>

                  {isTransferDropdownOpen && (
                    <div className="save-report-dropdown-menu" data-testid="transfer-dropdown-menu">
                      <div className="save-report-search-wrap">
                        <Search size={14} color="var(--text-subtle)" />
                        <input
                          type="text"
                          autoFocus
                          className="save-report-search-input"
                          data-testid="transfer-event-search"
                          placeholder="Search events..."
                          value={transferSearch}
                          onChange={(e) => setTransferSearch(e.target.value)}
                        />
                      </div>
                      <div className="save-report-options-list">
                        {filteredEvents.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            className={`save-report-option-btn ${String(ev.id) === String(transferProgramId) ? 'is-selected' : ''}`}
                            data-testid={`transfer-opt-${ev.id}`}
                            onClick={() => {
                              setTransferProgramId(String(ev.id));
                              setIsTransferDropdownOpen(false);
                            }}
                          >
                            <div>
                              <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{ev.name}</div>
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{ev.program_code}</div>
                            </div>
                            {String(ev.id) === String(transferProgramId) && <Check size={14} color="#ea580c" />}
                          </button>
                        ))}
                        <button
                          type="button"
                          className={`save-report-option-btn ${transferProgramId === '__general__' ? 'is-selected' : ''}`}
                          onClick={() => {
                            setTransferProgramId('__general__');
                            setIsTransferDropdownOpen(false);
                          }}
                        >
                          <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>General STIC Archive</div>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={transferring}
                  onClick={() => setIsTransferModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={transferring || !transferProgramId}
                  onClick={handleConfirmTransfer}
                  data-testid="transfer-confirm-btn"
                >
                  <FolderUp size={14} />
                  <span>{transferring ? 'Transferring...' : 'Confirm Transfer'}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* SAVED DRAFTS MODAL */}
      {isDraftsModalOpen && (
        <div className="modal-overlay" onClick={() => setIsDraftsModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '580px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Saved Report Drafts ({draftsList.length})</h3>
              <button type="button" className="btn-icon" onClick={() => setIsDraftsModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '60vh', overflowY: 'auto' }}>
              {draftsList.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', margin: 0 }}>No saved drafts yet.</p>
              ) : (
                draftsList.map((dr) => (
                  <div
                    key={dr.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: '0.88rem' }}>{dr.title}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{dr.category || 'Report Draft'}</div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => handleLoadDraft(dr)}>
                        Open
                      </button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => handleDeleteDraft(dr.id)}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* UPLOAD PROGRAM DOCUMENT MODAL */}
      {isDocUploadOpen && (
        <div className="modal-overlay" onClick={() => !docUploading && setIsDocUploadOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Upload Program Document</h3>
              <button className="btn-icon" onClick={() => !docUploading && setIsDocUploadOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleProgramDocUpload}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="form-group">
                  <label className="form-label" style={{ fontWeight: 600 }}>Program / Event *</label>
                  <select
                    required
                    className="form-control"
                    value={docForm.program_id}
                    onChange={(e) => setDocForm({ ...docForm, program_id: e.target.value })}
                  >
                    <option value="">-- Select a Program --</option>
                    {programsList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.program_code})
                      </option>
                    ))}
                    <option value="__general__">General STIC Archive</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Document File *</label>
                  <input
                    type="file"
                    required
                    className="form-control"
                    onChange={(e) => setDocForm({ ...docForm, file: e.target.files?.[0] || null })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Document Title (Optional)</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Enter title or leave blank"
                    value={docForm.title}
                    onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Category</label>
                  <select
                    className="form-control"
                    value={docForm.category}
                    onChange={(e) => setDocForm({ ...docForm, category: e.target.value })}
                  >
                    <option value="Report">Report</option>
                    <option value="Documentation">Documentation</option>
                    <option value="Proposal">Proposal / Permission</option>
                    <option value="Certificate">Certificate</option>
                    <option value="Notice">Circular / Notice</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" disabled={docUploading} onClick={() => setIsDocUploadOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={docUploading}>
                  {docUploading ? 'Uploading...' : 'Upload Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CLEAN WHITE A4 PAPER DOCUMENT VIEWER */}
      {viewerDoc && (
        <div className="modal-overlay" onClick={closeViewer}>
          <div className="modal-card modal-lg" style={{ maxWidth: '940px', width: '94vw', maxHeight: '90vh' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <FileText size={20} color="#ea580c" />
                <div style={{ minWidth: 0 }}>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {viewerDoc.title || viewerDoc.file_name}
                  </h3>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-subtle)' }}>
                    {viewerDoc.file_name} · {viewerDoc.program_name ? `${viewerDoc.program_name} (${viewerDoc.program_code})` : 'General STIC'}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {viewerBlobUrl && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => window.open(viewerBlobUrl, '_blank', 'noopener,noreferrer')}
                  >
                    <ExternalLink size={14} /> Open Full Tab
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleSafeProgramDocDownload(viewerDoc)}
                >
                  <Download size={14} /> Download
                </button>
                <button className="btn-icon" onClick={closeViewer}>
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="modal-body program-doc-paper-stage" data-testid="program-doc-viewer-body">
              {viewerLoading ? (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: '#475569' }}>
                  Opening document...
                </div>
              ) : viewerData?.previewType === 'pdf' || viewerData?.previewType === 'html' ? (
                viewerBlobUrl ? (
                  <div className="program-doc-a4-sheet" data-testid="program-doc-paper-sheet">
                    <iframe
                      src={viewerBlobUrl}
                      title={viewerDoc.file_name}
                      style={{ width: '100%', height: '72vh', border: 'none', background: '#ffffff', display: 'block' }}
                    />
                  </div>
                ) : (
                  <div style={{ padding: '40px', textAlign: 'center', color: '#475569' }}>
                    Could not render inline preview. Click Download above.
                  </div>
                )
              ) : viewerData?.previewType === 'image' ? (
                <div className="program-doc-a4-sheet" data-testid="program-doc-paper-sheet" style={{ textAlign: 'center', padding: '28px' }}>
                  <img
                    src={viewerBlobUrl || viewerDoc.file_url}
                    alt={viewerDoc.file_name}
                    style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: '4px', display: 'block', margin: '0 auto' }}
                  />
                </div>
              ) : viewerData?.previewType === 'text' ? (
                <div className="program-doc-a4-sheet program-doc-a4-word-body" data-testid="program-doc-paper-sheet">
                  {Array.isArray(viewerData.blocks) && viewerData.blocks.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {viewerData.blocks.map((block, bIdx) => {
                        if (block.type === 'image' && block.src) {
                          return (
                            <figure key={`doc-img-${bIdx}`} style={{ margin: '8px 0', textAlign: 'center' }}>
                              <img src={block.src} alt={block.name || 'Document image'} style={{ maxWidth: '100%', maxHeight: '460px', objectFit: 'contain' }} />
                            </figure>
                          );
                        }
                        if (block.type === 'heading') {
                          return (
                            <h4 key={`doc-hd-${bIdx}`} style={{ margin: '8px 0 2px', color: '#0f172a', fontWeight: 700 }}>
                              {block.text}
                            </h4>
                          );
                        }
                        return (
                          <div key={`doc-txt-${bIdx}`} style={{ whiteSpace: 'pre-wrap', color: '#0f172a' }}>
                            {block.text}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ whiteSpace: 'pre-wrap', color: '#0f172a' }}>{viewerData.extractedText}</div>
                  )}
                </div>
              ) : (
                <div style={{ padding: '40px', textAlign: 'center', color: '#475569' }}>
                  {viewerData?.errorMessage || 'Preview unavailable. Click Download above.'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
