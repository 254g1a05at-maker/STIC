import React, { useState, useEffect, useRef } from 'react';
import {
  Video,
  Plus,
  Play,
  Trash2,
  X,
  Upload,
  Sparkles,
  Maximize2,
  Download
} from 'lucide-react';
import { api } from '../api';
import ClubAnimationStudio from '../components/ClubAnimationStudio';

export default function VideosView({ showToast, allPrograms }) {
  const [videos, setVideos] = useState([]);
  const [selectedProgram, setSelectedProgram] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploadingDirect, setUploadingDirect] = useState(false);

  // Animation Studio State
  const [isStudioModalOpen, setIsStudioModalOpen] = useState(false);
  const [showStudioInline, setShowStudioInline] = useState(true);

  // Hidden file input for direct one-click video file upload
  const directVideoInputRef = useRef(null);

  // Add Video Modal State (for links or custom title/description)
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [programId, setProgramId] = useState('');
  const [videoFile, setVideoFile] = useState(null);

  useEffect(() => {
    fetchVideos();
  }, [selectedProgram]);

  const fetchVideos = async () => {
    try {
      setLoading(true);
      const params = {};
      if (selectedProgram) params.program_id = selectedProgram;
      const res = await api.getVideos(params);
      setVideos(res.data || []);
    } catch (err) {
      showToast('error', 'Error fetching videos', err.message);
    } finally {
      setLoading(false);
    }
  };

  // Direct video file upload straight from Archived Videos section
  const handleDirectVideoSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploadingDirect(true);
      const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Club Video Recording';
      const data = new FormData();
      data.append('title', cleanTitle);
      if (selectedProgram) data.append('program_id', selectedProgram);
      data.append('video', file);

      await api.createVideo(data);
      showToast('success', 'Video Uploaded', `"${cleanTitle}" added to video archives.`);
      fetchVideos();
    } catch (err) {
      showToast('error', 'Video Upload Failed', err.message);
    } finally {
      e.target.value = '';
      setUploadingDirect(false);
    }
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!title) {
      showToast('error', 'Validation Error', 'Title is required.');
      return;
    }

    try {
      if (videoFile) {
        const data = new FormData();
        data.append('title', title);
        if (description) data.append('description', description);
        if (programId) data.append('program_id', programId);
        data.append('video', videoFile);
        await api.createVideo(data);
      } else if (videoUrl) {
        await api.createVideo({
          title,
          description,
          video_url: videoUrl,
          program_id: programId || null
        });
      } else {
        showToast('error', 'Validation Error', 'Provide a video file or link.');
        return;
      }

      showToast('success', 'Video Added', `"${title}" has been saved.`);
      setIsAddOpen(false);
      setTitle('');
      setDescription('');
      setVideoUrl('');
      setVideoFile(null);
      fetchVideos();
    } catch (err) {
      showToast('error', 'Failed to save video', err.message);
    }
  };

  const handleDelete = async (vidId) => {
    if (!window.confirm('Are you sure you want to delete this video recording?')) return;
    try {
      await api.deleteVideo(vidId);
      showToast('success', 'Video Deleted', 'Video record removed.');
      fetchVideos();
    } catch (err) {
      showToast('error', 'Delete Failed', err.message);
    }
  };

  return (
    <div className="page-container">
      {/* Hidden Direct Video File Input */}
      <input
        ref={directVideoInputRef}
        type="file"
        accept="video/*"
        style={{ display: 'none' }}
        onChange={handleDirectVideoSelected}
      />

      {/* Top Header */}
      <div className="page-header-row no-print" style={{ alignItems: 'center' }}>
        <div className="page-title-wrap">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'rgba(56, 189, 248, 0.12)',
                border: '1px solid rgba(56, 189, 248, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#38bdf8'
              }}
            >
              <Video size={24} />
            </div>
            <div>
              <h1>VIDEO ARCHIVES</h1>
              <p>Keynotes, hackathon pitches, prototype walkthroughs, and video recordings archive</p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button className="btn btn-outline" onClick={() => setIsStudioModalOpen(true)}>
            <Sparkles size={16} /> Open Animation Studio
          </button>
          <button
            className="btn btn-outline"
            onClick={() => {
              setProgramId(selectedProgram || '');
              setIsAddOpen(true);
            }}
          >
            <Plus size={16} /> Add Video Link
          </button>
        </div>
      </div>

      {/* FEATURED: OFFICIAL STIC CLUB BRAND ANIMATION */}
      <div style={{ marginBottom: '28px' }}>
        <div
          style={{
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(56, 189, 248, 0.05) 50%, rgba(249, 115, 22, 0.06) 100%)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            borderRadius: 'var(--radius-xl)',
            padding: '24px',
            boxShadow: '0 12px 36px rgba(0,0,0,0.25)',
            position: 'relative',
            overflow: 'hidden'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '14px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.2)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.4)' }}>
                  <Sparkles size={12} style={{ display: 'inline', marginRight: '4px' }} />
                  Official Club Identity
                </span>
                <span className="badge" style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.3)' }}>
                  Clean Modern & Academic (1080p HD)
                </span>
              </div>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 800, margin: '6px 0 2px 0', color: 'var(--text-main)' }}>
                Official STIC Club Brand Animation & Motion Graphics
              </h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', margin: 0 }}>
                CSE Department · Srinivasa Ramanujan Institute of Technology · &ldquo;Innovate with Purpose. Sustain with Vision. Impact the Future.&rdquo;
              </p>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                className="btn btn-outline btn-sm"
                onClick={() => setShowStudioInline(!showStudioInline)}
              >
                {showStudioInline ? 'Collapse Player' : 'Expand Player'}
              </button>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => setIsStudioModalOpen(true)}
              >
                <Maximize2 size={14} /> Fullscreen Studio
              </button>
              <a
                href="/stic-animation.mp4?v=2"
                download="STIC_SRIT_Official_Animation.mp4"
                className="btn btn-outline btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <Download size={14} /> Download Video
              </a>
            </div>
          </div>

          {showStudioInline && (
            <div style={{ marginTop: '16px' }}>
              <ClubAnimationStudio autoPlay={true} />
            </div>
          )}
        </div>
      </div>

      {/* MAIN SECTION: ARCHIVED VIDEOS GRID (No extra DP/Cover section) */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
            Archived Videos ({videos.length})
          </h2>

          {/* Filter Bar & Direct Upload Video */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div className="filter-bar" style={{ margin: 0 }}>
              <select
                className="filter-select"
                value={selectedProgram}
                onChange={(e) => setSelectedProgram(e.target.value)}
              >
                <option value="">All Programs ({allPrograms?.length || 0})</option>
                {(allPrograms || []).map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.program_code})</option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={uploadingDirect}
              onClick={() => directVideoInputRef.current?.click()}
            >
              <Upload size={14} />
              <span>{uploadingDirect ? 'Uploading...' : 'Upload Video'}</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <div style={{ display: 'inline-block', width: '32px', height: '32px', border: '3px solid var(--border-subtle)', borderTopColor: 'var(--primary-light)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
            <p style={{ marginTop: '12px' }}>Loading video records...</p>
          </div>
        ) : videos.length === 0 ? (
          <div
            className="stic-card"
            style={{ padding: '50px', textAlign: 'center', color: 'var(--text-subtle)', cursor: 'pointer' }}
            onClick={() => directVideoInputRef.current?.click()}
          >
            <Video size={40} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
            <h3>No Video Recordings Linked</h3>
            <p style={{ marginTop: '4px', marginBottom: '16px', fontSize: '0.88rem' }}>
              Click here or click &ldquo;Upload Video&rdquo; to choose a video file from your device, or use &ldquo;Add Video Link&rdquo;.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={uploadingDirect}
              onClick={(e) => {
                e.stopPropagation();
                directVideoInputRef.current?.click();
              }}
            >
              <Upload size={14} /> {uploadingDirect ? 'Uploading...' : 'Choose Video File'}
            </button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '20px' }}>
            {videos.map((v) => (
              <div key={v.id} className="stic-card" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div className="card-body">
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px', marginBottom: '8px' }}>
                    <h3 style={{ fontSize: '1.05rem', lineHeight: 1.35, color: 'var(--text-main)' }}>{v.title}</h3>
                    <span className="badge badge-info">{v.video_type === 'file' ? 'Uploaded File' : 'Stream Link'}</span>
                  </div>

                  <div style={{ fontSize: '0.74rem', color: 'var(--primary-light)', fontWeight: 600, marginBottom: '10px' }}>
                    {v.program_name ? `${v.program_name} (${v.program_code})` : 'STIC General Broadcast'}
                  </div>

                  {v.description && (
                    <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.5, marginBottom: '16px' }}>
                      {v.description}
                    </p>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '8px', padding: '12px 20px', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-surface-elevated)' }}>
                  {v.video_url && (
                    v.video_url.includes('stic-animation') ? (
                      <button
                        type="button"
                        onClick={() => setIsStudioModalOpen(true)}
                        className="btn btn-primary btn-sm"
                        style={{ flex: 1, justifyContent: 'center' }}
                      >
                        <Play size={13} fill="currentColor" />
                        <span>Watch Broadcast</span>
                      </button>
                    ) : (
                      <a
                        href={v.video_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-primary btn-sm"
                        style={{ flex: 1, justifyContent: 'center', textDecoration: 'none' }}
                      >
                        <Play size={13} fill="currentColor" />
                        <span>Watch Broadcast</span>
                      </a>
                    )
                  )}
                  <button
                    className="btn btn-outline btn-sm btn-icon"
                    onClick={() => handleDelete(v.id)}
                    style={{ color: 'var(--danger)' }}
                    title="Delete Video"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Video Modal */}
      {isAddOpen && (
        <div className="modal-backdrop no-print" onClick={() => setIsAddOpen(false)}>
          <div className="modal-content" style={{ maxWidth: '540px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>+ Add Video Broadcast</h2>
              <button className="btn-icon" onClick={() => setIsAddOpen(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleAddSubmit}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="form-group">
                  <label className="form-label required">Video Title</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Sustainathon 2026 Pitch Presentations"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Related Program</label>
                  <select
                    className="form-control"
                    value={programId}
                    onChange={(e) => setProgramId(e.target.value)}
                  >
                    <option value="">General STIC Broadcast (No Program)</option>
                    {(allPrograms || []).map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.program_code})</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Video URL (YouTube / Google Drive)</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="https://youtube.com/watch?v=..."
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Or Upload Video File</label>
                  <input
                    type="file"
                    accept="video/*"
                    className="form-control"
                    onChange={(e) => setVideoFile(e.target.files[0])}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Description / Summary</label>
                  <textarea
                    className="form-control"
                    rows={3}
                    placeholder="Brief description of the recorded presentation..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setIsAddOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Video</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: FULL ANIMATION STUDIO */}
      {isStudioModalOpen && (
        <div className="modal-backdrop no-print" onClick={() => setIsStudioModalOpen(false)} style={{ zIndex: 1100 }}>
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '1120px', width: '95vw', padding: 0, overflow: 'hidden', background: '#090d16', border: '1px solid rgba(56, 189, 248, 0.3)' }}
          >
            <ClubAnimationStudio onClose={() => setIsStudioModalOpen(false)} autoPlay={true} />
          </div>
        </div>
      )}
    </div>
  );
}
