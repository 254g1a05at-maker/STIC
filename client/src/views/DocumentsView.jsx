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
  KeyRound,
  FolderOpen
} from 'lucide-react';
import { api } from '../api';

export default function DocumentsView({ showToast, allPrograms = [], openAddTrigger, onCloseAddTrigger }) {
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
  const [aiProgramId, setAiProgramId] = useState('');
  const [aiTitle, setAiTitle] = useState('');
  const [aiCategory, setAiCategory] = useState('Report');
  const [pastedMatter, setPastedMatter] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generatedResult, setGeneratedResult] = useState(null);
  const [savingToDocs, setSavingToDocs] = useState(false);
  const [savedToDocsDone, setSavedToDocsDone] = useState(false);
  const [copied, setCopied] = useState(false);

  // Stic AI Key Config toggle
  const [showKeySetup, setShowKeySetup] = useState(false);
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [savingKey, setSavingKey] = useState(false);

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

  const handleSaveAiKey = async (e) => {
    e.preventDefault();
    if (!apiKeyDraft.trim().startsWith('sk-')) {
      showToast('error', 'Invalid Key', 'API key must start with sk-...');
      return;
    }
    try {
      setSavingKey(true);
      await api.configureAiKey(apiKeyDraft.trim());
      setApiKeyDraft('');
      setShowKeySetup(false);
      showToast('success', 'Stic AI Activated', 'OpenAI ChatGPT API key saved successfully.');
    } catch (err) {
      showToast('error', 'Config Failed', err.message);
    } finally {
      setSavingKey(false);
    }
  };

  const handleTemplateSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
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

  const handleGenerateWithSticAi = async () => {
    if (!pastedMatter.trim() || pastedMatter.trim().length < 8) {
      showToast('error', 'Matter Required', 'Please enter or paste your document notes/matter for Stic AI.');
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
      fd.append('matter', pastedMatter.trim());

      const res = await api.generateDocumentWithSticAi(fd);
      setGeneratedResult(res.data);
      showToast('success', 'Generated by Stic AI!', 'Your document is ready to preview, download, or upload to Program Documents.');
    } catch (err) {
      showToast('error', 'Stic AI Error', err.message);
      if (err.message && err.message.toLowerCase().includes('key')) {
        setShowKeySetup(true);
      }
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
        program_id: aiProgramId === '__general__' ? null : Number(aiProgramId)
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
    <div className="page-container">
      {/* Top Header */}
      <div className="page-header-row no-print" style={{ alignItems: 'center' }}>
        <div className="page-title-wrap">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'rgba(234, 88, 12, 0.14)',
                border: '1.5px solid #ea580c',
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
            className="btn btn-outline btn-sm"
            onClick={() => setShowKeySetup((p) => !p)}
            style={{ borderColor: '#ea580c', color: '#ea580c' }}
          >
            <KeyRound size={14} />
            <span>{showKeySetup ? 'Hide API Config' : 'Configure Stic AI'}</span>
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

      {showKeySetup && (
        <form
          onSubmit={handleSaveAiKey}
          className="no-print"
          style={{
            marginBottom: '20px',
            padding: '14px 18px',
            borderRadius: '12px',
            border: '1.5px solid #ea580c',
            background: 'rgba(234, 88, 12, 0.06)',
            display: 'flex',
            gap: '10px',
            alignItems: 'center',
            flexWrap: 'wrap'
          }}
        >
          <input
            type="password"
            className="form-input"
            placeholder="Paste OpenAI API Key (sk-proj-...)"
            value={apiKeyDraft}
            onChange={(e) => setApiKeyDraft(e.target.value)}
            style={{ flex: 1, minWidth: '240px', borderColor: '#ea580c' }}
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={savingKey}>
            {savingKey ? 'Saving...' : 'Activate Stic AI Key'}
          </button>
        </form>
      )}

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
            className={`tab-btn ${activeTab === 'program-docs' ? 'active' : ''}`}
            onClick={() => setActiveTab('program-docs')}
          >
            <FolderOpen size={16} />
            <span>Program Documents ({programDocs.length})</span>
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 1. STIC AI DOCUMENT STUDIO (Replaces My Templates)           */}
      {/* ============================================================ */}
      {activeTab === 'stic-ai' && (
        <div className="template-generator-grid">
          {/* LEFT: Template Upload + Matter Input */}
          <div className="template-editor-card no-print" style={{ border: '1.5px solid #ea580c' }}>
            <div style={{ borderBottom: '1.5px solid #ea580c', paddingBottom: '12px', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Bot size={18} color="#ea580c" />
                  <span>Stic AI · Template &amp; Document Writer</span>
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0 }}>
                  Upload a template (optional), enter your matter or notes, and let Stic AI draft &amp; build your file.
                </p>
              </div>
              <span className="badge" style={{ background: 'rgba(234, 88, 12, 0.14)', color: '#ea580c', border: '1px solid #ea580c', fontSize: '0.7rem', fontWeight: 800 }}>
                ChatGPT Powered
              </span>
            </div>

            {/* Template File Upload Dropzone */}
            <div className="form-group" style={{ marginBottom: '16px' }}>
              <label className="form-label" style={{ fontWeight: 700 }}>
                1. Upload Template File (Optional — DOCX, PPTX, PDF, or TXT)
              </label>
              <div
                onClick={() => document.getElementById('sticAiTemplateInput').click()}
                style={{
                  border: '2px dashed #ea580c',
                  borderRadius: '12px',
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
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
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

            <div className="form-group">
              <label className="form-label" style={{ fontSize: '0.9rem', fontWeight: 700, color: '#ea580c' }}>
                3. Matter / Notes / Prompt for Stic AI *
              </label>
              <textarea
                ref={matterRef}
                className="matter-textarea"
                rows={10}
                style={{
                  width: '100%',
                  fontSize: '0.93rem',
                  lineHeight: 1.6,
                  padding: '14px',
                  borderRadius: '12px',
                  border: '1.5px solid #ea580c',
                  background: 'var(--bg-main)',
                  color: 'var(--text-main)',
                  resize: 'vertical'
                }}
                value={pastedMatter}
                onChange={(e) => setPastedMatter(e.target.value)}
                placeholder="Write rough notes or paste your matter here. Stic AI will format, polish, and merge it into your document..."
              />
            </div>

            <button
              className="btn btn-primary"
              style={{
                width: '100%',
                padding: '14px',
                fontSize: '1rem',
                fontWeight: 800,
                justifyContent: 'center',
                marginTop: '14px',
                background: 'linear-gradient(135deg, #c2410c 0%, #ea580c 65%, #f97316 100%)',
                border: 'none'
              }}
              onClick={handleGenerateWithSticAi}
              disabled={generating}
            >
              <Sparkles size={18} />
              <span>{generating ? 'Stic AI is Writing Your Document...' : 'Generate Document with Stic AI'}</span>
            </button>
          </div>

          {/* RIGHT: Stic AI Output & Upload to Program Documents */}
          <div>
            <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <span style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Eye size={16} color="#ea580c" />
                <span>Stic AI Output &amp; Save to My Documents</span>
              </span>
            </div>

            {generatedResult ? (
              <div style={{ background: 'var(--bg-surface)', border: '1.5px solid #ea580c', borderRadius: 'var(--radius-xl)', padding: '24px' }}>
                <div style={{ textAlign: 'center', marginBottom: '18px' }}>
                  <CheckCircle2 size={38} color="#ea580c" style={{ margin: '0 auto 8px' }} />
                  <h3 style={{ color: 'var(--text-main)', fontWeight: 800, marginBottom: '4px' }}>
                    {generatedResult.title}
                  </h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', margin: 0 }}>
                    File: <strong>{generatedResult.file_name}</strong> ({(generatedResult.file_size / 1024).toFixed(1)} KB)
                  </p>
                </div>

                {generatedResult.aiImprovements && (
                  <div style={{ marginBottom: '16px', padding: '12px 14px', borderRadius: '10px', border: '1px solid #ea580c', background: 'rgba(234, 88, 12, 0.08)', fontSize: '0.82rem', color: 'var(--text-main)', lineHeight: 1.55 }}>
                    <strong style={{ color: '#ea580c' }}>Stic AI Enhancements:</strong> {generatedResult.aiImprovements}
                  </div>
                )}

                {/* Upload straight into Program Documents */}
                <div style={{ marginBottom: '16px', padding: '14px', borderRadius: '12px', border: '1.5px solid #ea580c', background: 'var(--bg-surface-elevated)' }}>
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
                    style={{ width: '100%', padding: '13px', justifyContent: 'center', fontWeight: 800 }}
                    onClick={() => triggerDownload(generatedResult.download_url, generatedResult.file_name)}
                  >
                    <Download size={17} />
                    <span>Download Document ({(generatedResult.file_type || 'DOCX').toUpperCase()})</span>
                  </button>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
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
                <div style={{ background: 'var(--bg-main)', border: '1px solid #ea580c', borderRadius: '12px', padding: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#ea580c', textTransform: 'uppercase' }}>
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
                </div>
              </div>
            ) : (
              <div
                style={{
                  background: 'var(--bg-surface)',
                  border: '2px dashed #ea580c',
                  borderRadius: 'var(--radius-xl)',
                  padding: '54px 24px',
                  textAlign: 'center'
                }}
              >
                <Bot size={48} style={{ color: '#ea580c', margin: '0 auto 12px' }} />
                <h4 style={{ color: 'var(--text-main)', fontWeight: 800, marginBottom: '6px' }}>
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
                  <label className="form-label" style={{ fontWeight: 800, color: '#ea580c' }}>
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
                    style={{ width: '100%', height: '68vh', border: '1.5px solid #ea580c', borderRadius: '10px', background: '#ffffff' }}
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
                    style={{ maxWidth: '100%', maxHeight: '68vh', borderRadius: '10px', border: '1.5px solid #ea580c' }}
                  />
                </div>
              ) : viewerData?.previewType === 'text' ? (
                <div
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1.5px solid #ea580c',
                    borderRadius: '12px',
                    padding: '24px',
                    maxHeight: '65vh',
                    overflowY: 'auto',
                    whiteSpace: 'pre-wrap',
                    fontSize: '0.92rem',
                    lineHeight: 1.7,
                    color: 'var(--text-main)'
                  }}
                >
                  {viewerData.extractedText}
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
    </div>
  );
}
