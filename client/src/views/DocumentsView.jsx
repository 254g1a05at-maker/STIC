import React, { useState, useEffect, useRef } from 'react';
import {
  FileText,
  Printer,
  Edit3,
  Trash2,
  Copy,
  Check,
  Eye,
  Sparkles,
  X,
  Upload,
  Download,
  RefreshCw,
  CheckCircle2,
  Bot,
  ExternalLink,
  FolderOpen,
  ImagePlus,
  Images,
  Plus,
  ArrowUp,
  Loader2,
  Maximize2,
  Save,
  FilePlus2
} from 'lucide-react';
import { api } from '../api';
import OutcomeMappingTable from '../components/OutcomeMappingTable';
import EventReportTemplateEditor from '../components/EventReportTemplateEditor';
import {
  createEmptyOutcomeMapping,
  normalizeOutcomeMapping,
  countSelectedMappings,
  formatOutcomeMappingLines
} from '../utils/outcomeMapping';

export default function DocumentsView({
  showToast,
  allPrograms = [],
  openAddTrigger,
  onCloseAddTrigger,
  outcomeMapping: propOutcomeMapping,
  onOutcomeMappingChange
}) {
  // Live Programs list synced directly with Programs & Events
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

  // Tabs: 'stic-ai' | 'program-docs'
  const [activeTab, setActiveTab] = useState('stic-ai');

  // Stic AI Document Studio State
  const [templateFile, setTemplateFile] = useState(null);
  const [pictureItems, setPictureItems] = useState([]);
  const [lightboxPicture, setLightboxPicture] = useState(null);
  const [isComposerDragOver, setIsComposerDragOver] = useState(false);
  const [programPhotos, setProgramPhotos] = useState([]);
  const [showGalleryPicker, setShowGalleryPicker] = useState(false);
  const [loadingProgramPhotos, setLoadingProgramPhotos] = useState(false);
  const [aiProgramId, setAiProgramId] = useState('');
  const [aiTitle, setAiTitle] = useState('');
  const [aiCategory, setAiCategory] = useState('Report');
  const [outputFormat, setOutputFormat] = useState('docx');
  const [pastedMatter, setPastedMatter] = useState('');
  const [localOutcomeMapping, setLocalOutcomeMapping] = useState(() => createEmptyOutcomeMapping());
  const outcomeMapping = propOutcomeMapping ? normalizeOutcomeMapping(propOutcomeMapping) : localOutcomeMapping;
  const setOutcomeMapping = (next) => {
    const clean = normalizeOutcomeMapping(next);
    if (typeof onOutcomeMappingChange === 'function') {
      onOutcomeMappingChange(clean);
    } else {
      setLocalOutcomeMapping(clean);
    }
  };
  const outcomeSelectedCount = countSelectedMappings(outcomeMapping);
  const outcomeSummaryLines = formatOutcomeMappingLines(outcomeMapping);

  const [draftsList, setDraftsList] = useState([]);
  const [activeDraftId, setActiveDraftId] = useState(null);
  const [savingDraft, setSavingDraft] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [generatedResult, setGeneratedResult] = useState(null);
  const [savingToDocs, setSavingToDocs] = useState(false);
  const [savedToDocsDone, setSavedToDocsDone] = useState(false);
  const [copied, setCopied] = useState(false);
  const pictureUrlsRef = useRef([]);

  // Program Documents Archive state (synced with Programs & Events)
  const [programDocs, setProgramDocs] = useState([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [selectedProgramFilter, setSelectedProgramFilter] = useState('');
  const [isDocUploadOpen, setIsDocUploadOpen] = useState(false);
  const [docForm, setDocForm] = useState({ program_id: '', title: '', category: 'Report', description: '', file: null });
  const [docUploading, setDocUploading] = useState(false);

  // Document Viewer Modal state (opens file directly on click)
  const [viewerDoc, setViewerDoc] = useState(null);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerData, setViewerData] = useState(null);
  const [viewerBlobUrl, setViewerBlobUrl] = useState('');

  const matterRef = useRef(null);

  useEffect(() => {
    fetchProgramDocuments();
  }, [selectedProgramFilter]);

  const fetchDrafts = async () => {
    try {
      const res = await api.getDocumentDrafts();
      setDraftsList(res?.data || []);
    } catch {
      setDraftsList([]);
    }
  };

  useEffect(() => {
    fetchDrafts();
  }, []);

  useEffect(() => {
    if (openAddTrigger) {
      setActiveTab('program-docs');
      setDocForm({ program_id: '', title: '', category: 'Report', description: '', file: null });
      setIsDocUploadOpen(true);
      if (onCloseAddTrigger) onCloseAddTrigger();
    }
  }, [openAddTrigger]);

  // Clean up Blob URL when viewer closes
  useEffect(() => {
    return () => {
      if (viewerBlobUrl && viewerBlobUrl.startsWith('blob:')) {
        URL.revokeObjectURL(viewerBlobUrl);
      }
    };
  }, [viewerBlobUrl]);

  // Clean up attached picture object URLs on unmount
  useEffect(() => {
    return () => {
      pictureUrlsRef.current.forEach((u) => {
        if (u && u.startsWith('blob:')) URL.revokeObjectURL(u);
      });
    };
  }, []);

  // Load selected program photos when program changes
  useEffect(() => {
    if (!aiProgramId || aiProgramId === '__general__') {
      setProgramPhotos([]);
      setShowGalleryPicker(false);
      return;
    }
    let mounted = true;
    setLoadingProgramPhotos(true);
    api.getPhotos({ program_id: aiProgramId })
      .then((res) => {
        if (mounted) setProgramPhotos(res?.data || []);
      })
      .catch(() => {
        if (mounted) setProgramPhotos([]);
      })
      .finally(() => {
        if (mounted) setLoadingProgramPhotos(false);
      });
    return () => { mounted = false; };
  }, [aiProgramId]);

  const fetchProgramDocuments = async () => {
    try {
      setDocsLoading(true);
      const params = {};
      if (selectedProgramFilter) params.program_id = selectedProgramFilter;
      const res = await api.getDocuments(params);
      setProgramDocs(res.data || []);
    } catch (err) {
      showToast('error', 'Error loading documents', err.message);
    } finally {
      setDocsLoading(false);
    }
  };

  const addPictureFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;
    const validExts = ['png', 'jpg', 'jpeg', 'webp'];
    const validMimes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    const valid = incoming.filter((f) => {
      const ext = (f.name || '').split('.').pop().toLowerCase();
      const mime = (f.type || '').toLowerCase();
      return validExts.includes(ext) || validMimes.includes(mime);
    });
    if (valid.length === 0) {
      showToast('error', 'Unsupported Image Format', 'Please choose PNG, JPG, JPEG, or WEBP images.');
      return;
    }

    setPictureItems((prev) => {
      const remaining = Math.max(0, 12 - prev.length);
      if (remaining === 0) {
        showToast('info', 'Maximum 12 Images', 'Up to 12 images can be attached per document.');
        return prev;
      }
      const next = valid.slice(0, remaining).map((file, idx) => {
        const previewUrl = URL.createObjectURL(file);
        pictureUrlsRef.current.push(previewUrl);
        const safeName = file.name && file.name !== 'image.png'
          ? file.name
          : `screenshot_${Date.now()}_${idx + 1}.png`;
        return {
          id: `local-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          file,
          remoteUrl: null,
          previewUrl,
          name: safeName,
          caption: safeName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '),
          isObjectUrl: true
        };
      });
      return [...prev, ...next];
    });
  };

  // Auto-resize unified composer textarea smoothly
  const adjustComposerHeight = () => {
    const el = matterRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextH = Math.min(340, Math.max(88, el.scrollHeight));
    el.style.height = `${nextH}px`;
  };

  useEffect(() => {
    adjustComposerHeight();
  }, [pastedMatter, activeDraftId]);

  const handleComposerPaste = (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const pastedImages = items
      .filter((item) => item.kind === 'file' && /^image\/(png|jpe?g|webp)$/i.test(item.type))
      .map((item) => item.getAsFile())
      .filter(Boolean);

    if (pastedImages.length > 0) {
      addPictureFiles(pastedImages);
      showToast('success', 'Screenshot Attached', `Pasted ${pastedImages.length} image${pastedImages.length > 1 ? 's' : ''} into composer.`);
    }
  };

  const handleComposerDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsComposerDragOver(false);
    if (e.dataTransfer?.files?.length) {
      addPictureFiles(e.dataTransfer.files);
    }
  };

  const handleToggleProgramPhoto = (photo) => {
    const existing = pictureItems.find((p) => p.remoteUrl && p.remoteUrl === photo.image_url);
    if (existing) {
      setPictureItems((prev) => prev.filter((p) => p.id !== existing.id));
      return;
    }
    if (pictureItems.length >= 12) {
      showToast('info', 'Maximum 12 Pictures', 'Remove a picture first to add another.');
      return;
    }
    setPictureItems((prev) => [
      ...prev,
      {
        id: `gallery-${photo.id}-${Date.now()}`,
        file: null,
        remoteUrl: photo.image_url,
        previewUrl: photo.image_url,
        name: (photo.title || `photo_${photo.id}`).replace(/\s+/g, '_') + '.jpg',
        caption: photo.title || photo.caption || `Event Photo ${photo.id}`,
        isObjectUrl: false
      }
    ]);
  };

  const handleRemovePicture = (id) => {
    setPictureItems((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target?.isObjectUrl && target.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleUpdatePictureCaption = (id, caption) => {
    setPictureItems((prev) => prev.map((p) => (p.id === id ? { ...p, caption } : p)));
  };

  const handleTemplateSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) {
      addPictureFiles([file]);
      showToast('info', 'Picture Added', `"${file.name}" was added to Stic AI Pictures and will be embedded in your document.`);
      e.target.value = '';
      return;
    }
    const allowed = ['docx', 'doc', 'pptx', 'ppt', 'pdf', 'txt', 'md', 'html'];
    if (!allowed.includes(ext)) {
      showToast('error', 'Unsupported Format', 'Upload a DOCX, PPTX, PDF, TXT, or HTML template file.');
      return;
    }
    setTemplateFile(file);
    if (!aiTitle.trim()) {
      setAiTitle(file.name.replace(/\.[^/.]+$/, '').replace(/_/g, ' '));
    }
  };

  const handleNewDocument = () => {
    pictureItems.forEach((p) => {
      if (p.isObjectUrl && p.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(p.previewUrl);
    });
    setActiveDraftId(null);
    setTemplateFile(null);
    setPictureItems([]);
    setAiProgramId('');
    setAiTitle('');
    setAiCategory('Report');
    setOutputFormat('docx');
    setPastedMatter('');
    setGeneratedResult(null);
    setSavedToDocsDone(false);
    setOutcomeMapping(createEmptyOutcomeMapping());
    showToast('info', 'New Document Started', 'Cleared draft notes and reset Outcome Mapping.');
  };

  const handleSelectDraft = (draft) => {
    if (!draft) return;
    setActiveDraftId(draft.id);
    setAiProgramId(draft.program_id ? String(draft.program_id) : '');
    setAiTitle(draft.title || '');
    setAiCategory(draft.category || 'Report');
    setOutputFormat(draft.output_format === 'pdf' ? 'pdf' : 'docx');
    setPastedMatter(draft.matter || '');
    setOutcomeMapping(normalizeOutcomeMapping(draft.outcome_mapping));
    setGeneratedResult(draft.generated_result || null);
    setSavedToDocsDone(false);
    showToast('success', 'Draft Loaded', `Restored "${draft.title || 'Draft'}" and its Outcome Mapping.`);
  };

  const handleSaveDraft = async () => {
    const payload = {
      program_id: aiProgramId && aiProgramId !== '__general__' ? Number(aiProgramId) : null,
      title: aiTitle.trim() || 'Untitled Event Report',
      category: aiCategory || 'Report',
      output_format: outputFormat || 'docx',
      matter: pastedMatter,
      outcome_mapping: outcomeMapping,
      generated_result: generatedResult
    };
    try {
      setSavingDraft(true);
      if (activeDraftId) {
        const res = await api.updateDocumentDraft(activeDraftId, payload);
        await fetchDrafts();
        if (res?.data?.id) setActiveDraftId(res.data.id);
        showToast('success', 'Draft Updated', 'Saved notes & Outcome Mapping to database.');
      } else {
        const res = await api.createDocumentDraft(payload);
        await fetchDrafts();
        if (res?.data?.id) setActiveDraftId(res.data.id);
        showToast('success', 'Draft Saved', 'Event report draft & Outcome Mapping saved.');
      }
    } catch (err) {
      showToast('error', 'Draft Save Failed', err.message);
    } finally {
      setSavingDraft(false);
    }
  };

  const handleDeleteDraft = async (draftId) => {
    try {
      await api.deleteDocumentDraft(draftId);
      if (Number(activeDraftId) === Number(draftId)) {
        setActiveDraftId(null);
      }
      await fetchDrafts();
      showToast('info', 'Draft Deleted', 'Removed saved report draft.');
    } catch (err) {
      showToast('error', 'Delete Failed', err.message);
    }
  };

  const handleGenerateWithSticAi = async () => {
    if ((!pastedMatter.trim() || pastedMatter.trim().length < 8) && pictureItems.length === 0 && outcomeSelectedCount === 0) {
      showToast('error', 'Matter, Outcome Mapping, or Pictures Required', 'Please enter notes/matter, select Outcome Mapping cells, or attach pictures for Stic AI.');
      return;
    }

    try {
      setGenerating(true);
      setSavedToDocsDone(false);
      const fd = new FormData();
      if (templateFile) fd.append('template_file', templateFile);
      if (aiProgramId && aiProgramId !== '__general__') fd.append('program_id', aiProgramId);
      if (aiTitle.trim()) fd.append('title', aiTitle.trim());
      fd.append('category', aiCategory || 'Report');
      fd.append('output_format', outputFormat || 'docx');
      fd.append('outcome_mapping', JSON.stringify(outcomeMapping));
      if (pastedMatter.trim()) fd.append('matter', pastedMatter.trim());

      const localFiles = pictureItems.filter((p) => p.file);
      const localCaptions = localFiles.map((p) => p.caption || p.name);
      localFiles.forEach((p) => fd.append('pictures', p.file));
      if (localCaptions.length > 0) {
        fd.append('picture_captions', JSON.stringify(localCaptions));
      }

      const galleryPics = pictureItems
        .filter((p) => !p.file && p.remoteUrl)
        .map((p) => ({ url: p.remoteUrl, name: p.name, caption: p.caption || p.name }));
      if (galleryPics.length > 0) {
        fd.append('gallery_pictures', JSON.stringify(galleryPics));
      }

      const attachedSnapshots = pictureItems.map((p, idx) => ({
        index: idx + 1,
        previewUrl: p.previewUrl,
        caption: p.caption || p.name,
        name: p.name
      }));

      const res = await api.generateDocumentWithSticAi(fd);
      const nextResult = {
        ...res.data,
        outcome_mapping: normalizeOutcomeMapping(res?.data?.outcome_mapping || outcomeMapping),
        attachedSnapshots
      };
      setGeneratedResult(nextResult);

      // Automatically sync latest generation & Outcome Mapping back into active draft if open
      if (activeDraftId) {
        api.updateDocumentDraft(activeDraftId, {
          program_id: aiProgramId && aiProgramId !== '__general__' ? Number(aiProgramId) : null,
          title: aiTitle.trim() || nextResult.title,
          category: aiCategory || 'Report',
          output_format: outputFormat || 'docx',
          matter: pastedMatter,
          outcome_mapping: nextResult.outcome_mapping,
          generated_result: nextResult
        }).then(fetchDrafts).catch(() => {});
      }

      showToast('success', 'Generated by Stic AI!', 'Your document & Outcome Mapping table are ready to preview or download.');
    } catch (err) {
      showToast('error', 'Stic AI Error', err.message);
    } finally {
      setGenerating(false);
    }
  };

  const handleUploadGeneratedToProgramDocs = async () => {
    if (!generatedResult) return;
    if (!aiProgramId) {
      showToast('error', 'Select Program', 'Please select which Program (from Programs & Events) or General STIC to upload into.');
      return;
    }

    try {
      setSavingToDocs(true);
      await api.saveGeneratedDocumentToProgram({
        title: generatedResult.title,
        description: generatedResult.aiImprovements || 'Generated with Stic AI',
        file_url: generatedResult.download_url,
        file_name: generatedResult.file_name,
        file_size: generatedResult.file_size,
        file_type: generatedResult.file_type,
        category: aiCategory || 'Generated Document',
        program_id: aiProgramId === '__general__' ? null : Number(aiProgramId),
        outcome_mapping: generatedResult.outcome_mapping || outcomeMapping
      });
      setSavedToDocsDone(true);
      showToast('success', 'Uploaded to Program Documents!', 'Saved and synced with your Program Documents archive.');
      await fetchProgramDocuments();
    } catch (err) {
      showToast('error', 'Save Failed', err.message);
    } finally {
      setSavingToDocs(false);
    }
  };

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
      showToast('success', 'Document Uploaded', 'Document saved to the selected Program archive.');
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
      setViewerData({
        previewType: 'error',
        errorMessage: err.message
      });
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

  const triggerDownload = (url, fileName) => {
    const link = document.createElement('a');
    link.href = url || generatedResult?.download_url;
    link.download = fileName || generatedResult?.file_name || 'STIC_Document';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyText = () => {
    const txt = generatedResult?.formattedContent || pastedMatter;
    navigator.clipboard.writeText(txt);
    setCopied(true);
    showToast('success', 'Copied', 'Document text copied to clipboard.');
    setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div className={`page-container ${activeTab === 'event-template' ? 'is-template-mode' : ''}`}>
      {/* Top Header */}
      <div className="page-header-row no-print" style={{ alignItems: 'center' }}>
        <div className="page-title-wrap">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '11px',
                background: 'rgba(234, 88, 12, 0.12)',
                border: '1px solid rgba(234, 88, 12, 0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ea580c'
              }}
            >
              <FileText size={22} />
            </div>
            <div>
              <h1>CONTENT &amp; DOCUMENTATION</h1>
              <p>Stic AI Document Studio · Upload any template, draft documents with Stic AI, and archive under Programs</p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setActiveTab('event-template')}
            data-testid="open-event-template-header-btn"
          >
            <FileText size={16} />
            <span>Event Report Template</span>
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              setDocForm({ program_id: '', title: '', category: 'Report', description: '', file: null });
              setIsDocUploadOpen(true);
            }}
          >
            <Upload size={16} />
            <span>Upload Document</span>
          </button>
        </div>
      </div>

      {/* Main Navigation Tabs (Stic AI replaces My Templates) */}
      <div className="no-print" style={{ marginBottom: '22px' }}>
        <div className="tab-container" style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '6px' }}>
          <button
            className={`tab-btn ${activeTab === 'stic-ai' ? 'active' : ''}`}
            onClick={() => setActiveTab('stic-ai')}
          >
            <Bot size={16} />
            <span>Stic AI</span>
          </button>

          <button
            type="button"
            className={`tab-btn ${activeTab === 'event-template' ? 'active' : ''}`}
            onClick={() => setActiveTab('event-template')}
            data-testid="tab-event-report-template"
          >
            <FileText size={16} />
            <span>Event Report Template</span>
          </button>

          <button
            className={`tab-btn ${activeTab === 'program-docs' ? 'active' : ''}`}
            onClick={() => setActiveTab('program-docs')}
          >
            <FolderOpen size={16} />
            <span>Program Documents ({programDocs.length})</span>
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 1. EVENT REPORT TEMPLATE INTERACTIVE 4-PAGE WORD EDITOR       */}
      {/* ============================================================ */}
      {activeTab === 'event-template' && (
        <EventReportTemplateEditor
          allPrograms={programsList}
          outcomeMapping={outcomeMapping}
          onOutcomeMappingChange={setOutcomeMapping}
          showToast={showToast}
          onSavedToProgramDocs={fetchProgramDocuments}
        />
      )}

      {/* ============================================================ */}
      {/* 2. STIC AI DOCUMENT STUDIO (Replaces My Templates)           */}
      {/* ============================================================ */}
      {activeTab === 'stic-ai' && (
        <div className="template-generator-grid">
          {/* LEFT: Template Upload + Matter Input */}
          <div className="template-editor-card no-print" style={{ border: '1px solid var(--border-subtle)' }}>
            <div style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px', marginBottom: '16px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Bot size={18} color="#ea580c" />
                  <span>Stic AI · Template &amp; Document Writer</span>
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0 }}>
                  Upload a template (optional), click CO–PO/PSO Outcome Mapping cells, enter matter, and build DOCX or PDF reports.
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleNewDocument}
                  title="Reset editor & Outcome Mapping for a new event report"
                >
                  <FilePlus2 size={14} />
                  <span>New Document</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={savingDraft}
                  onClick={handleSaveDraft}
                  title="Save report draft & Outcome Mapping selections to database"
                >
                  <Save size={14} />
                  <span>{savingDraft ? 'Saving...' : activeDraftId ? 'Update Draft' : 'Save Draft'}</span>
                </button>
              </div>
            </div>

            {/* Saved Drafts Switcher (Each Event Report Independent) */}
            {draftsList.length > 0 && (
              <div className="draft-toolbar">
                <div className="draft-toolbar-label">
                  <span>Saved Event Drafts ({draftsList.length}):</span>
                  {activeDraftId && (
                    <span className="badge badge-info" style={{ fontSize: '0.68rem' }}>
                      Editing Draft #{activeDraftId}
                    </span>
                  )}
                </div>
                <div className="draft-chips-row">
                  {draftsList.slice(0, 8).map((dr) => {
                    const isActive = Number(activeDraftId) === Number(dr.id);
                    const mapCount = countSelectedMappings(dr.outcome_mapping);
                    return (
                      <div key={dr.id} className={`draft-chip ${isActive ? 'is-active' : ''}`}>
                        <button
                          type="button"
                          className="draft-chip-open"
                          onClick={() => handleSelectDraft(dr)}
                          title={`Load draft "${dr.title}" (${mapCount} Outcome cells mapped)`}
                        >
                          <span className="draft-chip-title">{dr.title}</span>
                          {mapCount > 0 && <span className="draft-chip-count">{mapCount} CO</span>}
                        </button>
                        <button
                          type="button"
                          className="draft-chip-del"
                          onClick={() => handleDeleteDraft(dr.id)}
                          title="Delete draft"
                          aria-label={`Delete draft ${dr.title}`}
                        >
                          <X size={11} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Template File Upload Dropzone */}
            <div className="form-group" style={{ marginBottom: '16px' }}>
              <label className="form-label" style={{ fontWeight: 600 }}>
                1. Upload Template File (Optional — DOCX, PPTX, PDF, or TXT)
              </label>
              <div
                onClick={() => document.getElementById('sticAiTemplateInput').click()}
                style={{
                  border: '1.5px dashed var(--border-subtle)',
                  borderRadius: '10px',
                  padding: '16px',
                  textAlign: 'center',
                  background: 'var(--bg-main)',
                  cursor: 'pointer'
                }}
              >
                <Upload size={24} color="#ea580c" style={{ margin: '0 auto 6px' }} />
                {templateFile ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <strong style={{ color: '#ea580c', fontSize: '0.88rem' }}>{templateFile.name}</strong>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setTemplateFile(null);
                      }}
                      style={{ padding: '2px 8px', fontSize: '0.74rem' }}
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                    Click to attach your DOCX / PPTX / PDF template (or skip for clean STIC DOCX)
                  </span>
                )}
                <input
                  id="sticAiTemplateInput"
                  type="file"
                  accept=".docx,.doc,.pptx,.ppt,.pdf,.txt,.md,.html"
                  style={{ display: 'none' }}
                  onChange={handleTemplateSelect}
                />
              </div>
            </div>

            {/* Program & Metadata Row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: '12px', marginBottom: '14px' }}>
              <div className="form-group">
                <label className="form-label">2. Program (from Programs &amp; Events)</label>
                <select
                  className="form-control"
                  value={aiProgramId}
                  onChange={(e) => setAiProgramId(e.target.value)}
                >
                  <option value="">-- Choose Program --</option>
                  {programsList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.program_code})
                    </option>
                  ))}
                  <option value="__general__">General STIC (Club-Wide)</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Category</label>
                <select
                  className="form-control"
                  value={aiCategory}
                  onChange={(e) => setAiCategory(e.target.value)}
                >
                  <option value="Report">Report</option>
                  <option value="Documentation">Documentation</option>
                  <option value="Proposal">Proposal / Permission</option>
                  <option value="Certificate">Certificate</option>
                  <option value="Notice">Circular / Notice</option>
                  <option value="Generated Document">Generated Document</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Export Format</label>
                <select
                  className="form-control"
                  value={outputFormat}
                  onChange={(e) => setOutputFormat(e.target.value)}
                  data-testid="export-format-select"
                >
                  <option value="docx">Word Document (.docx)</option>
                  <option value="pdf">PDF Document (.pdf)</option>
                </select>
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: '14px' }}>
              <label className="form-label">Document Title (Optional — Stic AI auto-titles if blank)</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. EcoTech Hackathon Event Report"
                value={aiTitle}
                onChange={(e) => setAiTitle(e.target.value)}
              />
            </div>

            {/* 3. Interactive Outcome Mapping (CO1-CO4 x PO1-PSO3) */}
            <div className="form-group" style={{ marginBottom: '16px' }}>
              <label className="form-label" style={{ fontWeight: 700, display: 'block', marginBottom: '8px' }}>
                3. Interactive Outcome Mapping (Click cells to toggle · Auto-syncs to Stic AI &amp; Export)
              </label>
              <OutcomeMappingTable
                value={outcomeMapping}
                onChange={setOutcomeMapping}
              />
            </div>

            {/* 4. Unified ChatGPT-Style Composer for Text & Images */}
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                <label className="form-label" style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-main)', margin: 0 }}>
                  4. Matter / Notes / Prompt for Stic AI {pictureItems.length === 0 && outcomeSelectedCount === 0 ? '*' : '(Optional when Outcome Mapping or images attached)'}
                </label>
                {pictureItems.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ padding: '3px 10px', fontSize: '0.73rem', borderRadius: '999px' }}
                    onClick={() => {
                      pictureItems.forEach((p) => {
                        if (p.isObjectUrl && p.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(p.previewUrl);
                      });
                      setPictureItems([]);
                    }}
                  >
                    Clear Images ({pictureItems.length})
                  </button>
                )}
              </div>

              {outcomeSelectedCount > 0 && (
                <div className="stic-ai-outcome-live-strip is-writer" data-testid="writer-outcome-summary">
                  <div className="stic-ai-outcome-live-head">
                    <span>Outcome Mapping Auto-Context (Included in Report)</span>
                    <span className="stic-ai-outcome-badge">{outcomeSelectedCount} / 60</span>
                  </div>
                  <div className="stic-ai-outcome-live-lines">
                    {outcomeSummaryLines.map((line) => (
                      <div key={line} className="stic-ai-outcome-line">{line}</div>
                    ))}
                  </div>
                </div>
              )}

              <div
                className={`chatgpt-composer-box ${isComposerDragOver ? 'is-drag-over' : ''} ${generating ? 'is-generating' : ''}`}
                data-testid="unified-ai-composer"
                onDragEnter={(e) => {
                  e.preventDefault();
                  setIsComposerDragOver(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsComposerDragOver(true);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) {
                    setIsComposerDragOver(false);
                  }
                }}
                onDrop={handleComposerDrop}
              >
                <input
                  id="sticAiPicturesInput"
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    addPictureFiles(e.target.files);
                    e.target.value = '';
                  }}
                />

                {/* Optional Gallery Picker Drawer (inline inside composer when opened) */}
                {showGalleryPicker && aiProgramId && aiProgramId !== '__general__' && (
                  <div className="composer-gallery-drawer">
                    <div className="composer-gallery-head">
                      <span>Program Gallery Photos</span>
                      <button type="button" onClick={() => setShowGalleryPicker(false)} className="composer-gallery-close" aria-label="Close gallery picker">
                        <X size={13} />
                      </button>
                    </div>
                    {loadingProgramPhotos ? (
                      <div className="composer-gallery-empty">Loading program photos...</div>
                    ) : programPhotos.length === 0 ? (
                      <div className="composer-gallery-empty">No photos uploaded under this Program yet.</div>
                    ) : (
                      <div className="composer-gallery-grid">
                        {programPhotos.map((ph) => {
                          const selected = pictureItems.some((item) => item.remoteUrl === ph.image_url);
                          return (
                            <button
                              key={ph.id}
                              type="button"
                              onClick={() => handleToggleProgramPhoto(ph)}
                              className={`composer-gallery-item ${selected ? 'is-selected' : ''}`}
                              title={ph.title || ph.caption || 'Toggle photo'}
                            >
                              <img src={ph.image_url} alt={ph.title || 'Program photo'} />
                              {selected && (
                                <span className="composer-gallery-check" aria-hidden="true">
                                  <Check size={11} strokeWidth={3} />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Thumbnail Previews Inside Input Box Above Text */}
                {pictureItems.length > 0 && (
                  <div className="composer-thumbs-row" data-testid="composer-thumbnails">
                    {pictureItems.map((pic, idx) => (
                      <div key={pic.id} className="composer-thumb-item">
                        <button
                          type="button"
                          className="composer-thumb-preview-btn"
                          onClick={() => setLightboxPicture({ ...pic, index: idx + 1 })}
                          title={`Preview ${pic.caption || pic.name}`}
                          aria-label={`Preview attached image ${idx + 1}`}
                        >
                          <img src={pic.previewUrl} alt={pic.caption || pic.name} />
                          <span className="composer-thumb-fig">Fig {idx + 1}</span>
                          <span className="composer-thumb-zoom" aria-hidden="true">
                            <Maximize2 size={11} />
                          </span>
                        </button>
                        <button
                          type="button"
                          className="composer-thumb-remove-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemovePicture(pic.id);
                          }}
                          title="Remove image"
                          aria-label={`Remove ${pic.name}`}
                        >
                          <X size={11} strokeWidth={2.6} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Auto-Expanding Prompt Textarea */}
                <textarea
                  ref={matterRef}
                  className="chatgpt-composer-textarea"
                  rows={3}
                  value={pastedMatter}
                  onChange={(e) => {
                    setPastedMatter(e.target.value);
                    adjustComposerHeight();
                  }}
                  onPaste={handleComposerPaste}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !generating) {
                      e.preventDefault();
                      handleGenerateWithSticAi();
                    }
                  }}
                  disabled={generating}
                  placeholder="Write your notes/prompt, drop images, or press Ctrl+V to paste screenshots. Stic AI merges text, images & Outcome Mapping..."
                />

                {/* Bottom Bar: Circular + (Left) & Orange Upward-Arrow Generate Button (Right) */}
                <div className="chatgpt-composer-bar">
                  <div className="chatgpt-composer-left">
                    <button
                      type="button"
                      className="composer-attach-btn"
                      data-testid="composer-attach-btn"
                      onClick={() => document.getElementById('sticAiPicturesInput')?.click()}
                      disabled={generating}
                      title="Attach images (PNG, JPG, JPEG, WEBP)"
                      aria-label="Attach images"
                    >
                      <Plus size={18} strokeWidth={2.4} />
                    </button>

                    {aiProgramId && aiProgramId !== '__general__' && (
                      <button
                        type="button"
                        className={`composer-pill-btn ${showGalleryPicker ? 'is-active' : ''}`}
                        onClick={() => setShowGalleryPicker((s) => !s)}
                        disabled={generating}
                        title="Pick existing photos from selected Program"
                      >
                        <Images size={14} />
                        <span>Program Photos ({programPhotos.length})</span>
                      </button>
                    )}

                    <span className="composer-hint-text">
                      {generating
                        ? 'Stic AI is drafting your document...'
                        : isComposerDragOver
                        ? 'Drop images to attach'
                        : pictureItems.length > 0
                        ? `${pictureItems.length} / 12 images attached`
                        : 'PNG, JPG, WEBP · Drag & drop or Ctrl+V'}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="composer-send-btn"
                    data-testid="composer-generate-btn"
                    onClick={handleGenerateWithSticAi}
                    disabled={generating}
                    title={generating ? 'Generating document...' : 'Generate Document with Stic AI (Ctrl+Enter)'}
                    aria-label="Generate Document with Stic AI"
                  >
                    {generating ? (
                      <Loader2 size={18} className="spin" />
                    ) : (
                      <ArrowUp size={18} strokeWidth={2.6} />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Stic AI Output & Upload to Program Documents */}
          <div>
            <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Eye size={16} color="#ea580c" />
                <span>Stic AI Output &amp; Save to My Documents</span>
              </span>
            </div>

            {generatedResult ? (
              <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-xl)', padding: '24px' }}>
                <div style={{ textAlign: 'center', marginBottom: '18px' }}>
                  <CheckCircle2 size={36} color="#22c55e" style={{ margin: '0 auto 8px' }} />
                  <h3 style={{ color: 'var(--text-main)', fontWeight: 600, marginBottom: '4px' }}>
                    {generatedResult.title}
                  </h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', margin: 0, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                    File: <strong>{generatedResult.file_name}</strong> ({(generatedResult.file_size / 1024).toFixed(1)} KB)
                    {generatedResult.embeddedImagesCount > 0 ? ` · ${generatedResult.embeddedImagesCount} Picture${generatedResult.embeddedImagesCount > 1 ? 's' : ''} Embedded` : ''}
                  </p>
                </div>

                {generatedResult.aiImprovements && (
                  <div style={{ marginBottom: '16px', padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--border-subtle)', borderLeft: '3px solid #ea580c', background: 'rgba(234, 88, 12, 0.06)', fontSize: '0.82rem', color: 'var(--text-main)', lineHeight: 1.55 }}>
                    <strong style={{ color: '#ea580c' }}>Stic AI Enhancements:</strong> {generatedResult.aiImprovements}
                  </div>
                )}

                {/* Upload straight into Program Documents */}
                <div style={{ marginBottom: '16px', padding: '14px', borderRadius: '12px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface-elevated)' }}>
                  <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '6px', display: 'block' }}>
                    Save directly to Program Documents ({programsList.length} Programs synced):
                  </label>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <select
                      className="form-control"
                      style={{ flex: 1, minWidth: '180px' }}
                      value={aiProgramId}
                      onChange={(e) => {
                        setAiProgramId(e.target.value);
                        setSavedToDocsDone(false);
                      }}
                    >
                      <option value="">-- Which Program? --</option>
                      {programsList.map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({p.program_code})</option>
                      ))}
                      <option value="__general__">General STIC Archive</option>
                    </select>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={savingToDocs || savedToDocsDone}
                      onClick={handleUploadGeneratedToProgramDocs}
                    >
                      <Upload size={15} />
                      <span>{savedToDocsDone ? 'Saved in Program Docs ✓' : savingToDocs ? 'Saving...' : 'Upload to Program Docs'}</span>
                    </button>
                  </div>
                </div>

                {/* Download & Actions */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px' }}>
                  <button
                    className="btn btn-primary"
                    style={{ width: '100%', padding: '12px', justifyContent: 'center', fontWeight: 600 }}
                    onClick={() => triggerDownload(generatedResult.download_url, generatedResult.file_name)}
                  >
                    <Download size={17} />
                    <span>Download Document ({(generatedResult.file_type || 'DOCX').toUpperCase()})</span>
                  </button>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 100px), 1fr))', gap: '8px' }}>
                    <button className="btn btn-outline btn-sm" onClick={() => matterRef.current?.focus()}>
                      <Edit3 size={14} /> Edit Notes
                    </button>
                    <button className="btn btn-outline btn-sm" onClick={handleGenerateWithSticAi} disabled={generating}>
                      <RefreshCw size={14} className={generating ? 'spin' : ''} /> Regenerate
                    </button>
                    <button className="btn btn-outline btn-sm" onClick={() => window.print()}>
                      <Printer size={14} /> Print
                    </button>
                  </div>
                </div>

                {/* Live Stic AI Draft Text */}
                <div style={{ background: 'var(--bg-main)', border: '1px solid var(--border-subtle)', borderRadius: '12px', padding: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#ea580c' }}>
                      Stic AI Document Content
                    </span>
                    <button className="btn btn-link btn-sm" onClick={handleCopyText} style={{ fontSize: '0.78rem', color: '#ea580c' }}>
                      {copied ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copied ? 'Copied' : 'Copy Text'}</span>
                    </button>
                  </div>
                  <div
                    style={{
                      maxHeight: '300px',
                      overflowY: 'auto',
                      fontSize: '0.86rem',
                      lineHeight: 1.65,
                      color: 'var(--text-main)',
                      whiteSpace: 'pre-wrap'
                    }}
                  >
                    {generatedResult.formattedContent}
                  </div>
                  {generatedResult.outcome_mapping && (
                    <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
                      <OutcomeMappingTable
                        value={generatedResult.outcome_mapping}
                        readOnly
                        compact
                        title="Embedded Outcome Mapping"
                      />
                    </div>
                  )}
                  {Array.isArray(generatedResult.attachedSnapshots) && generatedResult.attachedSnapshots.length > 0 && (
                    <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: '0.76rem', fontWeight: 600, color: '#ea580c', marginBottom: '8px' }}>
                        Embedded Pictures ({generatedResult.attachedSnapshots.length})
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: '8px' }}>
                        {generatedResult.attachedSnapshots.map((snap) => (
                          <div key={snap.index} style={{ border: '1px solid var(--border-subtle)', borderRadius: '8px', overflow: 'hidden', background: 'var(--bg-surface)' }}>
                            <img src={snap.previewUrl} alt={snap.caption} style={{ width: '100%', height: '74px', objectFit: 'cover', display: 'block' }} />
                            <div style={{ padding: '4px 6px', fontSize: '0.68rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              Fig {snap.index}: {snap.caption}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div
                style={{
                  background: 'var(--bg-surface)',
                  border: '1.5px dashed var(--border-subtle)',
                  borderRadius: 'var(--radius-xl)',
                  padding: '54px 24px',
                  textAlign: 'center'
                }}
              >
                <Bot size={44} style={{ color: '#ea580c', margin: '0 auto 12px' }} />
                <h4 style={{ color: 'var(--text-main)', fontWeight: 600, marginBottom: '6px' }}>
                  Stic AI Ready
                </h4>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', maxWidth: '360px', margin: '0 auto', lineHeight: 1.6 }}>
                  Upload any DOCX, PPTX, or PDF template on the left (or skip for clean DOCX), type your notes, and click <strong>Generate Document with Stic AI</strong>.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* 2. PROGRAM DOCUMENTS ARCHIVE (SYNCED WITH PROGRAMS & EVENTS) */}
      {/* ============================================================ */}
      {activeTab === 'program-docs' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-main)' }}>
                Program Documents &amp; Archives ({programDocs.length})
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Click any file name below to open it immediately, or upload documents under any Program.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <select
                className="filter-select"
                value={selectedProgramFilter}
                onChange={(e) => setSelectedProgramFilter(e.target.value)}
              >
                <option value="">All Programs ({programsList.length})</option>
                {programsList.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.program_code})</option>
                ))}
              </select>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setDocForm({ program_id: selectedProgramFilter || '', title: '', category: 'Report', description: '', file: null });
                  setIsDocUploadOpen(true);
                }}
              >
                <Upload size={14} /> Upload Document
              </button>
            </div>
          </div>

          {docsLoading ? (
            <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading documents...</div>
          ) : programDocs.length === 0 ? (
            <div className="stic-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-subtle)' }}>
              No documents found for this filter. Upload a document or generate one with Stic AI.
            </div>
          ) : (
            <div className="table-responsive stic-card" style={{ padding: 0 }}>
              <table className="stic-table">
                <thead>
                  <tr>
                    <th>Document Title</th>
                    <th>Program</th>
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
                        {doc.description && <div style={{ fontSize: '0.74rem', color: 'var(--text-subtle)' }}>{doc.description}</div>}
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--primary-light)', fontWeight: 600 }}>
                        {doc.program_name ? `${doc.program_name} (${doc.program_code})` : 'General STIC'}
                      </td>
                      <td><span className="badge badge-info">{doc.category}</span></td>
                      <td>
                        <button
                          type="button"
                          onClick={() => handleOpenDocument(doc)}
                          title="Click to open document"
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
                            title="Open document"
                          >
                            <Eye size={13} /> Open
                          </button>
                          <a href={doc.file_url} download={doc.file_name} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                            <Download size={13} /> Download
                          </a>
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

      {/* Modal: Upload Document (Asks What Program from Programs & Events) */}
      {isDocUploadOpen && (
        <div className="modal-overlay" onClick={() => !docUploading && setIsDocUploadOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Upload Program Document</h3>
              <button className="btn-icon" onClick={() => !docUploading && setIsDocUploadOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleProgramDocUpload}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="form-group">
                  <label className="form-label" style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                    Which Program is this document for? * (All Programs &amp; Events)
                  </label>
                  <select
                    required
                    className="form-control"
                    value={docForm.program_id}
                    onChange={(e) => setDocForm({ ...docForm, program_id: e.target.value })}
                  >
                    <option value="">-- Select a Program from Programs &amp; Events --</option>
                    {programsList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.program_code})
                      </option>
                    ))}
                    <option value="__general__">General STIC Archive (Club-Wide / Other)</option>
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
                  <label className="form-label">Document Title (Optional — defaults to filename)</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Enter title or leave blank..."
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

                <div className="form-group">
                  <label className="form-label">Description (Optional)</label>
                  <textarea
                    className="form-textarea"
                    rows={2}
                    value={docForm.description}
                    onChange={(e) => setDocForm({ ...docForm, description: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" disabled={docUploading} onClick={() => setIsDocUploadOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={docUploading}>{docUploading ? 'Uploading...' : 'Upload Document'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Document File Viewer (Opens on File Click) */}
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
                <a
                  href={viewerBlobUrl || viewerDoc.file_url}
                  download={viewerDoc.file_name}
                  className="btn btn-primary btn-sm"
                >
                  <Download size={14} /> Download
                </a>
                <button className="btn-icon" onClick={closeViewer}><X size={16} /></button>
              </div>
            </div>

            <div className="modal-body" style={{ padding: '18px', background: 'var(--bg-main)' }}>
              {viewerLoading ? (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  Opening document...
                </div>
              ) : viewerData?.previewType === 'pdf' || viewerData?.previewType === 'html' ? (
                viewerBlobUrl ? (
                  <iframe
                    src={viewerBlobUrl}
                    title={viewerDoc.file_name}
                    style={{ width: '100%', height: '68vh', border: '1px solid var(--border-subtle)', borderRadius: '10px', background: '#ffffff' }}
                  />
                ) : (
                  <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    Could not render inline preview. Click Download above.
                  </div>
                )
              ) : viewerData?.previewType === 'image' ? (
                <div style={{ textAlign: 'center' }}>
                  <img
                    src={viewerBlobUrl || viewerDoc.file_url}
                    alt={viewerDoc.file_name}
                    style={{ maxWidth: '100%', maxHeight: '68vh', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}
                  />
                </div>
              ) : viewerData?.previewType === 'text' ? (
                <div
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '12px',
                    padding: '24px',
                    maxHeight: '65vh',
                    overflowY: 'auto',
                    fontSize: '0.92rem',
                    lineHeight: 1.7,
                    color: 'var(--text-main)'
                  }}
                >
                  {Array.isArray(viewerData.extractedImages) && viewerData.extractedImages.length > 0 && (
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '4px 10px',
                        marginBottom: '14px',
                        borderRadius: '999px',
                        background: 'rgba(234, 88, 12, 0.14)',
                        border: '1px solid rgba(234, 88, 12, 0.45)',
                        color: '#ea580c',
                        fontSize: '0.76rem',
                        fontWeight: 700
                      }}
                    >
                      {viewerData.extractedImages.length} Embedded Picture{viewerData.extractedImages.length > 1 ? 's' : ''} Loaded
                    </div>
                  )}

                  {Array.isArray(viewerData.blocks) && viewerData.blocks.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {viewerData.blocks.map((block, bIdx) => {
                        if (block.type === 'image' && block.src) {
                          return (
                            <figure
                              key={`doc-img-${bIdx}`}
                              style={{
                                margin: '6px 0',
                                textAlign: 'center',
                                padding: '10px',
                                borderRadius: '10px',
                                background: 'var(--bg-main)',
                                border: '1px solid rgba(234, 88, 12, 0.35)'
                              }}
                            >
                              <img
                                src={block.src}
                                alt={block.name || `Document Picture ${bIdx + 1}`}
                                style={{
                                  maxWidth: '100%',
                                  maxHeight: '460px',
                                  borderRadius: '8px',
                                  display: 'block',
                                  margin: '0 auto',
                                  objectFit: 'contain'
                                }}
                              />
                              {block.name && (
                                <figcaption style={{ marginTop: '6px', fontSize: '0.75rem', color: 'var(--text-subtle)' }}>
                                  {block.name}
                                </figcaption>
                              )}
                            </figure>
                          );
                        }
                        if (block.type === 'heading') {
                          return (
                            <h4
                              key={`doc-hd-${bIdx}`}
                              style={{
                                margin: '8px 0 2px',
                                color: '#ea580c',
                                fontWeight: 600,
                                fontSize: '1.02rem'
                              }}
                            >
                              {block.text}
                            </h4>
                          );
                        }
                        return (
                          <div key={`doc-txt-${bIdx}`} style={{ whiteSpace: 'pre-wrap' }}>
                            {block.text}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ whiteSpace: 'pre-wrap' }}>{viewerData.extractedText}</div>
                  )}
                </div>
              ) : (
                <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  {viewerData?.errorMessage || 'Preview unavailable. Click Download above to open on your device.'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Enlarged Image Preview Lightbox Modal */}
      {lightboxPicture && (
        <div
          className="modal-overlay composer-lightbox-overlay"
          data-testid="composer-image-lightbox"
          onClick={() => setLightboxPicture(null)}
        >
          <div className="modal-card composer-lightbox-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>
                Attached Image Preview · Fig {lightboxPicture.index}
              </h3>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setLightboxPicture(null)}
                aria-label="Close image preview"
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body composer-lightbox-body">
              <img
                src={lightboxPicture.previewUrl}
                alt={lightboxPicture.caption || lightboxPicture.name}
                className="composer-lightbox-img"
              />
              <div className="form-group" style={{ marginTop: '12px' }}>
                <label className="form-label" style={{ fontSize: '0.78rem' }}>
                  Caption included in generated document
                </label>
                <input
                  type="text"
                  className="form-control"
                  value={
                    pictureItems.find((p) => p.id === lightboxPicture.id)?.caption ?? lightboxPicture.caption ?? ''
                  }
                  onChange={(e) => handleUpdatePictureCaption(lightboxPicture.id, e.target.value)}
                  placeholder="Optional caption"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
