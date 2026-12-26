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
  Images,
  Plus,
  ArrowUp,
  Loader2,
  Maximize2,
  Save,
  FilePlus2,
  History,
  PanelLeft,
  PanelRight,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut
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

  // 3-Panel Productivity Workspace UI state
  const [showLeftSidebar, setShowLeftSidebar] = useState(true);
  const [showRightPreview, setShowRightPreview] = useState(true);
  const [mobilePanelTab, setMobilePanelTab] = useState('chat'); // 'chat' | 'setup' | 'preview'
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isFullscreenPreviewOpen, setIsFullscreenPreviewOpen] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(1.0);
  const [previewPageNum, setPreviewPageNum] = useState(1);
  const [chatMessages, setChatMessages] = useState([]);
  const [showSetupDrawer, setShowSetupDrawer] = useState(true);
  const chatScrollRef = useRef(null);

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

  const handleReorderPicture = (idx, dir) => {
    setPictureItems((prev) => {
      const next = [...prev];
      const targetIdx = idx + dir;
      if (targetIdx < 0 || targetIdx >= next.length) return prev;
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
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
    setChatMessages([]);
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

  const handleGenerateWithSticAi = async (overrideFormat = null) => {
    const effectiveFormat = typeof overrideFormat === 'string' && (overrideFormat === 'pdf' || overrideFormat === 'docx')
      ? overrideFormat
      : (outputFormat || 'docx');
    if (effectiveFormat !== outputFormat) {
      setOutputFormat(effectiveFormat);
    }
    if ((!pastedMatter.trim() || pastedMatter.trim().length < 8) && pictureItems.length === 0 && outcomeSelectedCount === 0) {
      showToast('error', 'Matter, Outcome Mapping, or Pictures Required', 'Please enter notes/matter, select Outcome Mapping cells, or attach pictures for Stic AI.');
      return;
    }

    try {
      setGenerating(true);
      setSavedToDocsDone(false);
      const snapshotPics = pictureItems.map((p, idx) => ({
        index: idx + 1,
        previewUrl: p.previewUrl,
        caption: p.caption || p.name,
        name: p.name
      }));
      const userPromptMsg = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: pastedMatter.trim() || '(Generate report from attached images & Outcome Mapping)',
        images: snapshotPics,
        mappingCount: outcomeSelectedCount,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setChatMessages((prev) => [...prev, userPromptMsg]);
      setTimeout(() => {
        if (chatScrollRef.current) chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
      }, 60);

      const fd = new FormData();
      if (templateFile) fd.append('template_file', templateFile);
      if (aiProgramId && aiProgramId !== '__general__') fd.append('program_id', aiProgramId);
      if (aiTitle.trim()) fd.append('title', aiTitle.trim());
      fd.append('category', aiCategory || 'Report');
      fd.append('output_format', effectiveFormat);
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

      const res = await api.generateDocumentWithSticAi(fd);
      const nextResult = {
        ...res.data,
        outcome_mapping: normalizeOutcomeMapping(res?.data?.outcome_mapping || outcomeMapping),
        attachedSnapshots: snapshotPics
      };
      setGeneratedResult(nextResult);
      setChatMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          role: 'assistant',
          title: nextResult.title,
          improvements: nextResult.aiImprovements || 'Formatted professionally with Outcome Mapping integrated.',
          fileName: nextResult.file_name,
          fileType: nextResult.file_type,
          wordCount: (nextResult.formattedContent || '').trim().split(/\s+/).filter(Boolean).length,
          result: nextResult,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      setTimeout(() => {
        if (chatScrollRef.current) chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
      }, 80);

      // Automatically sync latest generation & Outcome Mapping back into active draft if open
      if (activeDraftId) {
        api.updateDocumentDraft(activeDraftId, {
          program_id: aiProgramId && aiProgramId !== '__general__' ? Number(aiProgramId) : null,
          title: aiTitle.trim() || nextResult.title,
          category: aiCategory || 'Report',
          output_format: effectiveFormat,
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

  const triggerDownload = async (url, fileName) => {
    const targetUrl = url || generatedResult?.download_url;
    const targetName = fileName || generatedResult?.file_name || 'STIC_Document';
    try {
      await api.downloadBinaryFile(targetUrl, targetName, {
        expectPdf: String(targetName).toLowerCase().endsWith('.pdf')
      });
    } catch (err) {
      showToast('error', 'Download Failed', err.message || 'Could not download document.');
    }
  };

  const handleSafeProgramDocDownload = async (doc) => {
    try {
      await api.downloadDocumentById(doc);
    } catch (err) {
      showToast('error', 'PDF Download Failed', err.message || 'Could not download document.');
    }
  };

  const handleCopyText = () => {
    const txt = generatedResult?.formattedContent || pastedMatter;
    navigator.clipboard.writeText(txt);
    setCopied(true);
    showToast('success', 'Copied', 'Document text copied to clipboard.');
    setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div className={`page-container ${activeTab === 'event-template' ? 'is-template-mode' : ''} ${activeTab === 'stic-ai' ? 'is-workspace-mode' : ''}`}>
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
      {/* 2. STIC AI THREE-PANEL DOCUMENT WORKSPACE                    */}
      {/* ============================================================ */}
      {activeTab === 'stic-ai' && (() => {
        const previewHasImages = (generatedResult?.attachedSnapshots?.length || pictureItems.length) > 0;
        const totalPreviewPages = previewHasImages ? 2 : 1;
        const safePreviewPage = Math.min(previewPageNum, totalPreviewPages);
        const activeTitleDisplay =
          (generatedResult?.title || aiTitle || '').trim() || 'Untitled STIC Event Document';
        const selectedProgramObj = programsList.find((p) => String(p.id) === String(aiProgramId));
        const livePreviewPhotos =
          Array.isArray(generatedResult?.attachedSnapshots) && generatedResult.attachedSnapshots.length > 0
            ? generatedResult.attachedSnapshots
            : pictureItems.map((p, idx) => ({
                index: idx + 1,
                previewUrl: p.previewUrl,
                caption: p.caption || p.name || `Event Photograph ${idx + 1}`
              }));

        const renderLiveA4Paper = (pageNumber = safePreviewPage) => (
          <div
            className="doc-live-a4-paper"
            data-testid="live-a4-paper"
            style={{
              transform: `scale(${previewZoom})`,
              transformOrigin: 'top center'
            }}
          >
            {/* Official SRIT / CSE-STIC Letterhead */}
            <div className="doc-a4-letterhead">
              <div className="doc-a4-org">SRINIVASA RAMANUJAN INSTITUTE OF TECHNOLOGY (AUTONOMOUS)</div>
              <div className="doc-a4-dept">DEPARTMENT OF COMPUTER SCIENCE &amp; ENGINEERING · CSE-STIC</div>
              <div className="doc-a4-doc-type">
                {aiCategory || 'Event Report'} · {(outputFormat || 'docx').toUpperCase()} LIVE PREVIEW · PAGE {pageNumber} OF {totalPreviewPages}
              </div>
            </div>

            {pageNumber === 1 ? (
              <div className="doc-a4-body">
                <h2 className="doc-a4-title">{activeTitleDisplay}</h2>
                <div className="doc-a4-meta-grid">
                  <div>
                    <strong>Program:</strong>{' '}
                    {selectedProgramObj
                      ? `${selectedProgramObj.name} (${selectedProgramObj.program_code})`
                      : aiProgramId === '__general__'
                      ? 'General STIC Archive'
                      : 'All / Unassigned'}
                  </div>
                  <div>
                    <strong>Template:</strong> {templateFile ? templateFile.name : 'Clean Academic STIC Layout'}
                  </div>
                  <div>
                    <strong>Outcome Mapping:</strong> {outcomeSelectedCount} / 60 cells mapped
                  </div>
                  <div>
                    <strong>Attached Pictures:</strong> {livePreviewPhotos.length}
                  </div>
                </div>

                <div className="doc-a4-section-heading">
                  {generatedResult ? 'Generated Document Narrative' : 'Live Event Matter / Draft Notes'}
                </div>
                <div className="doc-a4-prose">
                  {(generatedResult?.formattedContent || pastedMatter || '').trim() ||
                    'Start typing in the STIC AI chatbox below, toggle CO–PO/PSO cells, or paste screenshots. Your live document updates automatically here.'}
                </div>

                <div className="doc-a4-section-heading" style={{ marginTop: '14px' }}>
                  Outcome Mapping (CO1–CO4 × PO1–PO12, PSO1–PSO3)
                </div>
                <div className="doc-a4-mapping-wrap">
                  <OutcomeMappingTable
                    value={generatedResult?.outcome_mapping || outcomeMapping}
                    readOnly
                    compact
                    title="Synchronized Outcome Mapping"
                  />
                </div>
              </div>
            ) : (
              <div className="doc-a4-body">
                <h3 className="doc-a4-title" style={{ fontSize: '15px' }}>
                  Attached Event Photographs ({livePreviewPhotos.length})
                </h3>
                <div className="doc-a4-photos-grid">
                  {livePreviewPhotos.map((snap) => (
                    <figure key={snap.index} className="doc-a4-photo-figure">
                      <img src={snap.previewUrl} alt={snap.caption} />
                      <figcaption>
                        <strong>Fig 1.{snap.index}:</strong> {snap.caption}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </div>
            )}
          </div>
        );

        return (
          <div className="stic-ai-workspace-shell" data-testid="stic-ai-workspace">
            {/* TOP WORKSPACE HEADER */}
            <header className="doc-workspace-topbar no-print" data-testid="doc-workspace-topbar">
              <div className="doc-workspace-topbar-left">
                <button
                  type="button"
                  className="btn btn-outline btn-sm doc-panel-toggle-btn"
                  onClick={() => setShowLeftSidebar((v) => !v)}
                  title={showLeftSidebar ? 'Collapse Workspace Sidebar' : 'Expand Workspace Sidebar'}
                  data-testid="toggle-left-sidebar-btn"
                >
                  <PanelLeft size={15} />
                </button>
                <div className="doc-workspace-brand">
                  <span className="doc-workspace-brand-icon" aria-hidden="true">
                    <Bot size={16} />
                  </span>
                  <div className="doc-workspace-brand-meta">
                    <strong>STIC AI · Content &amp; Documentation</strong>
                    <span className="doc-workspace-doc-name">
                      {activeTitleDisplay}
                      {activeDraftId ? ` · Draft #${activeDraftId}` : ''}
                    </span>
                  </div>
                </div>
              </div>

              <div className="doc-workspace-topbar-right">
                <span className="doc-autosave-pill">
                  <span className={`doc-autosave-dot ${savingDraft || generating ? 'is-busy' : ''}`} />
                  {generating
                    ? 'Generating...'
                    : savingDraft
                    ? 'Saving Draft...'
                    : activeDraftId
                    ? 'Draft Synced'
                    : 'Unsaved Workspace'}
                </span>

                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleNewDocument}
                  data-testid="workspace-new-doc-btn"
                >
                  <FilePlus2 size={14} />
                  <span>New Document</span>
                </button>

                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setIsHistoryOpen(true)}
                  data-testid="workspace-history-btn"
                >
                  <History size={14} />
                  <span>Document History ({draftsList.length})</span>
                </button>

                <button
                  type="button"
                  className="btn btn-outline btn-sm doc-panel-toggle-btn"
                  onClick={() => setShowRightPreview((v) => !v)}
                  title={showRightPreview ? 'Collapse Live Preview' : 'Expand Live Preview'}
                  data-testid="toggle-right-preview-btn"
                >
                  <PanelRight size={15} />
                </button>
              </div>
            </header>

            {/* MOBILE SWITCHABLE TABS (Chat | Setup | Preview) */}
            <div className="doc-mobile-panel-tabs no-print" role="tablist" aria-label="Workspace panels">
              <button
                type="button"
                role="tab"
                aria-selected={mobilePanelTab === 'chat'}
                className={`doc-mobile-tab-btn ${mobilePanelTab === 'chat' ? 'is-active' : ''}`}
                onClick={() => setMobilePanelTab('chat')}
              >
                <Bot size={14} /> Chat &amp; Compose
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobilePanelTab === 'setup'}
                className={`doc-mobile-tab-btn ${mobilePanelTab === 'setup' ? 'is-active' : ''}`}
                onClick={() => setMobilePanelTab('setup')}
              >
                <FileText size={14} /> Setup &amp; Outcomes
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobilePanelTab === 'preview'}
                className={`doc-mobile-tab-btn ${mobilePanelTab === 'preview' ? 'is-active' : ''}`}
                onClick={() => setMobilePanelTab('preview')}
              >
                <Eye size={14} /> Live Preview
              </button>
            </div>

            {/* THREE-PANEL GRID */}
            <div
              className={`stic-ai-three-panel ${!showLeftSidebar ? 'is-left-collapsed' : ''} ${
                !showRightPreview ? 'is-right-collapsed' : ''
              }`}
            >
              {/* PANEL 1: LEFT SIDEBAR */}
              {showLeftSidebar && (
                <aside className="doc-studio-sidebar no-print" data-testid="doc-studio-sidebar">
                  <div className="doc-sidebar-section">
                    <div className="doc-sidebar-heading">Actions</div>
                    <button
                      type="button"
                      className="doc-sidebar-nav-btn is-primary"
                      onClick={handleNewDocument}
                    >
                      <FilePlus2 size={15} />
                      <span>New Document</span>
                    </button>
                    <button
                      type="button"
                      className="doc-sidebar-nav-btn"
                      onClick={() => setActiveTab('event-template')}
                    >
                      <FileText size={15} />
                      <span>Event Report Template</span>
                    </button>
                    <button
                      type="button"
                      className="doc-sidebar-nav-btn"
                      onClick={() => setIsHistoryOpen(true)}
                    >
                      <History size={15} />
                      <span>Document History</span>
                    </button>
                  </div>

                  <div className="doc-sidebar-section">
                    <div className="doc-sidebar-heading">Saved Drafts ({draftsList.length})</div>
                    {draftsList.length === 0 ? (
                      <div className="doc-sidebar-empty">No saved drafts yet.</div>
                    ) : (
                      <div className="doc-sidebar-list">
                        {draftsList.slice(0, 8).map((dr) => {
                          const isActive = Number(activeDraftId) === Number(dr.id);
                          const mapCount = countSelectedMappings(dr.outcome_mapping);
                          return (
                            <div key={dr.id} className={`doc-sidebar-item ${isActive ? 'is-active' : ''}`}>
                              <button
                                type="button"
                                className="doc-sidebar-item-btn"
                                onClick={() => handleSelectDraft(dr)}
                                title={`Open "${dr.title}" (${mapCount} CO mapped)`}
                              >
                                <span className="doc-sidebar-item-title">{dr.title}</span>
                                <span className="doc-sidebar-item-meta">
                                  {mapCount > 0 ? `${mapCount} CO` : dr.output_format?.toUpperCase() || 'DOCX'}
                                </span>
                              </button>
                              <button
                                type="button"
                                className="doc-sidebar-item-del"
                                onClick={() => handleDeleteDraft(dr.id)}
                                aria-label={`Delete draft ${dr.title}`}
                              >
                                <X size={12} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="doc-sidebar-section">
                    <div className="doc-sidebar-heading">Generated &amp; Recent Docs ({programDocs.length})</div>
                    {programDocs.length === 0 ? (
                      <div className="doc-sidebar-empty">No archived program docs yet.</div>
                    ) : (
                      <div className="doc-sidebar-list">
                        {programDocs.slice(0, 6).map((doc) => (
                          <button
                            key={doc.id}
                            type="button"
                            className="doc-sidebar-nav-btn"
                            onClick={() => handleOpenDocument(doc)}
                            title={`Open ${doc.title}`}
                          >
                            <FolderOpen size={14} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {doc.title}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </aside>
              )}

              {/* PANEL 2: MAIN CONVERSATION, SETUP & STICKY COMPOSER */}
              <section
                className={`doc-studio-main no-print ${
                  mobilePanelTab === 'preview' ? 'is-mobile-hidden' : ''
                }`}
                data-testid="doc-studio-main"
              >
                <div className="doc-studio-main-scroll">
                {/* Collapsible Template, Metadata & Outcome Mapping Setup Drawer */}
                <div className={`doc-setup-card ${mobilePanelTab === 'setup' ? 'is-mobile-focused' : ''}`}>
                  <div className="doc-setup-card-head">
                    <button
                      type="button"
                      className="doc-setup-collapse-btn"
                      onClick={() => setShowSetupDrawer((s) => !s)}
                    >
                      <Bot size={16} color="#ea580c" />
                      <span>Template, Metadata &amp; Outcome Mapping Setup</span>
                      <span className="doc-setup-badge">{outcomeSelectedCount}/60 CO-PO</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={savingDraft}
                      onClick={handleSaveDraft}
                    >
                      <Save size={13} />
                      <span>{savingDraft ? 'Saving...' : activeDraftId ? 'Update Draft' : 'Save Draft'}</span>
                    </button>
                  </div>

                  {(showSetupDrawer || mobilePanelTab === 'setup') && (
                    <div className="doc-setup-card-body">
                      {/* Row 1: Title + Optional Template */}
                      <div className="doc-setup-grid">
                        <div className="form-group">
                          <label className="form-label">Document Title</label>
                          <input
                            type="text"
                            className="form-control"
                            placeholder="e.g. EcoTech Hackathon Event Report"
                            value={aiTitle}
                            onChange={(e) => setAiTitle(e.target.value)}
                          />
                        </div>

                        <div className="form-group">
                          <label className="form-label">Template (Optional DOCX/PDF/PPTX)</label>
                          <div className="doc-template-inline-picker">
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => document.getElementById('sticAiTemplateInput').click()}
                            >
                              <Upload size={14} />
                              <span>{templateFile ? templateFile.name : 'Attach Template'}</span>
                            </button>
                            {templateFile && (
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => setTemplateFile(null)}
                                aria-label="Remove attached template"
                              >
                                <X size={13} />
                              </button>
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
                      </div>

                      {/* Row 2: Program, Category, Format */}
                      <div className="doc-setup-grid-3">
                        <div className="form-group">
                          <label className="form-label">Program</label>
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
                            <option value="docx">Word (.docx)</option>
                            <option value="pdf">PDF (.pdf)</option>
                          </select>
                        </div>
                      </div>

                      {/* Row 3: Interactive Outcome Mapping */}
                      <div style={{ marginTop: '8px' }}>
                        <OutcomeMappingTable
                          value={outcomeMapping}
                          onChange={setOutcomeMapping}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Conversation Thread */}
                <div
                  ref={chatScrollRef}
                  className={`doc-chat-thread ${mobilePanelTab === 'setup' ? 'is-mobile-hidden' : ''}`}
                  data-testid="doc-chat-thread"
                >
                  {chatMessages.length === 0 ? (
                    <div className="doc-chat-welcome">
                      <div className="doc-chat-welcome-icon">
                        <Bot size={28} color="#ea580c" />
                      </div>
                      <h4>STIC AI Document Assistant</h4>
                      <p className="description">
                        Type event notes, attach or paste screenshots (Ctrl+V), toggle Outcome Mapping cells above, and press Enter or click Generate Document. Your live A4 preview updates on the right.
                      </p>
                    </div>
                  ) : (
                    chatMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`doc-chat-bubble-row ${msg.role === 'user' ? 'is-user' : 'is-assistant'}`}
                      >
                        <div className={`doc-chat-bubble ai-message ${msg.role === 'user' ? 'is-user' : 'is-assistant'}`}>
                          <div className="doc-chat-bubble-head">
                            <strong>{msg.role === 'user' ? 'You' : 'STIC AI'}</strong>
                            <span>{msg.timestamp || ''}</span>
                          </div>
                          {(msg.text || msg.improvements) && (
                            <div className="doc-chat-bubble-body">
                              {msg.title && <div style={{ fontWeight: 700, marginBottom: '4px' }}>{msg.title}</div>}
                              <div>{msg.text || msg.improvements}</div>
                              {msg.wordCount > 0 && (
                                <div style={{ marginTop: '4px', fontSize: '0.74rem', opacity: 0.8 }}>
                                  {msg.wordCount} words · {(msg.fileType || 'DOCX').toUpperCase()} ready
                                </div>
                              )}
                            </div>
                          )}
                          {Array.isArray(msg.images) && msg.images.length > 0 && (
                            <div className="doc-chat-bubble-imgs">
                              {msg.images.map((im) => (
                                <img key={im.id || im.previewUrl} src={im.previewUrl} alt={im.caption || 'Attached snapshot'} />
                              ))}
                            </div>
                          )}
                          {msg.result && (
                            <div className="doc-chat-result-actions">
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => triggerDownload(msg.result.download_url, msg.result.file_name)}
                              >
                                <Download size={13} />
                                <span>Download {(msg.result.file_type || 'DOCX').toUpperCase()}</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => setIsFullscreenPreviewOpen(true)}
                              >
                                <Maximize2 size={13} /> Preview A4
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}

                  {generating && (
                    <div className="doc-chat-bubble-row is-assistant">
                      <div className="doc-chat-bubble is-assistant is-loading">
                        <Loader2 size={16} className="spin" color="#ea580c" />
                        <span>Drafting report, applying Outcome Mapping &amp; formatting A4 document...</span>
                      </div>
                    </div>
                  )}
                </div>
                </div>

                {/* STICKY BOTTOM UNIFIED CHATGPT-STYLE COMPOSER */}
                <div className="doc-composer-sticky-wrap">
                  {outcomeSelectedCount > 0 && (
                    <div className="stic-ai-outcome-live-strip is-writer" data-testid="writer-outcome-summary">
                      <div className="stic-ai-outcome-live-head">
                        <span>Outcome Mapping Auto-Context</span>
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

                    {/* Program Gallery Picker Drawer */}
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

                    {/* Attached Image Thumbnails Above Textarea with Reorder & Remove */}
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
                            <div className="composer-thumb-reorder-row">
                              <button
                                type="button"
                                className="composer-thumb-move-btn"
                                disabled={idx === 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleReorderPicture(idx, -1);
                                }}
                                title="Move image left"
                                aria-label={`Move Fig ${idx + 1} left`}
                              >
                                <ChevronLeft size={10} />
                              </button>
                              <button
                                type="button"
                                className="composer-thumb-move-btn"
                                disabled={idx === pictureItems.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleReorderPicture(idx, 1);
                                }}
                                title="Move image right"
                                aria-label={`Move Fig ${idx + 1} right`}
                              >
                                <ChevronRight size={10} />
                              </button>
                            </div>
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

                    {/* Auto-Expanding Textarea: Enter to send, Shift+Enter for newline */}
                    <textarea
                      ref={matterRef}
                      className="chatgpt-composer-textarea"
                      rows={2}
                      value={pastedMatter}
                      onChange={(e) => {
                        setPastedMatter(e.target.value);
                        adjustComposerHeight();
                      }}
                      onPaste={handleComposerPaste}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
                          e.preventDefault();
                          if (!generating) {
                            handleGenerateWithSticAi();
                          }
                        } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !generating) {
                          e.preventDefault();
                          handleGenerateWithSticAi();
                        }
                      }}
                      disabled={generating}
                      placeholder="Write event notes or prompt... Enter to generate, Shift+Enter for new line, Ctrl+V to paste screenshots"
                    />

                    {/* Composer Bottom Controls */}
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

                        {pictureItems.length > 0 && (
                          <button
                            type="button"
                            className="composer-pill-btn"
                            onClick={() => {
                              pictureItems.forEach((p) => {
                                if (p.isObjectUrl && p.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(p.previewUrl);
                              });
                              setPictureItems([]);
                            }}
                          >
                            <Trash2 size={12} /> Clear ({pictureItems.length})
                          </button>
                        )}

                        <span className="composer-hint-text">
                          {generating
                            ? 'Stic AI is generating...'
                            : isComposerDragOver
                            ? 'Drop images here'
                            : 'Enter sends · Shift+Enter newline'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm doc-generate-prominent-btn"
                          data-testid="generate-document-prominent-btn"
                          onClick={handleGenerateWithSticAi}
                          disabled={generating}
                        >
                          <Sparkles size={14} />
                          <span>{generating ? 'Generating...' : 'Generate Document'}</span>
                        </button>
                        <button
                          type="button"
                          className="composer-send-btn"
                          data-testid="composer-generate-btn"
                          onClick={handleGenerateWithSticAi}
                          disabled={generating}
                          title="Send & Generate Document"
                          aria-label="Send and generate document"
                        >
                          {generating ? <Loader2 size={18} className="spin" /> : <ArrowUp size={18} strokeWidth={2.6} />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* PANEL 3: RIGHT LIVE A4 PREVIEW PANEL */}
              {(showRightPreview || mobilePanelTab === 'preview') && (
                <aside
                  className={`doc-studio-preview no-print ${
                    mobilePanelTab !== 'preview' && !showRightPreview ? 'is-hidden' : ''
                  } ${mobilePanelTab === 'preview' ? 'is-mobile-active' : ''}`}
                  data-testid="doc-studio-preview"
                >
                  <div className="doc-preview-toolbar">
                    <div className="doc-preview-toolbar-group">
                      <span className="doc-preview-title">
                        <Eye size={15} color="#ea580c" />
                        <span>Live A4 Preview</span>
                      </span>
                      <div className="doc-preview-pager">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={safePreviewPage <= 1}
                          onClick={() => setPreviewPageNum((p) => Math.max(1, p - 1))}
                          aria-label="Previous preview page"
                        >
                          <ChevronLeft size={13} />
                        </button>
                        <span>
                          {safePreviewPage}/{totalPreviewPages}
                        </span>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={safePreviewPage >= totalPreviewPages}
                          onClick={() => setPreviewPageNum((p) => Math.min(totalPreviewPages, p + 1))}
                          aria-label="Next preview page"
                        >
                          <ChevronRight size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="doc-preview-toolbar-group">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setPreviewZoom((z) => Math.max(0.55, +(z - 0.1).toFixed(2)))}
                        title="Zoom Out"
                        aria-label="Zoom out preview"
                      >
                        <ZoomOut size={13} />
                      </button>
                      <span className="doc-preview-zoom-val">{Math.round(previewZoom * 100)}%</span>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setPreviewZoom((z) => Math.min(1.4, +(z + 0.1).toFixed(2)))}
                        title="Zoom In"
                        aria-label="Zoom in preview"
                      >
                        <ZoomIn size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => window.print()}
                        title="Print Preview"
                        aria-label="Print live preview"
                      >
                        <Printer size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setIsFullscreenPreviewOpen(true)}
                        title="Full-Screen Preview"
                        aria-label="Open full-screen preview"
                      >
                        <Maximize2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* A4 White Paper Scroll Stage */}
                  <div className="doc-preview-paper-stage">
                    {renderLiveA4Paper(safePreviewPage)}
                  </div>

                  {/* Action Controls Footer */}
                  <div className="doc-preview-actions-footer">
                    {generatedResult ? (
                      <>
                        {generatedResult.aiImprovements && (
                          <div className="doc-ai-notes-banner">
                            <strong>Stic AI Enhancements:</strong> {generatedResult.aiImprovements}
                          </div>
                        )}

                        <div className="doc-preview-archive-row">
                          <select
                            className="form-control"
                            value={aiProgramId}
                            onChange={(e) => {
                              setAiProgramId(e.target.value);
                              setSavedToDocsDone(false);
                            }}
                          >
                            <option value="">-- Save to Program --</option>
                            {programsList.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.program_code})
                              </option>
                            ))}
                            <option value="__general__">General STIC Archive</option>
                          </select>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={savingToDocs || savedToDocsDone}
                            onClick={handleUploadGeneratedToProgramDocs}
                          >
                            <Upload size={14} />
                            <span>{savedToDocsDone ? 'Archived ✓' : savingToDocs ? 'Saving...' : 'Save to Program Docs'}</span>
                          </button>
                        </div>

                        <div className="doc-preview-export-grid">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              if ((generatedResult.file_type || '').toLowerCase() === 'pdf') {
                                triggerDownload(generatedResult.download_url, generatedResult.file_name);
                              } else {
                                handleGenerateWithSticAi('pdf');
                              }
                            }}
                            disabled={generating}
                            data-testid="preview-download-pdf-btn"
                          >
                            <Download size={14} />
                            <span>Download PDF</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              if ((generatedResult.file_type || '').toLowerCase() === 'docx') {
                                triggerDownload(generatedResult.download_url, generatedResult.file_name);
                              } else {
                                handleGenerateWithSticAi('docx');
                              }
                            }}
                            disabled={generating}
                            data-testid="preview-download-docx-btn"
                          >
                            <Download size={14} />
                            <span>Download Word (.docx)</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => setActiveTab('event-template')}
                          >
                            <Edit3 size={14} /> Edit Document
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => handleGenerateWithSticAi()}
                            disabled={generating}
                          >
                            <RefreshCw size={14} className={generating ? 'spin' : ''} /> Regenerate
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={savingDraft}
                            onClick={handleSaveDraft}
                          >
                            <Save size={14} /> Save Draft
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="doc-preview-export-grid">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={handleGenerateWithSticAi}
                          disabled={generating}
                        >
                          <Sparkles size={14} /> Generate Report
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={savingDraft}
                          onClick={handleSaveDraft}
                        >
                          <Save size={14} /> Save Draft
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={handleCopyText}
                        >
                          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy Text'}
                        </button>
                      </div>
                    )}
                  </div>
                </aside>
              )}
            </div>

            {/* DOCUMENT HISTORY MODAL */}
            {isHistoryOpen && (
              <div className="modal-overlay" onClick={() => setIsHistoryOpen(false)}>
                <div className="modal-card" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header">
                    <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <History size={18} color="#ea580c" /> Document History &amp; Saved Drafts
                    </h3>
                    <button type="button" className="btn-icon" onClick={() => setIsHistoryOpen(false)} aria-label="Close document history">
                      <X size={16} />
                    </button>
                  </div>
                  <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '65vh', overflowY: 'auto' }}>
                    {draftsList.length === 0 ? (
                      <p style={{ color: 'var(--text-muted)', margin: 0 }}>No saved drafts yet. Click Save Draft to store a report draft.</p>
                    ) : (
                      draftsList.map((dr) => {
                        const mapCount = countSelectedMappings(dr.outcome_mapping);
                        return (
                          <div key={dr.id} className="doc-history-row">
                            <div>
                              <strong>{dr.title}</strong>
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                {dr.category || 'Report'} · {(dr.output_format || 'docx').toUpperCase()} · {mapCount} Outcome cells mapped
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => {
                                  handleSelectDraft(dr);
                                  setIsHistoryOpen(false);
                                }}
                              >
                                Restore
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => handleDeleteDraft(dr.id)}
                                aria-label={`Delete draft ${dr.title}`}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* FULL-SCREEN A4 PREVIEW MODAL */}
            {isFullscreenPreviewOpen && (
              <div className="modal-overlay" onClick={() => setIsFullscreenPreviewOpen(false)}>
                <div
                  className="modal-card"
                  style={{ maxWidth: '94vw', width: '980px', maxHeight: '94vh', display: 'flex', flexDirection: 'column' }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="modal-header">
                    <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Eye size={18} color="#ea580c" /> Full-Screen Live A4 Preview · Page {safePreviewPage} of {totalPreviewPages}
                    </h3>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      {totalPreviewPages > 1 && (
                        <>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={safePreviewPage <= 1}
                            onClick={() => setPreviewPageNum((p) => Math.max(1, p - 1))}
                          >
                            <ChevronLeft size={14} /> Prev
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={safePreviewPage >= totalPreviewPages}
                            onClick={() => setPreviewPageNum((p) => Math.min(totalPreviewPages, p + 1))}
                          >
                            Next <ChevronRight size={14} />
                          </button>
                        </>
                      )}
                      {generatedResult && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => triggerDownload(generatedResult.download_url, generatedResult.file_name)}
                        >
                          <Download size={14} /> Download
                        </button>
                      )}
                      <button type="button" className="btn-icon" onClick={() => setIsFullscreenPreviewOpen(false)} aria-label="Close full screen preview">
                        <X size={16} />
                      </button>
                    </div>
                  </div>
                  <div className="modal-body" style={{ overflow: 'auto', padding: '24px', background: 'rgba(15, 23, 42, 0.14)', display: 'flex', justifyContent: 'center' }}>
                    {renderLiveA4Paper(safePreviewPage)}
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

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
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleSafeProgramDocDownload(doc)}
                            data-testid={`program-doc-download-${doc.id}`}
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
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleSafeProgramDocDownload(viewerDoc)}
                  data-testid="program-doc-viewer-download-btn"
                >
                  <Download size={14} /> Download
                </button>
                <button className="btn-icon" onClick={closeViewer}><X size={16} /></button>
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
                <div
                  className="program-doc-a4-sheet program-doc-a4-word-body"
                  data-testid="program-doc-paper-sheet"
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
                        background: '#fff7ed',
                        border: '1px solid rgba(234, 88, 12, 0.35)',
                        color: '#c2410c',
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
                                margin: '8px 0',
                                textAlign: 'center',
                                padding: '8px',
                                borderRadius: '4px',
                                background: '#ffffff',
                                border: '1px solid #e2e8f0'
                              }}
                            >
                              <img
                                src={block.src}
                                alt={block.name || `Document Picture ${bIdx + 1}`}
                                style={{
                                  maxWidth: '100%',
                                  maxHeight: '460px',
                                  borderRadius: '2px',
                                  display: 'block',
                                  margin: '0 auto',
                                  objectFit: 'contain'
                                }}
                              />
                              {block.name && (
                                <figcaption style={{ marginTop: '6px', fontSize: '0.75rem', color: '#475569' }}>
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
                                color: '#0f172a',
                                fontWeight: 700,
                                fontSize: '1.04rem'
                              }}
                            >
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
