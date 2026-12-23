import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Download,
  ExternalLink,
  Upload,
  RefreshCw,
  Trash2,
  Edit2,
  Globe,
  EyeOff,
  X,
  Check
} from 'lucide-react';
import { api } from '../api';

const PDF_ZOOM_STEPS = [75, 100, 125, 150];

/**
 * Embedded Official STIC Document Viewer & Admin Lifecycle Section for HomeView.
 * Auto-displays the latest published PDF, supports page/zoom/fullscreen/download/new-tab,
 * and hides completely from non-admin visitors when empty or unpublished.
 */
export default function OfficialDocumentSection({
  sectionRef,
  canManage = false,
  showToast
}) {
  const [loading, setLoading] = useState(true);
  const [latestPublished, setLatestPublished] = useState(null);
  const [docsList, setDocsList] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [zoomPct, setZoomPct] = useState(100);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Admin modal / inline title editor states
  const [busy, setBusy] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');

  const uploadInputRef = useRef(null);
  const replaceInputRef = useRef(null);

  const fetchOfficialDocs = async () => {
    try {
      setLoading(true);
      const res = await api.getOfficialDocuments();
      const data = res?.data || {};
      const list = Array.isArray(data.documents) ? data.documents : [];
      const latest = data.latest_published || null;
      setDocsList(list);
      setLatestPublished(latest);
      setSelectedDocId((prev) => {
        if (prev && list.some((d) => Number(d.id) === Number(prev))) return prev;
        return latest?.id || list[0]?.id || null;
      });
    } catch {
      setDocsList([]);
      setLatestPublished(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOfficialDocs();
  }, []);

  const activeDoc = canManage
    ? (docsList.find((d) => Number(d.id) === Number(selectedDocId)) || latestPublished || docsList[0] || null)
    : latestPublished;

  useEffect(() => {
    setCurrentPage(1);
  }, [activeDoc?.id]);

  // Hide empty / unpublished document section completely from non-admin public visitors
  if (!loading && !canManage && !latestPublished) {
    return null;
  }

  const totalPages = Math.max(1, Number(activeDoc?.page_count) || 1);
  const buildPdfSrc = (doc, pg, z) => {
    if (!doc?.file_url) return '';
    return `${doc.file_url}#page=${pg}&zoom=${z}&toolbar=0&navpanes=0`;
  };

  const handleUploadNew = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setBusy(true);
      const fd = new FormData();
      fd.append('document', file);
      fd.append('title', uploadTitle.trim() || file.name.replace(/\.pdf$/i, '') || 'Official STIC Document');
      fd.append('is_published', '1');
      const res = await api.uploadOfficialDocument(fd);
      setUploadTitle('');
      if (res?.data?.id) setSelectedDocId(res.data.id);
      await fetchOfficialDocs();
      showToast?.('success', 'Official Document Published', 'Uploaded and published to Homepage PDF Viewer.');
    } catch (err) {
      showToast?.('error', 'Upload Failed', err.message || 'Could not upload PDF.');
    } finally {
      setBusy(false);
    }
  };

  const handleReplaceFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeDoc) return;
    try {
      setBusy(true);
      const fd = new FormData();
      fd.append('document', file);
      await api.updateOfficialDocument(activeDoc.id, fd);
      await fetchOfficialDocs();
      showToast?.('success', 'Document Replaced', 'Updated PDF file while preserving title & publication state.');
    } catch (err) {
      showToast?.('error', 'Replace Failed', err.message || 'Could not replace PDF.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTitle = async () => {
    if (!activeDoc || !titleDraft.trim()) return;
    try {
      setBusy(true);
      await api.updateOfficialDocument(activeDoc.id, { title: titleDraft.trim() });
      setIsEditingTitle(false);
      await fetchOfficialDocs();
      showToast?.('success', 'Title Updated', 'Saved updated Official Document title.');
    } catch (err) {
      showToast?.('error', 'Update Failed', err.message || 'Could not update title.');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePublish = async () => {
    if (!activeDoc) return;
    const nextState = Number(activeDoc.is_published) === 1 ? 0 : 1;
    try {
      setBusy(true);
      await api.updateOfficialDocument(activeDoc.id, { is_published: nextState });
      await fetchOfficialDocs();
      showToast?.(
        'info',
        nextState === 1 ? 'Document Published' : 'Document Unpublished',
        nextState === 1 ? 'Visible on the homepage to all members.' : 'Hidden from public visitors.'
      );
    } catch (err) {
      showToast?.('error', 'Status Update Failed', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDoc = async () => {
    if (!activeDoc) return;
    if (!window.confirm(`Permanently delete Official Document "${activeDoc.title}"?`)) return;
    try {
      setBusy(true);
      await api.deleteOfficialDocument(activeDoc.id);
      setSelectedDocId(null);
      await fetchOfficialDocs();
      showToast?.('success', 'Document Deleted', 'Removed Official STIC Document.');
    } catch (err) {
      showToast?.('error', 'Delete Failed', err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section ref={sectionRef} id="official-document" className="home-section" data-testid="official-document-section">
      <input
        ref={uploadInputRef}
        type="file"
        accept="application/pdf,.pdf"
        style={{ display: 'none' }}
        onChange={handleUploadNew}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="application/pdf,.pdf"
        style={{ display: 'none' }}
        onChange={handleReplaceFile}
      />

      <div className="home-section-header">
        <div>
          <div className="home-section-eyebrow">
            <FileText size={14} /> CHARTER &amp; CIRCULAR ARCHIVE
          </div>
          <h2>Official STIC Document</h2>
          <p className="description">
            Direct high-clarity preview of the official CSE – STIC charter, constitution, and institutional documentation.
          </p>
        </div>

        {canManage && (
          <div className="official-doc-admin-bar">
            {docsList.length > 1 && (
              <select
                className="form-control"
                style={{ width: 'auto', minWidth: '180px' }}
                value={activeDoc?.id || ''}
                onChange={(e) => setSelectedDocId(Number(e.target.value))}
                aria-label="Select Official Document Version"
              >
                {docsList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({Number(d.is_published) === 1 ? 'Published' : 'Draft'})
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              className="form-control"
              style={{ width: '200px' }}
              placeholder="New document title..."
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy}
              onClick={() => uploadInputRef.current?.click()}
              data-testid="official-doc-upload-btn"
            >
              <Upload size={14} />
              <span>{busy ? 'Uploading...' : 'Upload Document'}</span>
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="stic-card" style={{ padding: '42px', textAlign: 'center', color: 'var(--text-muted)' }}>
          Loading Official STIC Document...
        </div>
      ) : !activeDoc ? (
        <div className="home-empty-dropzone" onClick={() => uploadInputRef.current?.click()} data-testid="official-doc-empty-admin">
          <FileText size={36} color="#ea580c" style={{ margin: '0 auto 10px' }} />
          <h4>No Official STIC Document Uploaded Yet</h4>
          <p className="description" style={{ textAlign: 'center' }}>
            Upload your official STIC PDF charter or circular here. Public visitors will see it automatically once published.
          </p>
          <button type="button" className="btn btn-primary btn-sm" style={{ marginTop: '12px' }}>
            <Upload size={14} /> Upload Official PDF
          </button>
        </div>
      ) : (
        <div className="official-doc-glass-card" data-testid="official-doc-viewer-card">
          {/* Viewer Toolbar */}
          <div className="official-doc-toolbar">
            <div className="official-doc-title-area">
              <span className="official-doc-icon-pill">
                <FileText size={16} color="#ea580c" />
              </span>
              {isEditingTitle ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <input
                    type="text"
                    className="form-control"
                    style={{ height: '32px', width: '240px' }}
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    data-testid="official-doc-title-input"
                  />
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveTitle} disabled={busy} data-testid="official-doc-save-title-btn">
                    <Check size={13} /> Save
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setIsEditingTitle(false)}>
                    <X size={13} />
                  </button>
                </div>
              ) : (
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <h3 data-testid="official-doc-active-title">{activeDoc.title}</h3>
                    {canManage && (
                      <span className={`badge ${Number(activeDoc.is_published) === 1 ? 'badge-success' : 'badge-warning'}`}>
                        {Number(activeDoc.is_published) === 1 ? 'Published' : 'Unpublished'}
                      </span>
                    )}
                  </div>
                  <span className="official-doc-meta">
                    {activeDoc.file_name} · {Math.max(1, Math.round((activeDoc.file_size || 0) / 1024))} KB · {totalPages} Page{totalPages > 1 ? 's' : ''}
                  </span>
                </div>
              )}
            </div>

            <div className="official-doc-controls">
              {/* Page Navigation */}
              <div className="official-doc-ctrl-group">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  title="Previous Page"
                  data-testid="official-doc-prev-page"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="official-doc-page-counter tabular-nums" data-testid="official-doc-page-counter">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  title="Next Page"
                  data-testid="official-doc-next-page"
                >
                  <ChevronRight size={14} />
                </button>
              </div>

              {/* Zoom Controls */}
              <div className="official-doc-ctrl-group">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    const idx = PDF_ZOOM_STEPS.findIndex((z) => z >= zoomPct);
                    setZoomPct(PDF_ZOOM_STEPS[Math.max(0, (idx <= 0 ? 1 : idx) - 1)]);
                  }}
                  title="Zoom Out"
                >
                  <ZoomOut size={14} />
                </button>
                <span className="official-doc-zoom-label tabular-nums">{zoomPct}%</span>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    const idx = PDF_ZOOM_STEPS.findIndex((z) => z >= zoomPct);
                    setZoomPct(PDF_ZOOM_STEPS[Math.min(PDF_ZOOM_STEPS.length - 1, (idx < 0 ? 1 : idx) + 1)]);
                  }}
                  title="Zoom In"
                >
                  <ZoomIn size={14} />
                </button>
              </div>

              {/* Reader Actions */}
              <div className="official-doc-ctrl-group">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setIsFullscreen(true)}
                  data-testid="official-doc-fullscreen-btn"
                >
                  <Maximize2 size={14} />
                  <span>Full Screen</span>
                </button>
                <a
                  href={activeDoc.file_url}
                  download={activeDoc.file_name || `${activeDoc.title}.pdf`}
                  className="btn btn-primary btn-sm"
                  data-testid="official-doc-download-link"
                >
                  <Download size={14} />
                  <span>Download PDF</span>
                </a>
                <a
                  href={activeDoc.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-outline btn-sm"
                  data-testid="official-doc-newtab-link"
                >
                  <ExternalLink size={14} />
                  <span>Open in New Tab</span>
                </a>
              </div>

              {/* Admin Action Strip */}
              {canManage && (
                <div className="official-doc-ctrl-group">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={busy}
                    onClick={() => replaceInputRef.current?.click()}
                    title="Replace PDF File"
                    data-testid="official-doc-replace-btn"
                  >
                    <RefreshCw size={13} />
                    <span>Replace</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setTitleDraft(activeDoc.title || '');
                      setIsEditingTitle(true);
                    }}
                    title="Edit Title"
                    data-testid="official-doc-edit-title-btn"
                  >
                    <Edit2 size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={busy}
                    onClick={handleTogglePublish}
                    title={Number(activeDoc.is_published) === 1 ? 'Unpublish from Public' : 'Publish to Homepage'}
                    data-testid="official-doc-publish-btn"
                  >
                    {Number(activeDoc.is_published) === 1 ? <EyeOff size={13} /> : <Globe size={13} />}
                    <span>{Number(activeDoc.is_published) === 1 ? 'Unpublish' : 'Publish'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={busy}
                    onClick={handleDeleteDoc}
                    title="Delete Document"
                    data-testid="official-doc-delete-btn"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Embedded PDF Viewer Frame */}
          <div className="official-doc-viewer-frame">
            <iframe
              key={`${activeDoc.id}-${currentPage}-${zoomPct}`}
              src={buildPdfSrc(activeDoc, currentPage, zoomPct)}
              title={activeDoc.title || 'Official STIC Document'}
              className="official-doc-iframe"
            />
          </div>
        </div>
      )}

      {/* Fullscreen Reading Mode Modal */}
      {isFullscreen && activeDoc && (
        <div
          className="modal-overlay showcase-fullscreen-overlay"
          data-testid="official-doc-fullscreen-modal"
          onClick={() => setIsFullscreen(false)}
        >
          <div className="showcase-fullscreen-dialog" style={{ width: '96vw', height: '94vh' }} onClick={(e) => e.stopPropagation()}>
            <div className="showcase-fullscreen-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <FileText size={18} color="#ea580c" />
                <h3 style={{ margin: 0 }}>{activeDoc.title}</h3>
                <span className="official-doc-page-counter">Page {currentPage} of {totalPages}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-outline btn-sm" disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}>
                  <ChevronLeft size={14} /> Prev
                </button>
                <button type="button" className="btn btn-outline btn-sm" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}>
                  Next <ChevronRight size={14} />
                </button>
                <a href={activeDoc.file_url} download={activeDoc.file_name} className="btn btn-primary btn-sm">
                  <Download size={14} /> Download PDF
                </a>
                <button type="button" className="btn-icon" onClick={() => setIsFullscreen(false)} aria-label="Exit Fullscreen">
                  <X size={16} />
                </button>
              </div>
            </div>
            <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
              <iframe
                key={`fs-${activeDoc.id}-${currentPage}-${zoomPct}`}
                src={buildPdfSrc(activeDoc, currentPage, zoomPct)}
                title={`${activeDoc.title} Fullscreen`}
                style={{ width: '100%', height: '100%', border: 'none', background: '#ffffff', borderRadius: '8px' }}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
