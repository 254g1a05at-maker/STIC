import React, { useState, useEffect } from 'react';
import {
  CalendarDays,
  MapPin,
  Users,
  Clock,
  ArrowLeft,
  Image,
  Video,
  FileText,
  IndianRupee,
  UserCheck,
  Plus,
  Trash2,
  Download,
  Printer,
  Edit2,
  ExternalLink,
  Play,
  X,
  Share2,
  Sparkles,
  CheckCircle,
  FileCheck,
  Bell,
  HandCoins
} from 'lucide-react';
import { api } from '../api';

export default function ProgramDetailView({ programId, onBack, showToast, allMembers, onFinanceChange, onRefreshPrograms }) {
  const [program, setProgram] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'photos' | 'videos' | 'documents' | 'updates' | 'finance' | 'team'

  // Modals inside Program
  const [isEditDetailsOpen, setIsEditDetailsOpen] = useState(false);
  const [isAddPhotoOpen, setIsAddPhotoOpen] = useState(false);
  const [isAddVideoOpen, setIsAddVideoOpen] = useState(false);
  const [isAddDocOpen, setIsAddDocOpen] = useState(false);
  const [isAddUpdateOpen, setIsAddUpdateOpen] = useState(false);
  const [isAddSocialOpen, setIsAddSocialOpen] = useState(false);
  const [isAddTxnOpen, setIsAddTxnOpen] = useState(false);
  const [isAddSponsorOpen, setIsAddSponsorOpen] = useState(false);
  const [isAddCoordOpen, setIsAddCoordOpen] = useState(false);

  // Edit Details Form
  const [editForm, setEditForm] = useState({
    name: '', program_code: '', program_date: '', start_time: '', end_time: '',
    venue: '', program_type: 'Workshop', status: 'Planned', participants_count: 0, description: '', poster_url: ''
  });
  const [editPosterFile, setEditPosterFile] = useState(null);

  // Update / Announcement Form
  const [updateForm, setUpdateForm] = useState({ title: '', content: '', category: 'Program Update', priority: 'normal', link_url: '', link_label: '' });
  // Social Post Form
  const [socialForm, setSocialForm] = useState({ platform: 'Instagram', post_type: 'Post', post_url: '', caption: '', publication_date: new Date().toISOString().split('T')[0] });
  // Sponsor Form
  const [sponsorForm, setSponsorForm] = useState({
    sponsor_name: '', contact_person: '', phone: '', email: '', amount: '',
    sponsorship_date: new Date().toISOString().split('T')[0], sponsorship_type: 'Gold Sponsor', notes: ''
  });
  const [sponsorAgreementFile, setSponsorAgreementFile] = useState(null);

  // Form states
  const [photoCaption, setPhotoCaption] = useState('');
  const [photoFiles, setPhotoFiles] = useState([]);
  const [photoUrl, setPhotoUrl] = useState('');

  const [videoTitle, setVideoTitle] = useState('');
  const [videoDesc, setVideoDesc] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoFile, setVideoFile] = useState(null);
  const [mediaSubmitting, setMediaSubmitting] = useState(false);

  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('Report');
  const [docDesc, setDocDesc] = useState('');
  const [docFile, setDocFile] = useState(null);

  const [txnType, setTxnType] = useState('Income');
  const [txnAmount, setTxnAmount] = useState('');
  const [txnCategory, setTxnCategory] = useState('Registration');
  const [txnDesc, setTxnDesc] = useState('');
  const [txnVendor, setTxnVendor] = useState('');
  const [txnDate, setTxnDate] = useState(new Date().toISOString().split('T')[0]);
  const [txnMethod, setTxnMethod] = useState('UPI');
  const [txnReceiptFile, setTxnReceiptFile] = useState(null);

  const [coordMemberId, setCoordMemberId] = useState('');
  const [coordRole, setCoordRole] = useState('Event Coordinator');

  // Preview Lightbox
  const [previewPhoto, setPreviewPhoto] = useState(null);
  const [activeVideoModal, setActiveVideoModal] = useState(null);

  useEffect(() => {
    if (programId) {
      loadProgram();
    }
  }, [programId]);

  const loadProgram = async () => {
    try {
      setLoading(true);
      const res = await api.getProgram(programId);
      setProgram(res.data);
    } catch (err) {
      showToast('error', 'Error loading program details', err.message);
    } finally {
      setLoading(false);
    }
  };

  const formatINR = (val) => '₹' + Number(val || 0).toLocaleString('en-IN');

  // Upload Photos (title optional / skippable)
  const submitProgramPhotos = async ({ skipTitle = false } = {}) => {
    if (mediaSubmitting) return;
    if (!photoUrl.trim() && (!photoFiles || photoFiles.length === 0)) {
      showToast('error', 'Photo Required', 'Please select at least one photo file or enter a photo URL.');
      return;
    }
    try {
      setMediaSubmitting(true);
      const data = new FormData();
      data.append('program_id', programId);
      if (program?.program_code) data.append('program_code', program.program_code);
      data.append('caption', skipTitle ? '' : photoCaption.trim());
      if (photoUrl.trim()) data.append('photo_url', photoUrl.trim());
      if (photoFiles && photoFiles.length > 0) {
        for (let i = 0; i < photoFiles.length; i++) {
          data.append('photo', photoFiles[i]);
        }
      }

      await api.uploadPhotos(data);
      showToast('success', 'Photos Added', 'Photographs uploaded to program gallery.');
      setIsAddPhotoOpen(false);
      setPhotoCaption('');
      setPhotoFiles([]);
      setPhotoUrl('');
      loadProgram();
    } catch (err) {
      showToast('error', 'Photo Upload Failed', err.message);
    } finally {
      setMediaSubmitting(false);
    }
  };

  const handleUploadPhotos = (e) => {
    e.preventDefault();
    submitProgramPhotos({ skipTitle: false });
  };

  // Delete Photo
  const handleDeletePhoto = async (photoId) => {
    if (!window.confirm('Delete this photo from the program?')) return;
    try {
      await api.deletePhoto(photoId);
      showToast('success', 'Photo Deleted', 'Photograph removed.');
      loadProgram();
    } catch (err) {
      showToast('error', 'Delete Failed', err.message);
    }
  };

  // Add Video (MP4 file or URL; title optional / skippable)
  const submitProgramVideo = async ({ skipTitle = false } = {}) => {
    if (mediaSubmitting) return;
    if (!videoFile && !videoUrl.trim()) {
      showToast('error', 'Video Required', 'Please choose an MP4 video file or enter a video URL.');
      return;
    }
    const cleanTitle = skipTitle ? '' : videoTitle.trim();
    try {
      setMediaSubmitting(true);
      if (videoFile) {
        const data = new FormData();
        data.append('program_id', programId);
        data.append('title', cleanTitle);
        if (videoDesc.trim()) data.append('description', videoDesc.trim());
        data.append('video', videoFile);
        await api.createVideo(data);
      } else {
        await api.createVideo({
          program_id: programId,
          title: cleanTitle,
          description: videoDesc.trim(),
          video_url: videoUrl.trim()
        });
      }
      showToast('success', 'Video Added', 'Video linked to program.');
      setIsAddVideoOpen(false);
      setVideoTitle('');
      setVideoDesc('');
      setVideoUrl('');
      setVideoFile(null);
      loadProgram();
    } catch (err) {
      showToast('error', 'Failed to add video', err.message);
    } finally {
      setMediaSubmitting(false);
    }
  };

  const handleAddVideo = (e) => {
    e.preventDefault();
    submitProgramVideo({ skipTitle: false });
  };

  // Delete Video
  const handleDeleteVideo = async (vidId) => {
    if (!window.confirm('Delete this video?')) return;
    try {
      await api.deleteVideo(vidId);
      showToast('success', 'Video Deleted', 'Video removed.');
      loadProgram();
    } catch (err) {
      showToast('error', 'Delete Failed', err.message);
    }
  };

  // Upload Document (title optional -> defaults to filename if blank)
  const handleUploadDoc = async (e) => {
    e.preventDefault();
    if (!docFile) {
      showToast('error', 'Validation Error', 'Please select a document file to upload.');
      return;
    }
    try {
      const data = new FormData();
      data.append('program_id', programId);
      if (docTitle.trim()) data.append('title', docTitle.trim());
      data.append('category', docCategory);
      data.append('description', docDesc);
      data.append('file', docFile);

      await api.uploadDocument(data);
      showToast('success', 'Document Uploaded', 'Document added to program archives.');
      setIsAddDocOpen(false);
      setDocTitle('');
      setDocDesc('');
      setDocFile(null);
      loadProgram();
    } catch (err) {
      showToast('error', 'Upload Failed', err.message);
    }
  };

  // Edit Program Details
  const openEditProgramModal = () => {
    setEditForm({
      name: program.name || '',
      program_code: program.program_code || '',
      program_date: program.program_date || '',
      start_time: program.start_time || '',
      end_time: program.end_time || '',
      venue: program.venue || '',
      program_type: program.program_type || 'Workshop',
      status: program.status || 'Planned',
      participants_count: program.participants_count || 0,
      description: program.description || '',
      poster_url: program.poster_url || ''
    });
    setEditPosterFile(null);
    setIsEditDetailsOpen(true);
  };

  const handleSaveProgramDetails = async (e) => {
    e.preventDefault();
    if (!editForm.name.trim() || !editForm.program_date) {
      showToast('error', 'Validation Error', 'Program name and date are required.');
      return;
    }
    try {
      setMediaSubmitting(true);
      const fd = new FormData();
      Object.entries(editForm).forEach(([k, v]) => fd.append(k, v !== null && v !== undefined ? v : ''));
      if (editPosterFile) fd.append('poster', editPosterFile);
      await api.updateProgram(programId, fd);
      showToast('success', 'Program Updated', 'All program details updated and synced across sections.');
      setIsEditDetailsOpen(false);
      await loadProgram();
      if (onRefreshPrograms) onRefreshPrograms();
    } catch (err) {
      showToast('error', 'Update Failed', err.message);
    } finally {
      setMediaSubmitting(false);
    }
  };

  // Program Updates / Announcements
  const handleAddUpdate = async (e) => {
    e.preventDefault();
    if (!updateForm.title.trim() || !updateForm.content.trim()) {
      showToast('error', 'Validation Error', 'Update title and details are required.');
      return;
    }
    try {
      setMediaSubmitting(true);
      await api.createAnnouncement({
        program_id: Number(programId),
        ...updateForm
      });
      showToast('success', 'Update Published', 'Program update added and synced.');
      setIsAddUpdateOpen(false);
      setUpdateForm({ title: '', content: '', category: 'Program Update', priority: 'normal', link_url: '', link_label: '' });
      loadProgram();
    } catch (err) {
      showToast('error', 'Failed to post update', err.message);
    } finally {
      setMediaSubmitting(false);
    }
  };

  const handleToggleUpdate = async (updateId) => {
    try {
      await api.toggleAnnouncement(updateId);
      loadProgram();
    } catch (err) {
      showToast('error', 'Toggle Failed', err.message);
    }
  };

  const handleDeleteUpdate = async (updateId) => {
    if (!window.confirm('Delete this program update?')) return;
    try {
      await api.deleteAnnouncement(updateId);
      showToast('success', 'Update Deleted', 'Program update removed.');
      loadProgram();
    } catch (err) {
      showToast('error', 'Delete Failed', err.message);
    }
  };

  // Program Social Media Posts
  const handleAddSocialPost = async (e) => {
    e.preventDefault();
    if (!socialForm.post_url.trim()) {
      showToast('error', 'Validation Error', 'Post URL is required.');
      return;
    }
    try {
      setMediaSubmitting(true);
      await api.createSocial({
        program_id: Number(programId),
        ...socialForm
      });
      showToast('success', 'Post Linked', 'Social post linked to this program.');
      setIsAddSocialOpen(false);
      setSocialForm({ platform: 'Instagram', post_type: 'Post', post_url: '', caption: '', publication_date: new Date().toISOString().split('T')[0] });
      loadProgram();
    } catch (err) {
      showToast('error', 'Failed to link post', err.message);
    } finally {
      setMediaSubmitting(false);
    }
  };

  const handleDeleteSocialPost = async (socialId) => {
    if (!window.confirm('Remove this social media post?')) return;
    try {
      await api.deleteSocial(socialId);
      showToast('success', 'Post Removed', 'Social post removed.');
      loadProgram();
    } catch (err) {
      showToast('error', 'Delete Failed', err.message);
    }
  };

  // Program Sponsors
  const handleAddSponsor = async (e) => {
    e.preventDefault();
    if (!sponsorForm.sponsor_name.trim() || !sponsorForm.sponsorship_date) {
      showToast('error', 'Validation Error', 'Sponsor name and date are required.');
      return;
    }
    try {
      setMediaSubmitting(true);
      const fd = new FormData();
      fd.append('program_id', programId);
      Object.entries(sponsorForm).forEach(([k, v]) => fd.append(k, v !== null && v !== undefined ? v : ''));
      if (sponsorAgreementFile) fd.append('agreement', sponsorAgreementFile);
      await api.createSponsor(fd);
      showToast('success', 'Sponsor Added', 'Sponsor linked to this program and Sponsorships section.');
      setIsAddSponsorOpen(false);
      setSponsorForm({
        sponsor_name: '', contact_person: '', phone: '', email: '', amount: '',
        sponsorship_date: new Date().toISOString().split('T')[0], sponsorship_type: 'Gold Sponsor', notes: ''
      });
      setSponsorAgreementFile(null);
      await loadProgram();
      if (onFinanceChange) onFinanceChange();
    } catch (err) {
      showToast('error', 'Failed to add sponsor', err.message);
    } finally {
      setMediaSubmitting(false);
    }
  };

  const handleDeleteSponsor = async (sponsorId) => {
    if (!window.confirm('Remove this sponsor from this program?')) return;
    try {
      await api.deleteSponsor(sponsorId);
      showToast('success', 'Sponsor Removed', 'Sponsor deleted.');
      await loadProgram();
      if (onFinanceChange) onFinanceChange();
    } catch (err) {
      showToast('error', 'Delete Failed', err.message);
    }
  };

  // Delete Document
  const handleDeleteDoc = async (docId) => {
    if (!window.confirm('Delete this document?')) return;
    try {
      await api.deleteDocument(docId);
      showToast('success', 'Document Deleted', 'Document removed.');
      loadProgram();
    } catch (err) {
      showToast('error', 'Delete Failed', err.message);
    }
  };

  // Add Transaction
  const handleAddTxn = async (e) => {
    e.preventDefault();
    if (!txnAmount || !txnCategory || !txnDate) {
      showToast('error', 'Validation Error', 'Amount, category, and date are required.');
      return;
    }
    try {
      const data = new FormData();
      data.append('program_id', programId);
      data.append('type', txnType);
      data.append('amount', txnAmount);
      data.append('category', txnCategory);
      data.append('description', txnDesc);
      data.append('source_vendor', txnVendor);
      data.append('date', txnDate);
      data.append('payment_method', txnMethod);
      if (txnReceiptFile) {
        data.append('receipt', txnReceiptFile);
      }

      await api.createTransaction(data);
      showToast('success', 'Transaction Recorded', `${txnType} of ${formatINR(txnAmount)} added to program balance.`);
      setIsAddTxnOpen(false);
      setTxnAmount('');
      setTxnDesc('');
      setTxnVendor('');
      setTxnReceiptFile(null);
      await loadProgram();
      if (onFinanceChange) onFinanceChange();
    } catch (err) {
      showToast('error', 'Failed to add transaction', err.message);
    }
  };

  // Delete Transaction
  const handleDeleteTxn = async (txnId) => {
    if (!window.confirm('Delete this transaction from this program?')) return;
    try {
      await api.deleteTransaction(txnId);
      showToast('success', 'Transaction Deleted', 'Transaction removed and program balance updated.');
      await loadProgram();
      if (onFinanceChange) onFinanceChange();
    } catch (err) {
      showToast('error', 'Failed to delete transaction', err.message);
    }
  };

  // Add Coordinator
  const handleAddCoordinator = async (e) => {
    e.preventDefault();
    if (!coordMemberId) {
      showToast('error', 'Select Member', 'Please select a club member.');
      return;
    }
    if ((program.coordinators || []).length >= 10) {
      showToast('error', 'Limit Reached', 'Maximum 10 coordinators allowed for this event.');
      setIsAddCoordOpen(false);
      return;
    }
    try {
      await api.addCoordinator(programId, {
        member_id: coordMemberId,
        role_title: coordRole
      });
      showToast('success', 'Coordinator Assigned', 'Member appointed as program coordinator.');
      setIsAddCoordOpen(false);
      setCoordMemberId('');
      loadProgram();
    } catch (err) {
      showToast('error', 'Assignment Failed', err.message);
    }
  };

  // Remove Coordinator
  const handleRemoveCoordinator = async (memberId) => {
    if (!window.confirm('Remove this coordinator from the program?')) return;
    try {
      await api.removeCoordinator(programId, memberId);
      showToast('success', 'Coordinator Removed', 'Member unassigned as coordinator.');
      loadProgram();
    } catch (err) {
      showToast('error', 'Removal Failed', err.message);
    }
  };

  if (loading || !program) {
    return (
      <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
        <div style={{ display: 'inline-block', width: '32px', height: '32px', border: '3px solid var(--border-subtle)', borderTopColor: 'var(--primary-light)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
        <p style={{ marginTop: '12px' }}>Loading program record...</p>
      </div>
    );
  }

  return (
    <div className="page-container">
      {/* Back button & Program Header */}
      <div style={{ marginBottom: '18px' }} className="no-print">
        <button className="btn btn-secondary btn-sm" onClick={onBack}>
          <ArrowLeft size={15} /> Back to Programs List
        </button>
      </div>

      {/* Program Hero Card */}
      <div className="stic-card" style={{ marginBottom: '22px' }}>
        <div className="card-body">
          <div style={{ display: 'flex', gap: '24px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
            {program.poster_url && (
              <div style={{ width: '160px', height: '160px', borderRadius: 'var(--radius-lg)', overflow: 'hidden', flexShrink: 0, border: '1px solid var(--border-subtle)', background: '#0a0f18' }}>
                <img src={program.poster_url} alt={program.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
            )}

            <div style={{ flex: 1, minWidth: '260px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--primary-light)', fontFamily: 'monospace' }}>
                  {program.program_code}
                </span>
                <span className="badge badge-info">{program.program_type}</span>
                <span className="badge badge-success">{program.status}</span>
              </div>

              <h1 style={{ fontSize: '1.75rem', marginBottom: '8px', lineHeight: 1.3 }}>
                {program.name}
              </h1>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', color: 'var(--text-muted)', fontSize: '0.86rem', marginTop: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CalendarDays size={16} color="var(--primary-light)" />
                  <span>{program.program_date} {program.start_time ? `(${program.start_time} - ${program.end_time || ''})` : ''}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <MapPin size={16} color="var(--accent-cyan)" />
                  <span>{program.venue}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Users size={16} color="#fbbf24" />
                  <span>{program.participants_count} Registered Participants</span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-end', marginLeft: 'auto' }} className="no-print">
              <button className="btn btn-primary btn-sm" onClick={openEditProgramModal}>
                <Edit2 size={14} /> Edit Program Details
              </button>
              <button className="btn btn-outline btn-sm" onClick={() => window.print()}>
                <Printer size={15} /> Print Financial Report
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Row */}
      <div className="tab-container no-print">
        <button
          className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <CalendarDays size={16} /> 1. Overview
        </button>
        <button
          className={`tab-btn ${activeTab === 'photos' ? 'active' : ''}`}
          onClick={() => setActiveTab('photos')}
        >
          <Image size={16} /> 2. Photos ({program.photos?.length || 0})
        </button>
        <button
          className={`tab-btn ${activeTab === 'videos' ? 'active' : ''}`}
          onClick={() => setActiveTab('videos')}
        >
          <Video size={16} /> 3. Videos ({program.videos?.length || 0})
        </button>
        <button
          className={`tab-btn ${activeTab === 'documents' ? 'active' : ''}`}
          onClick={() => setActiveTab('documents')}
        >
          <FileText size={16} /> 4. Content &amp; Docs ({program.documents?.length || 0})
        </button>
        <button
          className={`tab-btn ${activeTab === 'updates' ? 'active' : ''}`}
          onClick={() => setActiveTab('updates')}
        >
          <Bell size={16} /> 5. Updates &amp; Posts ({(program.updates?.length || 0) + (program.social_media?.length || 0)})
        </button>
        <button
          className={`tab-btn ${activeTab === 'finance' ? 'active' : ''}`}
          onClick={() => setActiveTab('finance')}
        >
          <IndianRupee size={16} /> 6. Finance &amp; Sponsors ({formatINR(program.finance?.balance)})
        </button>
        <button
          className={`tab-btn ${activeTab === 'team' ? 'active' : ''}`}
          onClick={() => setActiveTab('team')}
        >
          <UserCheck size={16} /> 7. Team / Coordinators ({program.coordinators?.length || 0})
        </button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: '22px' }}>
          <div className="stic-card" style={{ marginBottom: 0 }}>
            <div className="card-header-bar">
              <h3>Program Objectives & Details</h3>
            </div>
            <div className="card-body">
              <p style={{ lineHeight: 1.7, color: 'var(--text-main)', fontSize: '0.92rem' }}>
                {program.description || 'No detailed description specified for this event.'}
              </p>
              <div style={{ marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.86rem' }}>
                <div><strong style={{ color: 'var(--text-subtle)' }}>Code:</strong> {program.program_code}</div>
                <div><strong style={{ color: 'var(--text-subtle)' }}>Schedule:</strong> {program.program_date} from {program.start_time || 'N/A'} to {program.end_time || 'N/A'}</div>
                <div><strong style={{ color: 'var(--text-subtle)' }}>Location:</strong> {program.venue}</div>
                <div><strong style={{ color: 'var(--text-subtle)' }}>Status:</strong> {program.status}</div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '18px' }} className="no-print">
                <button className="btn btn-outline btn-sm" onClick={openEditProgramModal}><Edit2 size={13} /> Edit Details</button>
                <button className="btn btn-outline btn-sm" onClick={() => setIsAddPhotoOpen(true)}><Image size={13} /> + Photos</button>
                <button className="btn btn-outline btn-sm" onClick={() => setIsAddVideoOpen(true)}><Video size={13} /> + MP4 Video</button>
                <button className="btn btn-outline btn-sm" onClick={() => setIsAddDocOpen(true)}><FileText size={13} /> + Document</button>
                <button className="btn btn-outline btn-sm" onClick={() => setIsAddUpdateOpen(true)}><Bell size={13} /> + Update</button>
              </div>
            </div>
          </div>

          <div className="stic-card" style={{ marginBottom: 0 }}>
            <div className="card-header-bar">
              <h3>Financial Balance Snapshot</h3>
              <span className="badge badge-success">Automated Ledger</span>
            </div>
            <div className="card-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Total Money Collected:</span>
                  <strong style={{ color: '#34d399', fontSize: '1.05rem' }}>{formatINR(program.finance?.total_income)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Total Money Spent:</span>
                  <strong style={{ color: '#fb7185', fontSize: '1.05rem' }}>{formatINR(program.finance?.total_expense)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px', background: 'var(--bg-surface-elevated)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-highlight)' }}>
                  <span style={{ fontWeight: 700 }}>Program Remaining Balance:</span>
                  <strong style={{ fontSize: '1.25rem', color: program.finance?.balance >= 0 ? '#34d399' : '#fb7185' }}>
                    {formatINR(program.finance?.balance)}
                  </strong>
                </div>
                <button className="btn btn-outline btn-sm" onClick={() => setActiveTab('finance')} style={{ marginTop: '6px' }}>
                  Open Detailed Financial Statement →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PHOTOS */}
      {activeTab === 'photos' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }} className="no-print">
            <h3 style={{ fontSize: '1.15rem' }}>Photos for {program.name}</h3>
            <button className="btn btn-primary btn-sm" onClick={() => setIsAddPhotoOpen(true)}>
              <Plus size={15} /> Upload Photos
            </button>
          </div>

          {program.photos && program.photos.length > 0 ? (
            <div className="photo-gallery-grid">
              {program.photos.map((photo) => (
                <div
                  key={photo.id}
                  className="photo-gallery-item"
                  style={{
                    width: '280px',
                    height: '280px',
                    minWidth: '280px',
                    minHeight: '280px',
                    aspectRatio: '1 / 1',
                    borderRadius: '50%'
                  }}
                  onClick={() => setPreviewPhoto(photo)}
                >
                  <img src={photo.photo_url} alt={photo.caption || 'Program Photo'} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                  <div className="photo-caption-bar">
                    <div>{photo.caption || 'STIC Program Photograph'}</div>
                    <button
                      className="btn btn-danger btn-sm"
                      style={{ padding: '2px 6px', marginTop: '6px', fontSize: '0.7rem' }}
                      onClick={(e) => { e.stopPropagation(); handleDeletePhoto(photo.id); }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="stic-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-subtle)' }}>
              No photos added to this program yet. Click "+ Upload Photos" to add event pictures.
            </div>
          )}
        </div>
      )}

      {/* TAB 3: VIDEOS */}
      {activeTab === 'videos' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }} className="no-print">
            <h3 style={{ fontSize: '1.15rem' }}>Videos for {program.name}</h3>
            <button className="btn btn-primary btn-sm" onClick={() => setIsAddVideoOpen(true)}>
              <Plus size={15} /> + Add Video
            </button>
          </div>

          {program.videos && program.videos.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: '18px' }}>
              {program.videos.map((vid) => {
                const rawUrl = vid.video_url || '';
                const isDirectMp4 = vid.video_type === 'file' || rawUrl.startsWith('/uploads/') || rawUrl.includes('res.cloudinary.com/') || /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(rawUrl);
                const mp4Url = (rawUrl.includes('res.cloudinary.com') && rawUrl.includes('/video/upload/') && !rawUrl.includes('/f_mp4'))
                  ? rawUrl.replace('/video/upload/', '/video/upload/f_mp4,vc_auto/').replace(/\.(mov|mkv|avi|webm|3gp)(\?.*)?$/i, '.mp4$2')
                  : rawUrl;
                return (
                  <div key={vid.id} className="stic-card" style={{ marginBottom: 0, overflow: 'hidden' }}>
                    {isDirectMp4 && mp4Url && (
                      <video
                        controls
                        preload="metadata"
                        playsInline
                        src={mp4Url}
                        style={{ width: '100%', maxHeight: '200px', display: 'block', background: '#000' }}
                      />
                    )}
                    <div className="card-body">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                        <Video size={20} color="var(--primary-light)" />
                        <h4 style={{ fontSize: '1rem', color: 'var(--text-main)' }}>
                          {(vid.title || '').trim() || 'Program Video Recording'}
                        </h4>
                      </div>
                      {vid.description && (
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                          {vid.description}
                        </p>
                      )}
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <a
                          href={mp4Url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-outline btn-sm"
                          style={{ flex: 1 }}
                        >
                          <Play size={13} /> {isDirectMp4 ? 'Open MP4' : 'Play / Open Video'} <ExternalLink size={12} />
                        </a>
                        <button className="btn btn-danger btn-sm" onClick={() => handleDeleteVideo(vid.id)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="stic-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-subtle)' }}>
              No videos linked to this event. Click "+ Add Video" to link YouTube/Drive recordings.
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CONTENT & DOCUMENTATION */}
      {activeTab === 'documents' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }} className="no-print">
            <h3 style={{ fontSize: '1.15rem' }}>Content & Documentation for {program.name}</h3>
            <button className="btn btn-primary btn-sm" onClick={() => setIsAddDocOpen(true)}>
              <Plus size={15} /> Upload Document
            </button>
          </div>

          {program.documents && program.documents.length > 0 ? (
            <div className="table-responsive stic-card" style={{ padding: 0 }}>
              <table className="stic-table">
                <thead>
                  <tr>
                    <th>Document Name</th>
                    <th>Category</th>
                    <th>File</th>
                    <th>Uploaded By</th>
                    <th>Date</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {program.documents.map((doc) => (
                    <tr key={doc.id}>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{doc.title}</div>
                        {doc.description && (
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-subtle)' }}>{doc.description}</div>
                        )}
                      </td>
                      <td><span className="badge badge-info">{doc.category}</span></td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        {doc.file_name} ({Math.round((doc.file_size || 0) / 1024)} KB)
                      </td>
                      <td>{doc.uploaded_by || 'Admin'}</td>
                      <td style={{ fontSize: '0.8rem' }}>{doc.created_at ? doc.created_at.split(' ')[0] : 'N/A'}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={async () => {
                              try {
                                await api.downloadDocumentById(doc);
                              } catch (err) {
                                if (showToast) showToast('error', 'Download Failed', err.message || 'Could not download report.');
                              }
                            }}
                          >
                            <Download size={13} /> Download
                          </button>
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDeleteDoc(doc.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="stic-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-subtle)' }}>
              No documents or reports uploaded for this program yet.
            </div>
          )}
        </div>
      )}

      {/* TAB 5: UPDATES & SOCIAL MEDIA POSTS */}
      {activeTab === 'updates' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Program Updates / Announcements */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }} className="no-print">
              <h3 style={{ fontSize: '1.15rem' }}>Program Updates &amp; Notices ({program.updates?.length || 0})</h3>
              <button className="btn btn-primary btn-sm" onClick={() => setIsAddUpdateOpen(true)}>
                <Plus size={15} /> Post Program Update
              </button>
            </div>

            {program.updates && program.updates.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {program.updates.map((upd) => (
                  <div key={upd.id} className="stic-card" style={{ marginBottom: 0 }}>
                    <div className="card-body" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: '240px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                          <span className="badge badge-info">{upd.category || 'Program Update'}</span>
                          <span className={`badge ${upd.is_active ? 'badge-success' : 'badge-neutral'}`}>
                            {upd.is_active ? 'Active' : 'Hidden'}
                          </span>
                          {upd.priority && upd.priority !== 'normal' && (
                            <span className="badge badge-warning" style={{ textTransform: 'uppercase' }}>{upd.priority}</span>
                          )}
                        </div>
                        <h4 style={{ fontSize: '1.02rem', color: 'var(--text-main)', margin: '0 0 6px 0' }}>{upd.title}</h4>
                        <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', lineHeight: 1.55, margin: 0 }}>{upd.content}</p>
                        {upd.link_url && (
                          <a href={upd.link_url} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '8px', fontSize: '0.82rem', fontWeight: 600 }}>
                            {upd.link_label || upd.link_url} <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }} className="no-print">
                        <button className="btn btn-outline btn-sm" onClick={() => handleToggleUpdate(upd.id)}>
                          {upd.is_active ? 'Hide' : 'Publish'}
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={() => handleDeleteUpdate(upd.id)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="stic-card" style={{ padding: '32px', textAlign: 'center', color: 'var(--text-subtle)' }}>
                No updates posted for this program yet. Click &ldquo;Post Program Update&rdquo; to publish notices or schedule changes.
              </div>
            )}
          </div>

          {/* Linked Social Media Posts */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }} className="no-print">
              <h3 style={{ fontSize: '1.15rem' }}>Social Media &amp; Publicity Posts ({program.social_media?.length || 0})</h3>
              <button className="btn btn-outline btn-sm" onClick={() => setIsAddSocialOpen(true)}>
                <Share2 size={14} /> + Link Social Post
              </button>
            </div>

            {program.social_media && program.social_media.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', gap: '16px' }}>
                {program.social_media.map((post) => (
                  <div key={post.id} className="stic-card" style={{ marginBottom: 0 }}>
                    <div className="card-body">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span className="badge badge-info">{post.platform} · {post.post_type || 'Post'}</span>
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-subtle)' }}>{post.publication_date || ''}</span>
                      </div>
                      {post.caption && (
                        <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.5, marginBottom: '12px' }}>
                          {post.caption}
                        </p>
                      )}
                      <div style={{ display: 'flex', gap: '8px' }} className="no-print">
                        <a href={post.post_url} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm" style={{ flex: 1 }}>
                          Open Post <ExternalLink size={12} />
                        </a>
                        <button className="btn btn-danger btn-sm" onClick={() => handleDeleteSocialPost(post.id)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="stic-card" style={{ padding: '28px', textAlign: 'center', color: 'var(--text-subtle)' }}>
                No social media posts linked to this program yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: FINANCE & SPONSORS */}
      {activeTab === 'finance' && (
        <div>
          {/* Printable Statement Header */}
          <div style={{ display: 'none' }} className="print-only">
            <h2 style={{ textAlign: 'center', marginBottom: '4px' }}>STIC – Sustainable Technology and Innovation Club</h2>
            <h3 style={{ textAlign: 'center', color: '#059669', marginBottom: '20px' }}>
              OFFICIAL FINANCIAL AUDIT REPORT: {program.name} ({program.program_code})
            </h3>
            <p style={{ textAlign: 'center', marginBottom: '24px' }}>
              Date: {program.program_date} | Venue: {program.venue} | Generated on {new Date().toLocaleDateString()}
            </p>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }} className="no-print">
            <h3 style={{ fontSize: '1.15rem' }}>Financial Accounts: {program.name}</h3>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button className="btn btn-outline btn-sm" onClick={() => window.print()}>
                <Printer size={15} /> Print Invoice / Report
              </button>
              <button className="btn btn-primary btn-sm" onClick={() => setIsAddTxnOpen(true)}>
                <Plus size={15} /> + Add Income / Expense
              </button>
            </div>
          </div>

          {/* 3 Summary Badges */}
          <div className="kpi-grid" style={{ marginBottom: '22px' }}>
            <div className="kpi-card">
              <div className="kpi-icon-wrap kpi-icon-emerald"><IndianRupee size={22} /></div>
              <div className="kpi-info">
                <div className="kpi-label">Money Collected</div>
                <div className="kpi-value" style={{ color: '#34d399' }}>{formatINR(program.finance?.total_income)}</div>
                <div className="kpi-subtext">Registration + Sponsorship + Other</div>
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-icon-wrap kpi-icon-rose"><IndianRupee size={22} /></div>
              <div className="kpi-info">
                <div className="kpi-label">Money Spent</div>
                <div className="kpi-value" style={{ color: '#fb7185' }}>{formatINR(program.finance?.total_expense)}</div>
                <div className="kpi-subtext">Food, Printing, Logistics, Decor</div>
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-icon-wrap kpi-icon-amber"><IndianRupee size={22} /></div>
              <div className="kpi-info">
                <div className="kpi-label">Program Balance</div>
                <div className="kpi-value" style={{ color: program.finance?.balance >= 0 ? '#34d399' : '#fb7185' }}>
                  {formatINR(program.finance?.balance)}
                </div>
                <div className="kpi-subtext">Formula: Total Collected - Total Spent</div>
              </div>
            </div>
          </div>

          {/* Two Tables: Money Collected vs Money Spent */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', gap: '22px' }}>
            {/* Money Collected Table */}
            <div className="stic-card" style={{ marginBottom: 0 }}>
              <div className="card-header-bar">
                <h3 style={{ color: '#34d399' }}>
                  <CheckCircle size={18} /> MONEY COLLECTED ({formatINR(program.finance?.total_income)})
                </h3>
              </div>
              <div className="card-body" style={{ padding: 0 }}>
                {program.finance?.income_list && program.finance.income_list.length > 0 ? (
                  <div className="table-responsive">
                    <table className="stic-table">
                      <thead>
                        <tr>
                          <th>Source / Category</th>
                          <th>Amount</th>
                          <th>Date</th>
                          <th className="no-print">Receipt</th>
                          <th className="no-print">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {program.finance.income_list.map((txn) => (
                          <tr key={txn.id}>
                            <td>
                              <div style={{ fontWeight: 600 }}>{txn.source_vendor || txn.category}</div>
                              <div style={{ fontSize: '0.74rem', color: 'var(--text-subtle)' }}>
                                {txn.description} · via {txn.payment_method}
                              </div>
                            </td>
                            <td style={{ fontWeight: 700, color: '#34d399' }}>{formatINR(txn.amount)}</td>
                            <td style={{ fontSize: '0.8rem' }}>{txn.date}</td>
                            <td className="no-print">
                              {txn.receipt_url ? (
                                <a href={txn.receipt_url} target="_blank" rel="noreferrer" style={{ fontSize: '0.78rem' }}>
                                  View Doc
                                </a>
                              ) : <span style={{ color: 'var(--text-subtle)', fontSize: '0.78rem' }}>None</span>}
                            </td>
                            <td className="no-print">
                              <button className="btn-icon" onClick={() => handleDeleteTxn(txn.id)} title="Delete">
                                <Trash2 size={13} style={{ color: '#fb7185' }} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-subtle)' }}>
                    No collections recorded for this program yet.
                  </div>
                )}
              </div>
            </div>

            {/* Money Spent Table */}
            <div className="stic-card" style={{ marginBottom: 0 }}>
              <div className="card-header-bar">
                <h3 style={{ color: '#fb7185' }}>
                  <IndianRupee size={18} /> MONEY SPENT ({formatINR(program.finance?.total_expense)})
                </h3>
              </div>
              <div className="card-body" style={{ padding: 0 }}>
                {program.finance?.expense_list && program.finance.expense_list.length > 0 ? (
                  <div className="table-responsive">
                    <table className="stic-table">
                      <thead>
                        <tr>
                          <th>Expense / Category</th>
                          <th>Amount</th>
                          <th>Date</th>
                          <th className="no-print">Receipt</th>
                          <th className="no-print">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {program.finance.expense_list.map((txn) => (
                          <tr key={txn.id}>
                            <td>
                              <div style={{ fontWeight: 600 }}>{txn.category}</div>
                              <div style={{ fontSize: '0.74rem', color: 'var(--text-subtle)' }}>
                                {txn.description} {txn.source_vendor ? `· ${txn.source_vendor}` : ''}
                              </div>
                            </td>
                            <td style={{ fontWeight: 700, color: '#fb7185' }}>{formatINR(txn.amount)}</td>
                            <td style={{ fontSize: '0.8rem' }}>{txn.date}</td>
                            <td className="no-print">
                              {txn.receipt_url ? (
                                <a href={txn.receipt_url} target="_blank" rel="noreferrer" style={{ fontSize: '0.78rem' }}>
                                  View Doc
                                </a>
                              ) : <span style={{ color: 'var(--text-subtle)', fontSize: '0.78rem' }}>None</span>}
                            </td>
                            <td className="no-print">
                              <button className="btn-icon" onClick={() => handleDeleteTxn(txn.id)} title="Delete">
                                <Trash2 size={13} style={{ color: '#fb7185' }} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-subtle)' }}>
                    No expenses recorded for this program yet.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Program Sponsors Management */}
          <div style={{ marginTop: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }} className="no-print">
              <h3 style={{ fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <HandCoins size={18} color="#fbbf24" /> Program Sponsors ({program.sponsors?.list?.length || 0} · Total {formatINR(program.sponsors?.total_amount)})
              </h3>
              <button className="btn btn-primary btn-sm" onClick={() => setIsAddSponsorOpen(true)}>
                <Plus size={14} /> Add Program Sponsor
              </button>
            </div>

            {program.sponsors?.list && program.sponsors.list.length > 0 ? (
              <div className="table-responsive stic-card" style={{ padding: 0 }}>
                <table className="stic-table">
                  <thead>
                    <tr>
                      <th>Sponsor</th>
                      <th>Tier</th>
                      <th>Amount</th>
                      <th>Contact</th>
                      <th>Date</th>
                      <th className="no-print">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {program.sponsors.list.map((sp) => (
                      <tr key={sp.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{sp.sponsor_name}</div>
                          {sp.notes && <div style={{ fontSize: '0.74rem', color: 'var(--text-subtle)' }}>{sp.notes}</div>}
                        </td>
                        <td><span className="badge badge-warning">{sp.sponsorship_type}</span></td>
                        <td style={{ fontWeight: 700, color: '#34d399' }}>{formatINR(sp.amount)}</td>
                        <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          {sp.contact_person || '—'} {sp.phone ? `· ${sp.phone}` : ''}
                        </td>
                        <td style={{ fontSize: '0.8rem' }}>{sp.sponsorship_date}</td>
                        <td className="no-print">
                          <button className="btn-icon" onClick={() => handleDeleteSponsor(sp.id)} title="Remove Sponsor">
                            <Trash2 size={13} style={{ color: '#fb7185' }} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="stic-card" style={{ padding: '26px', textAlign: 'center', color: 'var(--text-subtle)' }}>
                No sponsors linked to this program yet. Click &ldquo;Add Program Sponsor&rdquo; to record sponsorships right here.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 7: TEAM / COORDINATORS */}
      {activeTab === 'team' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }} className="no-print">
            <h3 style={{ fontSize: '1.15rem' }}>Organizing Committee &amp; Coordinators ({(program.coordinators || []).length}/10)</h3>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => {
                if ((program.coordinators || []).length >= 10) {
                  showToast('error', 'Coordinator Limit Reached', 'Maximum 10 coordinators allowed per event.');
                  return;
                }
                setIsAddCoordOpen(true);
              }}
            >
              <Plus size={15} /> + Appoint Coordinator ({ (program.coordinators || []).length }/10)
            </button>
          </div>

          {program.coordinators && program.coordinators.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '18px' }}>
              {program.coordinators.map((coord) => (
                <div key={coord.id} className="stic-card" style={{ marginBottom: 0 }}>
                  <div className="card-body">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ width: '60px', height: '60px', minWidth: '60px', minHeight: '60px', aspectRatio: '1 / 1', borderRadius: '50%', background: 'var(--bg-surface-elevated)', border: '2.5px solid var(--primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '1.25rem', color: 'var(--primary-light)', overflow: 'hidden', flexShrink: 0, boxShadow: '0 4px 12px rgba(16, 185, 129, 0.2)' }}>
                        {coord.profile_photo ? (
                          <img src={coord.profile_photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
                        ) : coord.full_name.charAt(0)}
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)' }}>{coord.full_name}</div>
                        <span className="badge badge-info" style={{ marginTop: '2px' }}>{coord.role_title || 'Coordinator'}</span>
                      </div>
                    </div>

                    <div style={{ marginTop: '14px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div><strong>ID:</strong> {coord.college_id}</div>
                      <div><strong>Year:</strong> {coord.year} ({coord.branch})</div>
                      <div><strong>Email:</strong> {coord.email}</div>
                    </div>

                    <div style={{ marginTop: '12px', textAlign: 'right' }} className="no-print">
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => handleRemoveCoordinator(coord.id)}
                      >
                        <Trash2 size={13} /> Remove Coordinator
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="stic-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-subtle)' }}>
              No coordinators assigned to this event yet.
            </div>
          )}
        </div>
      )}

      {/* Modal: Upload Photos */}
      {isAddPhotoOpen && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3>Upload Photographs for {program.name}</h3>
              <button className="btn-icon" onClick={() => setIsAddPhotoOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleUploadPhotos}>
              <div className="modal-body">
                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label className="form-label">Select Photo Files (Up to 10 photos)</label>
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    className="form-input"
                    onChange={(e) => setPhotoFiles(e.target.files)}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label className="form-label">Or External Photo URL</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="https://example.com/photo.jpg"
                    value={photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Photo Title (Optional — you can skip)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter photo title or leave blank to skip..."
                    value={photoCaption}
                    disabled={mediaSubmitting}
                    onChange={(e) => setPhotoCaption(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer" style={{ flexWrap: 'wrap', gap: '8px' }}>
                <button type="button" className="btn btn-secondary" disabled={mediaSubmitting} onClick={() => setIsAddPhotoOpen(false)}>Cancel</button>
                <button type="button" className="btn btn-outline" disabled={mediaSubmitting} onClick={() => submitProgramPhotos({ skipTitle: true })}>
                  {mediaSubmitting ? 'Uploading...' : 'Skip Title & Upload'}
                </button>
                <button type="submit" className="btn btn-primary" disabled={mediaSubmitting}>
                  {mediaSubmitting ? 'Uploading...' : 'Upload Photos'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Video */}
      {isAddVideoOpen && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3>Upload MP4 / Add Video Recording</h3>
              <button className="btn-icon" disabled={mediaSubmitting} onClick={() => setIsAddVideoOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleAddVideo}>
              <div className="modal-body">
                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label className="form-label">Choose MP4 Video File</label>
                  <input
                    type="file"
                    accept="video/mp4,video/quicktime,video/webm,video/x-matroska,video/*"
                    className="form-input"
                    disabled={mediaSubmitting}
                    onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label className="form-label">Video Title (Optional — you can skip)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter video title or leave blank to skip..."
                    value={videoTitle}
                    disabled={mediaSubmitting}
                    onChange={(e) => setVideoTitle(e.target.value)}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label className="form-label">Or Video Link (MP4 URL / YouTube / Google Drive)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="https://... (only if not choosing a file above)"
                    value={videoUrl}
                    disabled={mediaSubmitting}
                    onChange={(e) => setVideoUrl(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Video Description (Optional)</label>
                  <textarea
                    className="form-textarea"
                    placeholder="Overview of highlights, time codes, speakers..."
                    value={videoDesc}
                    disabled={mediaSubmitting}
                    onChange={(e) => setVideoDesc(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer" style={{ flexWrap: 'wrap', gap: '8px' }}>
                <button type="button" className="btn btn-secondary" disabled={mediaSubmitting} onClick={() => setIsAddVideoOpen(false)}>Cancel</button>
                <button type="button" className="btn btn-outline" disabled={mediaSubmitting} onClick={() => submitProgramVideo({ skipTitle: true })}>
                  {mediaSubmitting ? 'Uploading...' : 'Skip Title & Upload'}
                </button>
                <button type="submit" className="btn btn-primary" disabled={mediaSubmitting}>
                  {mediaSubmitting ? 'Uploading MP4...' : 'Save Video'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Upload Document */}
      {isAddDocOpen && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3>Upload Document / Report</h3>
              <button className="btn-icon" onClick={() => setIsAddDocOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleUploadDoc}>
              <div className="modal-body">
                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label className="form-label">Document Title (Optional — defaults to filename)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter document title or leave blank..."
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label className="form-label">Category</label>
                  <select
                    className="form-select"
                    value={docCategory}
                    onChange={(e) => setDocCategory(e.target.value)}
                  >
                    <option value="Report">Report</option>
                    <option value="Documentation">Documentation</option>
                    <option value="Poster">Poster</option>
                    <option value="Certificate">Certificate</option>
                    <option value="Press Release">Press Release</option>
                    <option value="Event Write-up">Event Write-up</option>
                    <option value="Meeting Notes">Meeting Notes</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label className="form-label">Select File (PDF, DOCX, PPTX, Images) *</label>
                  <input
                    type="file"
                    className="form-input"
                    required
                    onChange={(e) => setDocFile(e.target.files[0] || null)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Description / Summary</label>
                  <textarea
                    className="form-textarea"
                    placeholder="Brief outline of document contents..."
                    value={docDesc}
                    onChange={(e) => setDocDesc(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsAddDocOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Upload Document</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Financial Transaction */}
      {isAddTxnOpen && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3>Record Program Transaction</h3>
              <button className="btn-icon" onClick={() => setIsAddTxnOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleAddTxn}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label">Transaction Type *</label>
                    <select
                      className="form-select"
                      value={txnType}
                      onChange={(e) => {
                        const newType = e.target.value;
                        setTxnType(newType);
                        setTxnCategory(newType === 'Income' ? 'Registration' : 'Food');
                      }}
                    >
                      <option value="Income">Income (Money Collected)</option>
                      <option value="Expense">Expense (Money Spent)</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Amount (₹ INR) *</label>
                    <input
                      type="number"
                      step="any"
                      className="form-input"
                      required
                      placeholder="e.g. 5000"
                      value={txnAmount}
                      onChange={(e) => setTxnAmount(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Category *</label>
                    <select
                      className="form-select"
                      value={txnCategory}
                      onChange={(e) => setTxnCategory(e.target.value)}
                    >
                      {txnType === 'Income' ? (
                        <>
                          <option value="Registration">Registration</option>
                          <option value="Sponsorship">Sponsorship</option>
                          <option value="Donations">Donations</option>
                          <option value="Club contribution">Club contribution</option>
                          <option value="Other">Other</option>
                        </>
                      ) : (
                        <>
                          <option value="Food">Food</option>
                          <option value="Printing">Printing</option>
                          <option value="Certificates">Certificates</option>
                          <option value="Decoration">Decoration</option>
                          <option value="Transportation">Transportation</option>
                          <option value="Equipment">Equipment</option>
                          <option value="Marketing">Marketing</option>
                          <option value="Venue">Venue</option>
                          <option value="Refreshments">Refreshments</option>
                          <option value="Other">Other</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Date *</label>
                    <input
                      type="date"
                      className="form-input"
                      required
                      value={txnDate}
                      onChange={(e) => setTxnDate(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Source / Vendor / Beneficiary</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. GreenPrint Press, Campus Canteen..."
                      value={txnVendor}
                      onChange={(e) => setTxnVendor(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Payment Method</label>
                    <select
                      className="form-select"
                      value={txnMethod}
                      onChange={(e) => setTxnMethod(e.target.value)}
                    >
                      <option value="UPI">UPI (GooglePay / PhonePe / Paytm)</option>
                      <option value="Cash">Cash</option>
                      <option value="Bank Transfer">Bank Transfer (NEFT/IMPS)</option>
                      <option value="Cheque">Cheque</option>
                      <option value="Online">Online Gateway</option>
                    </select>
                  </div>

                  <div className="form-group form-full">
                    <label className="form-label">Invoice / Receipt Upload</label>
                    <input
                      type="file"
                      className="form-input"
                      onChange={(e) => setTxnReceiptFile(e.target.files[0] || null)}
                    />
                  </div>

                  <div className="form-group form-full">
                    <label className="form-label">Transaction Description</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Details of goods, services, or registration lots"
                      value={txnDesc}
                      onChange={(e) => setTxnDesc(e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsAddTxnOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Transaction</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Appoint Coordinator */}
      {isAddCoordOpen && (
        <div className="modal-overlay">
          <div className="modal-card" style={{ maxWidth: '480px' }}>
            <div className="modal-header">
              <h3>Appoint Program Coordinator</h3>
              <button className="btn-icon" onClick={() => setIsAddCoordOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleAddCoordinator}>
              <div className="modal-body">
                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Select Club Member *</span>
                    <span style={{ fontSize: '0.74rem', color: 'var(--primary-light)', fontWeight: 600 }}>
                      Current: {(program.coordinators || []).length} / 10
                    </span>
                  </label>
                  <select
                    className="form-select"
                    required
                    value={coordMemberId}
                    onChange={(e) => setCoordMemberId(e.target.value)}
                  >
                    <option value="">-- Choose Member --</option>
                    {(allMembers || []).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} ({m.college_id} - {m.department_name || 'No Dept'})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Automatic DP & Profile Details Preview */}
                {coordMemberId && (() => {
                  const m = (allMembers || []).find(mem => Number(mem.id) === Number(coordMemberId));
                  if (!m) return null;
                  return (
                    <div style={{
                      background: 'var(--bg-surface-elevated, #1a2a44)',
                      border: '1.5px solid var(--primary-light)',
                      borderRadius: 'var(--radius-md)',
                      padding: '12px 14px',
                      marginBottom: '14px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px'
                    }}>
                      <div style={{
                        width: '52px',
                        height: '52px',
                        minWidth: '52px',
                        minHeight: '52px',
                        aspectRatio: '1 / 1',
                        borderRadius: '50%',
                        overflow: 'hidden',
                        border: '2px solid var(--primary-light)',
                        background: 'var(--primary-soft)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: '1.2rem',
                        color: 'var(--primary-light)',
                        flexShrink: 0
                      }}>
                        {m.profile_photo ? (
                          <img src={m.profile_photo} alt={m.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          (m.full_name || 'C').charAt(0).toUpperCase()
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {m.full_name}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--primary-light)', fontWeight: 600 }}>
                          {m.college_id} · {m.department_name || 'No Dept'}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-subtle)', marginTop: '2px' }}>
                          {m.year} {m.branch ? `(${m.branch})` : ''} {m.phone ? `· ${m.phone}` : ''}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="form-group">
                  <label className="form-label">Coordinator Role Title</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Lead Coordinator, Stage Manager, Logistics Head"
                    value={coordRole}
                    onChange={(e) => setCoordRole(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsAddCoordOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Appoint Coordinator</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox Modal */}
      {previewPhoto && (
        <div className="modal-overlay" onClick={() => setPreviewPhoto(null)}>
          <div style={{ maxWidth: '85vw', maxHeight: '85vh', position: 'relative' }} onClick={(e) => e.stopPropagation()}>
            <img src={previewPhoto.photo_url} alt="" style={{ maxWidth: '100%', maxHeight: '80vh', borderRadius: '12px', objectFit: 'contain' }} />
            {previewPhoto.caption?.trim() && (
              <div style={{ color: '#fff', textAlign: 'center', marginTop: '10px', fontSize: '0.9rem' }}>
                {previewPhoto.caption}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Edit Program Details */}
      {isEditDetailsOpen && (
        <div className="modal-overlay" onClick={() => !mediaSubmitting && setIsEditDetailsOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '660px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Edit Program Details</h3>
              <button className="btn-icon" onClick={() => !mediaSubmitting && setIsEditDetailsOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveProgramDetails}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="form-group form-full">
                    <label className="form-label">Program / Event Name *</label>
                    <input type="text" className="form-input" required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Program Date *</label>
                    <input type="date" className="form-input" required value={editForm.program_date} onChange={(e) => setEditForm({ ...editForm, program_date: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Status</label>
                    <select className="form-select" value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                      <option value="Planned">Planned</option>
                      <option value="Upcoming">Upcoming</option>
                      <option value="Ongoing">Ongoing</option>
                      <option value="Completed">Completed</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Start Time</label>
                    <input type="text" className="form-input" value={editForm.start_time} onChange={(e) => setEditForm({ ...editForm, start_time: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">End Time</label>
                    <input type="text" className="form-input" value={editForm.end_time} onChange={(e) => setEditForm({ ...editForm, end_time: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Venue / Location</label>
                    <input type="text" className="form-input" value={editForm.venue} onChange={(e) => setEditForm({ ...editForm, venue: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Category / Type</label>
                    <select className="form-select" value={editForm.program_type} onChange={(e) => setEditForm({ ...editForm, program_type: e.target.value })}>
                      <option value="Workshop">Workshop</option>
                      <option value="Hackathon">Hackathon</option>
                      <option value="Seminar">Seminar / Guest Lecture</option>
                      <option value="Competition">Competition / Pitch</option>
                      <option value="Exhibition">Expo / Exhibition</option>
                      <option value="Field Visit">Industrial / Field Visit</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Participants Count</label>
                    <input type="number" className="form-input" value={editForm.participants_count} onChange={(e) => setEditForm({ ...editForm, participants_count: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Update Event Poster</label>
                    <input type="file" accept="image/*" className="form-input" onChange={(e) => setEditPosterFile(e.target.files?.[0] || null)} />
                  </div>
                  <div className="form-group form-full">
                    <label className="form-label">Description &amp; Objectives</label>
                    <textarea className="form-textarea" rows={3} value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" disabled={mediaSubmitting} onClick={() => setIsEditDetailsOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={mediaSubmitting}>{mediaSubmitting ? 'Saving...' : 'Save Changes'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Post Program Update */}
      {isAddUpdateOpen && (
        <div className="modal-overlay" onClick={() => !mediaSubmitting && setIsAddUpdateOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Post Update for {program.name}</h3>
              <button className="btn-icon" onClick={() => !mediaSubmitting && setIsAddUpdateOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleAddUpdate}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="form-group">
                  <label className="form-label">Update Title *</label>
                  <input type="text" className="form-input" required placeholder="e.g. Registration Deadline Extended / Venue Update" value={updateForm.title} onChange={(e) => setUpdateForm({ ...updateForm, title: e.target.value })} />
                </div>
                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label">Category</label>
                    <select className="form-select" value={updateForm.category} onChange={(e) => setUpdateForm({ ...updateForm, category: e.target.value })}>
                      <option value="Program Update">Program Update</option>
                      <option value="Event Flash">Event Flash</option>
                      <option value="Schedule Change">Schedule Change</option>
                      <option value="Results">Results / Winners</option>
                      <option value="Gallery Update">Gallery Update</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Priority</label>
                    <select className="form-select" value={updateForm.priority} onChange={(e) => setUpdateForm({ ...updateForm, priority: e.target.value })}>
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Update Content / Message *</label>
                  <textarea className="form-textarea" required rows={3} placeholder="Write the update details..." value={updateForm.content} onChange={(e) => setUpdateForm({ ...updateForm, content: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Optional Action Link</label>
                  <input type="text" className="form-input" placeholder="https://..." value={updateForm.link_url} onChange={(e) => setUpdateForm({ ...updateForm, link_url: e.target.value })} />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" disabled={mediaSubmitting} onClick={() => setIsAddUpdateOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={mediaSubmitting}>{mediaSubmitting ? 'Publishing...' : 'Publish Update'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Link Social Media Post */}
      {isAddSocialOpen && (
        <div className="modal-overlay" onClick={() => !mediaSubmitting && setIsAddSocialOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Link Social Post to {program.name}</h3>
              <button className="btn-icon" onClick={() => !mediaSubmitting && setIsAddSocialOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleAddSocialPost}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label">Platform</label>
                    <select className="form-select" value={socialForm.platform} onChange={(e) => setSocialForm({ ...socialForm, platform: e.target.value })}>
                      <option value="Instagram">Instagram</option>
                      <option value="LinkedIn">LinkedIn</option>
                      <option value="YouTube">YouTube</option>
                      <option value="WhatsApp">WhatsApp</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Post Type</label>
                    <select className="form-select" value={socialForm.post_type} onChange={(e) => setSocialForm({ ...socialForm, post_type: e.target.value })}>
                      <option value="Post">Post</option>
                      <option value="Reel">Reel / Short</option>
                      <option value="Article">Article</option>
                      <option value="Announcement">Announcement</option>
                    </select>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Post URL *</label>
                  <input type="url" className="form-input" required placeholder="https://instagram.com/..." value={socialForm.post_url} onChange={(e) => setSocialForm({ ...socialForm, post_url: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Caption (Optional)</label>
                  <textarea className="form-textarea" rows={2} value={socialForm.caption} onChange={(e) => setSocialForm({ ...socialForm, caption: e.target.value })} />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" disabled={mediaSubmitting} onClick={() => setIsAddSocialOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={mediaSubmitting}>{mediaSubmitting ? 'Saving...' : 'Link Post'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Program Sponsor */}
      {isAddSponsorOpen && (
        <div className="modal-overlay" onClick={() => !mediaSubmitting && setIsAddSponsorOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '540px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add Sponsor for {program.name}</h3>
              <button className="btn-icon" onClick={() => !mediaSubmitting && setIsAddSponsorOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleAddSponsor}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="form-group form-full">
                    <label className="form-label">Sponsor / Organization Name *</label>
                    <input type="text" className="form-input" required value={sponsorForm.sponsor_name} onChange={(e) => setSponsorForm({ ...sponsorForm, sponsor_name: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Sponsorship Tier</label>
                    <select className="form-select" value={sponsorForm.sponsorship_type} onChange={(e) => setSponsorForm({ ...sponsorForm, sponsorship_type: e.target.value })}>
                      <option value="Title Sponsor">Title Sponsor</option>
                      <option value="Gold Sponsor">Gold Sponsor</option>
                      <option value="Silver Sponsor">Silver Sponsor</option>
                      <option value="Tech Partner">Tech Partner</option>
                      <option value="Community Partner">Community Partner</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Amount (INR)</label>
                    <input type="number" className="form-input" value={sponsorForm.amount} onChange={(e) => setSponsorForm({ ...sponsorForm, amount: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Contact Person</label>
                    <input type="text" className="form-input" value={sponsorForm.contact_person} onChange={(e) => setSponsorForm({ ...sponsorForm, contact_person: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Phone</label>
                    <input type="text" className="form-input" value={sponsorForm.phone} onChange={(e) => setSponsorForm({ ...sponsorForm, phone: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Sponsorship Date *</label>
                    <input type="date" className="form-input" required value={sponsorForm.sponsorship_date} onChange={(e) => setSponsorForm({ ...sponsorForm, sponsorship_date: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Agreement File (Optional)</label>
                    <input type="file" className="form-input" onChange={(e) => setSponsorAgreementFile(e.target.files?.[0] || null)} />
                  </div>
                  <div className="form-group form-full">
                    <label className="form-label">Notes</label>
                    <input type="text" className="form-input" value={sponsorForm.notes} onChange={(e) => setSponsorForm({ ...sponsorForm, notes: e.target.value })} />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" disabled={mediaSubmitting} onClick={() => setIsAddSponsorOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={mediaSubmitting}>{mediaSubmitting ? 'Saving...' : 'Save Sponsor'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
