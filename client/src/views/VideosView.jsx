import React, { useState, useEffect } from 'react';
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

/**
 * Ensures uploaded or Cloudinary video URLs resolve to a browser-playable MP4 stream.
 */
function toMp4PlaybackUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (trimmed.includes('res.cloudinary.com') && trimmed.includes('/video/upload/')) {
    let mp4Url = trimmed;
    if (!mp4Url.includes('/f_mp4')) {
      mp4Url = mp4Url.replace('/video/upload/', '/video/upload/f_mp4,vc_auto/');
    }
    mp4Url = mp4Url.replace(/\.(mov|mkv|avi|webm|3gp)(\?.*)?$/i, '.mp4$2');
    return mp4Url;
  }
  return trimmed;
}

function isDirectVideoFile(video) {
  const url = (video?.video_url || '').toLowerCase();
  if (video?.video_type === 'file') return true;
  if (url.startsWith('/uploads/') || url.includes('res.cloudinary.com/')) return true;
  return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url);
}

export default function VideosView({ showToast, allPrograms }) {
  const [videos, setVideos] = useState([]);
  const [selectedProgram, setSelectedProgram] = useState('');
  const [loading, setLoading] = useState(true);

  // Animation Studio State
  const [isStudioModalOpen, setIsStudioModalOpen] = useState(false);
  const [showStudioInline, setShowStudioInline] = useState(true);

  // Theater MP4 Player Modal State
  const [playingVideo, setPlayingVideo] = useState(null);

  // Upload / Add Video Modal State (asks specific program + MP4 file + optional skippable title)
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [programId, setProgramId] = useState('');
  const [videoFile, setVideoFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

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

  const openUploadModal = () => {
    setProgramId(selectedProgram || '');
    setTitle('');
    setDescription('');
    setVideoUrl('');
    setVideoFile(null);
    setIsAddOpen(true);
  };

  const submitVideoUpload = async ({ skipTitle = false } = {}) => {
    if (submitting) return;
    if (!videoFile && !videoUrl.trim()) {
      showToast('error', 'Video Required', 'Please choose an MP4 video file or enter a video link.');
      return;
    }

    const finalTitle = skipTitle ? '' : title.trim();

    try {
      setSubmitting(true);
      if (videoFile) {
        const data = new FormData();
        data.append('title', finalTitle);
        if (description.trim()) data.append('description', description.trim());
        if (programId) data.append('program_id', programId);
        data.append('video', videoFile);
        await api.createVideo(data);
      } else {
        await api.createVideo({
          title: finalTitle,
          description: description.trim(),
          video_url: videoUrl.trim(),
          program_id: programId || null
        });
      }

      showToast(
        'success',
        'Video Uploaded',
        finalTitle ? `"${finalTitle}" saved to video archives.` : 'Video saved to archives.'
      );
      setIsAddOpen(false);
      setTitle('');
      setDescription('');
      setVideoUrl('');
      setVideoFile(null);
      fetchVideos();
    } catch (err) {
      showToast('error', 'Video Upload Failed', err.message || 'Could not upload video.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddSubmit = (e) => {
    e.preventDefault();
    submitVideoUpload({ skipTitle: false });
  };

  const handleDelete = async (vidId) => {
    if (!window.confirm('Are you sure you want to delete this video recording?')) return;
    try {
      await api.deleteVideo(vidId);
      if (playingVideo?.id === vidId) setPlayingVideo(null);
      showToast('success', 'Video Deleted', 'Video record removed.');
      fetchVideos();
    } catch (err) {
      showToast('error', 'Delete Failed', err.message);
    }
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
                background: 'rgba(56, 189, 248, 0.12)',
                border: '1px solid rgba(249, 115, 22, 0.4)',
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
              <p>Keynotes, hackathon pitches, prototype walkthroughs, and MP4 video archives</p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button className="btn btn-outline" onClick={() => setIsStudioModalOpen(true)}>
            <Sparkles size={16} /> Open Animation Studio
          </button>
          <button className="btn btn-primary" onClick={openUploadModal}>
            <Upload size={16} /> Upload Video
          </button>
        </div>
      </div>

      {/* FEATURED: OFFICIAL STIC CLUB BRAND ANIMATION */}
      <div style={{ marginBottom: '28px' }}>
        <div
          style={{
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(56, 189, 248, 0.05) 50%, rgba(249, 115, 22, 0.06) 100%)',
            border: '1.5px solid rgba(249, 115, 22, 0.48)',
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

      {/* MAIN SECTION: ARCHIVED VIDEOS GRID */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
            Archived Videos ({videos.length})
          </h2>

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
              onClick={openUploadModal}
            >
              <Plus size={14} />
              <span>Upload Video</span>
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
            onClick={openUploadModal}
          >
            <Video size={40} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
            <h3>No Video Recordings Linked</h3>
            <p style={{ marginTop: '4px', marginBottom: '16px', fontSize: '0.88rem' }}>
              Click here or click &ldquo;Upload Video&rdquo; to select a specific program, choose an MP4 video, and optionally add a title.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={(e) => {
                e.stopPropagation();
                openUploadModal();
              }}
            >
              <Upload size={14} /> Upload MP4 Video
            </button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '20px' }}>
            {videos.map((v) => {
              const directMp4 = isDirectVideoFile(v);
              const playableUrl = directMp4 ? toMp4PlaybackUrl(v.video_url) : v.video_url;
              const cleanTitle = (v.title || '').trim();

              return (
                <div key={v.id} className="stic-card" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', overflow: 'hidden' }}>
                  {/* Inline HTML5 MP4 Player for Uploaded Videos */}
                  {directMp4 && playableUrl && (
                    <div style={{ background: '#050811', borderBottom: '1px solid var(--border-subtle)' }}>
                      <video
                        controls
                        preload="metadata"
                        playsInline
                        src={playableUrl}
                        style={{
                          width: '100%',
                          maxHeight: '220px',
                          display: 'block',
                          background: '#000'
                        }}
                      />
                    </div>
                  )}

                  <div className="card-body">
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px', marginBottom: '8px' }}>
                      {cleanTitle ? (
                        <h3 style={{ fontSize: '1.05rem', lineHeight: 1.35, color: 'var(--text-main)', margin: 0 }}>{cleanTitle}</h3>
                      ) : (
                        <span style={{ fontSize: '0.86rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                          {v.program_name ? `${v.program_name} Recording` : 'Program Recording'}
                        </span>
                      )}
                      <span className="badge badge-info">{directMp4 ? 'MP4 Video' : 'Stream Link'}</span>
                    </div>

                    <div style={{ fontSize: '0.76rem', color: 'var(--primary-light)', fontWeight: 600, marginBottom: v.description ? '10px' : '0' }}>
                      {v.program_name ? `${v.program_name} (${v.program_code})` : 'STIC General Broadcast'}
                    </div>

                    {v.description && (
                      <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.5, margin: '8px 0 0 0' }}>
                        {v.description}
                      </p>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', padding: '12px 20px', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-surface-elevated)' }}>
                    {playableUrl && (
                      directMp4 ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setPlayingVideo({ ...v, playableUrl })}
                            className="btn btn-primary btn-sm"
                            style={{ flex: 1, justifyContent: 'center' }}
                          >
                            <Play size={13} fill="currentColor" />
                            <span>Play MP4</span>
                          </button>
                          <a
                            href={playableUrl}
                            download
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-outline btn-sm btn-icon"
                            title="Download MP4"
                          >
                            <Download size={14} />
                          </a>
                        </>
                      ) : (
                        <a
                          href={playableUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-primary btn-sm"
                          style={{ flex: 1, justifyContent: 'center', textDecoration: 'none' }}
                        >
                          <Play size={13} fill="currentColor" />
                          <span>Open Video Link</span>
                        </a>
                      )
                    )}
                    <button
                      type="button"
                      className="btn btn-outline btn-sm btn-icon"
                      onClick={() => handleDelete(v.id)}
                      style={{ color: 'var(--danger)' }}
                      title="Delete Video"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload / Add Video Modal */}
      {isAddOpen && (
        <div className="modal-backdrop no-print" onClick={() => !submitting && setIsAddOpen(false)}>
          <div className="modal-content" style={{ maxWidth: '540px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Upload MP4 Video</h2>
              <button type="button" className="btn-icon" disabled={submitting} onClick={() => setIsAddOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddSubmit}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="form-group">
                  <label className="form-label">Select Specific Program</label>
                  <select
                    className="form-control"
                    value={programId}
                    onChange={(e) => setProgramId(e.target.value)}
                    disabled={submitting}
                  >
                    <option value="">General STIC Archive (No Specific Program)</option>
                    {(allPrograms || []).map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.program_code})</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Choose MP4 Video File</label>
                  <input
                    type="file"
                    accept="video/mp4,video/quicktime,video/webm,video/x-matroska,video/*"
                    className="form-control"
                    disabled={submitting}
                    onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                  />
                  {videoFile && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--primary-light)', marginTop: '6px' }}>
                      Selected: {videoFile.name} ({(videoFile.size / (1024 * 1024)).toFixed(2)} MB) — delivered as MP4
                    </div>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">Video Title <span style={{ color: 'var(--text-subtle)', fontWeight: 400 }}>(Optional — you can skip)</span></label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Enter video title or leave blank to skip..."
                    value={title}
                    disabled={submitting}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Or Video Link (Direct MP4 / YouTube / Drive)</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="https://... (only if not choosing a file above)"
                    value={videoUrl}
                    disabled={submitting}
                    onChange={(e) => setVideoUrl(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Description (Optional)</label>
                  <textarea
                    className="form-control"
                    rows={2}
                    placeholder="Brief description of the video..."
                    value={description}
                    disabled={submitting}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer" style={{ flexWrap: 'wrap', gap: '8px' }}>
                <button type="button" className="btn btn-outline" disabled={submitting} onClick={() => setIsAddOpen(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={submitting}
                  onClick={() => submitVideoUpload({ skipTitle: true })}
                >
                  {submitting ? 'Uploading...' : 'Skip Title & Upload'}
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Uploading MP4...' : 'Upload Video'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Theater MP4 Video Player Modal */}
      {playingVideo && (
        <div className="modal-backdrop no-print" onClick={() => setPlayingVideo(null)} style={{ zIndex: 1150 }}>
          <div
            className="modal-content"
            style={{ maxWidth: '920px', width: '94vw', overflow: 'hidden', background: '#070b14' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2 style={{ margin: 0 }}>
                  {(playingVideo.title || '').trim() || (playingVideo.program_name ? `${playingVideo.program_name} Video` : 'Uploaded MP4 Video')}
                </h2>
                <div style={{ fontSize: '0.78rem', color: 'var(--primary-light)', marginTop: '2px' }}>
                  {playingVideo.program_name ? `${playingVideo.program_name} (${playingVideo.program_code})` : 'STIC Video Archive'}
                </div>
              </div>
              <button type="button" className="btn-icon" onClick={() => setPlayingVideo(null)}>
                <X size={18} />
              </button>
            </div>
            <div style={{ background: '#000', width: '100%' }}>
              <video
                key={playingVideo.playableUrl}
                controls
                autoPlay
                playsInline
                src={playingVideo.playableUrl}
                style={{ width: '100%', maxHeight: '72vh', display: 'block' }}
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL: FULL ANIMATION STUDIO */}
      {isStudioModalOpen && (
        <div className="modal-backdrop no-print" onClick={() => setIsStudioModalOpen(false)} style={{ zIndex: 1100 }}>
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '1120px', width: '95vw', padding: 0, overflow: 'hidden', background: '#090d16', border: '1.5px solid rgba(249, 115, 22, 0.5)' }}
          >
            <ClubAnimationStudio onClose={() => setIsStudioModalOpen(false)} autoPlay={true} />
          </div>
        </div>
      )}
    </div>
  );
}
