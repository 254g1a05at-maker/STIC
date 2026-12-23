import React, { useState, useEffect, useRef } from 'react';
import {
  Image,
  Trash2,
  X,
  Upload,
  Camera
} from 'lucide-react';
import { api } from '../api';

export default function PhotosView({ showToast, allPrograms, openAddTrigger, onCloseAddTrigger }) {
  const [photos, setPhotos] = useState([]);
  const [selectedProgram, setSelectedProgram] = useState('');
  const [loading, setLoading] = useState(true);

  // Cover Photo State (stored in gallery_dp_url setting)
  const [coverPhoto, setCoverPhoto] = useState('');
  const [coverUploading, setCoverUploading] = useState(false);
  const [photoShape, setPhotoShape] = useState('circle'); // 'circle' | 'rect'

  // Hidden file input for cover photo
  const coverInputRef = useRef(null);

  // Upload Photos Modal (asks specific program + files/URL + optional skippable title) & Lightbox
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [photoCaption, setPhotoCaption] = useState('');
  const [programId, setProgramId] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoFiles, setPhotoFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);

  useEffect(() => {
    fetchPhotos();
    fetchCoverPhoto();
  }, [selectedProgram]);

  useEffect(() => {
    if (openAddTrigger) {
      openUploadModal();
      if (onCloseAddTrigger) onCloseAddTrigger();
    }
  }, [openAddTrigger]);

  const fetchPhotos = async () => {
    try {
      setLoading(true);
      const params = {};
      if (selectedProgram) {
        params.program_id = selectedProgram;
        const pObj = allPrograms?.find(p => String(p.id) === String(selectedProgram));
        if (pObj?.program_code) params.program_code = pObj.program_code;
      }
      const res = await api.getPhotos(params);
      setPhotos(res.data || []);
    } catch (err) {
      showToast('error', 'Error fetching photos', err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchCoverPhoto = async () => {
    try {
      const res = await api.getSettings();
      const settings = res.data?.settings || {};
      setCoverPhoto(settings.gallery_dp_url || '');
    } catch (err) {
      // Background settings fetch
    }
  };

  const handleDirectCoverChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      setCoverUploading(true);
      const formData = new FormData();
      formData.append('dp', file);
      const res = await api.setGalleryDp(formData);
      setCoverPhoto(res.gallery_dp_url);
      showToast('success', 'Cover Photo Updated', 'Photo gallery cover photo saved.');
    } catch (err) {
      showToast('error', 'Cover Update Failed', err.message);
    } finally {
      setCoverUploading(false);
    }
  };

  const handleRemoveCoverPhoto = async () => {
    if (!window.confirm('Are you sure you want to remove the cover photo?')) return;
    try {
      await api.removeGalleryDp();
      setCoverPhoto('');
      showToast('success', 'Cover Photo Removed', 'The cover photo has been cleared.');
    } catch (err) {
      showToast('error', 'Remove Failed', err.message);
    }
  };

  const openUploadModal = () => {
    setProgramId(selectedProgram || '');
    setPhotoCaption('');
    setPhotoUrl('');
    setPhotoFiles([]);
    setIsAddOpen(true);
  };

  const submitPhotoUpload = async ({ skipTitle = false } = {}) => {
    if (submitting) return;
    if (!photoUrl.trim() && (!photoFiles || photoFiles.length === 0)) {
      showToast('error', 'Photo Required', 'Please select at least one image file to upload or enter an image URL.');
      return;
    }

    const finalCaption = skipTitle ? '' : photoCaption.trim();

    try {
      setSubmitting(true);
      const data = new FormData();
      if (programId) {
        data.append('program_id', programId);
        const pObj = allPrograms?.find(p => String(p.id) === String(programId));
        if (pObj?.program_code) data.append('program_code', pObj.program_code);
      }
      data.append('caption', finalCaption);
      if (photoUrl.trim()) data.append('photo_url', photoUrl.trim());
      if (photoFiles && photoFiles.length > 0) {
        for (let i = 0; i < photoFiles.length; i++) {
          data.append('photo', photoFiles[i]);
        }
      }

      await api.uploadPhotos(data);
      showToast('success', 'Photos Added', 'Photographs added to club gallery.');
      setIsAddOpen(false);
      setPhotoCaption('');
      setPhotoUrl('');
      setPhotoFiles([]);
      fetchPhotos();
    } catch (err) {
      showToast('error', 'Upload Failed', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadSubmit = (e) => {
    e.preventDefault();
    submitPhotoUpload({ skipTitle: false });
  };

  const handleDelete = async (photoId) => {
    if (!window.confirm('Are you sure you want to delete this photograph?')) return;
    try {
      await api.deletePhoto(photoId);
      if (lightboxPhoto?.id === photoId) setLightboxPhoto(null);
      showToast('success', 'Photo Deleted', 'Photograph removed from gallery.');
      fetchPhotos();
    } catch (err) {
      showToast('error', 'Delete Failed', err.message);
    }
  };

  return (
    <div className="page-container">
      {/* Hidden Direct File Input for Cover Photo */}
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleDirectCoverChange}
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
                background: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#34d399'
              }}
            >
              <Image size={24} />
            </div>
            <div>
              <h1>PHOTO GALLERY</h1>
              <p>Official visual photo archive of STIC workshops, hackathons, and campus initiatives</p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline"
            disabled={coverUploading}
            onClick={() => coverInputRef.current?.click()}
          >
            <Camera size={16} />
            <span>{coverUploading ? 'Updating Cover...' : (coverPhoto ? 'Change Cover Photo' : 'Set Cover Photo')}</span>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={openUploadModal}
          >
            <Upload size={16} /> Upload Photos
          </button>
        </div>
      </div>

      {/* Clean Cover Photo Banner */}
      {coverPhoto && (
        <div style={{ marginBottom: '26px' }}>
          <div
            style={{
              borderRadius: 'var(--radius-xl)',
              overflow: 'hidden',
              border: '1px solid var(--border-subtle)',
              background: '#090d16'
            }}
          >
            <img
              src={coverPhoto}
              alt="Gallery Cover"
              style={{
                width: '100%',
                minHeight: '300px',
                maxHeight: '520px',
                objectFit: 'cover',
                objectPosition: 'center',
                display: 'block'
              }}
            />
          </div>
          <div
            className="no-print"
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'center',
              gap: '8px',
              marginTop: '10px'
            }}
          >
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={coverUploading}
              onClick={() => coverInputRef.current?.click()}
            >
              <Camera size={14} />
              <span>{coverUploading ? 'Updating...' : 'Change Cover Photo'}</span>
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={handleRemoveCoverPhoto}
            >
              <Trash2 size={14} />
              <span>Remove</span>
            </button>
          </div>
        </div>
      )}

      {/* MAIN SECTION: PHOTOS GRID */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--text-main)', margin: 0 }}>
            Photos ({photos.length})
          </h2>

          {/* Filter Bar, Shape Switcher & Upload Photos */}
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

            <div style={{ display: 'flex', gap: '4px', background: 'var(--bg-surface-elevated)', padding: '3px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
              <button
                type="button"
                className={`btn btn-sm ${photoShape === 'circle' ? 'btn-primary' : 'btn-ghost'}`}
                style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                onClick={() => setPhotoShape('circle')}
              >
                ● Big Large Circle
              </button>
              <button
                type="button"
                className={`btn btn-sm ${photoShape === 'rect' ? 'btn-primary' : 'btn-ghost'}`}
                style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                onClick={() => setPhotoShape('rect')}
              >
                ■ Classic Card
              </button>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={openUploadModal}
            >
              <Upload size={14} />
              <span>Upload Photos</span>
            </button>
          </div>
        </div>

        {/* Gallery Grid */}
        {loading ? (
          <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <div style={{ display: 'inline-block', width: '32px', height: '32px', border: '3px solid var(--border-subtle)', borderTopColor: 'var(--primary-light)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
            <p style={{ marginTop: '12px' }}>Loading visual gallery...</p>
          </div>
        ) : photos.length === 0 ? (
          <div
            className="stic-card"
            style={{ padding: '50px', textAlign: 'center', color: 'var(--text-subtle)', cursor: 'pointer' }}
            onClick={openUploadModal}
          >
            <Image size={40} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
            <h3>No Photos Found</h3>
            <p style={{ marginTop: '4px', marginBottom: '16px', fontSize: '0.88rem' }}>
              Click here or click &ldquo;Upload Photos&rdquo; to select a specific program, choose photos, and optionally add a title.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={(e) => {
                e.stopPropagation();
                openUploadModal();
              }}
            >
              <Upload size={14} /> Upload Photos
            </button>
          </div>
        ) : (
          <div className="photo-gallery-grid">
            {photos.map((p) => {
              const cleanCaption = (p.caption || '').trim();
              return (
                <div
                  key={p.id}
                  className={`photo-gallery-item ${photoShape === 'rect' ? 'shape-rect' : ''}`}
                  style={photoShape === 'circle' ? {
                    width: '290px',
                    height: '290px',
                    minWidth: '290px',
                    minHeight: '290px',
                    aspectRatio: '1 / 1',
                    borderRadius: '50%'
                  } : {}}
                  onClick={() => setLightboxPhoto(p)}
                >
                  <img
                    src={p.photo_url}
                    alt={cleanCaption || 'STIC Photo'}
                    loading="lazy"
                    style={photoShape === 'circle' ? { borderRadius: '50%' } : {}}
                  />
                  <div className="photo-caption-bar">
                    {cleanCaption && (
                      <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>{cleanCaption}</div>
                    )}
                    <div style={{ fontSize: '0.72rem', color: '#cbd5e1' }}>
                      {p.program_name ? `${p.program_name} (${p.program_code})` : 'General Club Archive'}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                        onClick={(e) => { e.stopPropagation(); handleDelete(p.id); }}
                      >
                        <Trash2 size={11} /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload Photos Modal (asks specific program + optional skippable title) */}
      {isAddOpen && (
        <div className="modal-backdrop no-print" onClick={() => !submitting && setIsAddOpen(false)}>
          <div className="modal-content" style={{ maxWidth: '540px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Upload Photos to Gallery</h2>
              <button type="button" className="btn-icon" disabled={submitting} onClick={() => setIsAddOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleUploadSubmit}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="form-group">
                  <label className="form-label">Select Specific Program</label>
                  <select
                    className="form-control"
                    value={programId}
                    disabled={submitting}
                    onChange={(e) => setProgramId(e.target.value)}
                  >
                    <option value="">General STIC Club Archive (No Specific Program)</option>
                    {(allPrograms || []).map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.program_code})</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Select Photo Files</label>
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    className="form-control"
                    disabled={submitting}
                    onChange={(e) => setPhotoFiles(e.target.files)}
                  />
                  {photoFiles && photoFiles.length > 0 && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--primary-light)', marginTop: '6px' }}>
                      {photoFiles.length} photo(s) selected
                    </div>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">Photo Title <span style={{ color: 'var(--text-subtle)', fontWeight: 400 }}>(Optional — you can skip)</span></label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Enter photo title or leave blank to skip..."
                    value={photoCaption}
                    disabled={submitting}
                    onChange={(e) => setPhotoCaption(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Or Image URL (Optional)</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="https://images.unsplash.com/..."
                    value={photoUrl}
                    disabled={submitting}
                    onChange={(e) => setPhotoUrl(e.target.value)}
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
                  onClick={() => submitPhotoUpload({ skipTitle: true })}
                >
                  {submitting ? 'Uploading...' : 'Skip Title & Upload'}
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Uploading...' : 'Upload Photos'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox Modal */}
      {lightboxPhoto && (
        <div className="modal-backdrop no-print" onClick={() => setLightboxPhoto(null)}>
          <div style={{ maxWidth: '85vw', maxHeight: '85vh', position: 'relative' }} onClick={(e) => e.stopPropagation()}>
            <img src={lightboxPhoto.photo_url} alt="" style={{ maxWidth: '100%', maxHeight: '80vh', borderRadius: '12px', objectFit: 'contain' }} />
            <div style={{ color: '#fff', textAlign: 'center', marginTop: '10px', fontSize: '0.9rem' }}>
              {lightboxPhoto.caption?.trim() && (
                <div style={{ fontWeight: 600 }}>{lightboxPhoto.caption}</div>
              )}
              <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '2px' }}>
                {lightboxPhoto.program_name || 'STIC Visual Archive'} · Uploaded by @{lightboxPhoto.uploaded_by || 'admin'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
