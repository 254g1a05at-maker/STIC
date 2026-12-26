import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  ArrowRight,
  CalendarDays,
  Award,
  Target,
  Compass,
  CheckCircle2,
  Upload,
  RefreshCw,
  Trash2,
  Plus,
  Edit2,
  X,
  Eye,
  ImagePlus,
  LayoutDashboard,
  Users,
  Building2,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Download,
  ShieldCheck,
  Sun,
  Moon,
  FileText
} from 'lucide-react';
import { api, authState } from '../api';
import SRITLogo from '../components/SRITLogo';
import ShowcasePhotoCarousel from '../components/ShowcasePhotoCarousel';
import OfficialDocumentSection from '../components/OfficialDocumentSection';

const STATUS_BADGE_CLASS = {
  Completed: 'badge-success',
  Ongoing: 'badge-info',
  Scheduled: 'badge-warning',
  Active: 'badge-success',
  Upcoming: 'badge-warning',
  Planned: 'badge-secondary'
};

function OutcomeRing({ score = 90 }) {
  const safeScore = Math.max(0, Math.min(100, Number(score) || 0));
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (safeScore / 100) * c;
  return (
    <svg width="62" height="62" viewBox="0 0 62 62" className="home-outcome-ring" aria-hidden="true">
      <circle cx="31" cy="31" r={r} fill="none" stroke="rgba(234, 88, 12, 0.16)" strokeWidth="5.5" />
      <circle
        cx="31"
        cy="31"
        r={r}
        fill="none"
        stroke="#ea580c"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        transform="rotate(-90 31 31)"
      />
      <text
        x="31"
        y="35"
        textAnchor="middle"
        fill="currentColor"
        fontSize="12.5"
        fontWeight="800"
      >
        {safeScore}%
      </text>
    </svg>
  );
}

function YearlyTimetablePlaceholder() {
  const quarters = [
    { q: 'Q1', months: 'Jan – Mar', focus: 'Onboarding · AI Bootcamp · Ideathon' },
    { q: 'Q2', months: 'Apr – Jun', focus: 'Open-Source Sprint · Research Lab' },
    { q: 'Q3', months: 'Jul – Sep', focus: 'Orientation · Cloud AI · EcoTech Hackathon' },
    { q: 'Q4', months: 'Oct – Dec', focus: 'Patent Clinic · Demo Day · Annual Review' }
  ];
  return (
    <div className="home-tt-stage-preview" aria-label="Yearly Timetable Preview">
      <div className="home-tt-stage-badge">
        <img src="/stic_logo.png" alt="CSE – STIC" />
        <div>
          <strong>ANNUAL TIMETABLE</strong>
          <span>Jan – Dec Academic Roadmap</span>
        </div>
      </div>
      <div className="home-tt-mini-list">
        {quarters.map((item) => (
          <div key={item.q} className="home-tt-mini-row">
            <span className="home-tt-mini-q">{item.q}</span>
            <div className="home-tt-mini-info">
              <strong>{item.months}</strong>
              <span>{item.focus}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function HomeView({
  stats,
  allPrograms = [],
  allMembers = [],
  setView,
  setSelectedProgramId,
  showToast,
  theme,
  onToggleTheme,
  viewMode = 'auto'
}) {
  const [currentUser, setCurrentUser] = useState(() => authState.getUser());
  const [galleryLoading, setGalleryLoading] = useState(true);
  const [galleryError, setGalleryError] = useState('');
  const [heroPicture, setHeroPicture] = useState(null);
  const [galleryPhotos, setGalleryPhotos] = useState([]);
  const [achievements, setAchievements] = useState([]);
  const [actionPlan, setActionPlan] = useState([]);
  const [outcomes, setOutcomes] = useState([]);
  const [visionText, setVisionText] = useState(
    'To foster a multidisciplinary ecosystem in Computer Science & Engineering where students innovate sustainable, socially impactful, and globally competitive technological solutions aligned with the UN Sustainable Development Goals.'
  );
  const [missionItems, setMissionItems] = useState([
    'Empower students through hands-on workshops, hackathons, and collaborative research labs focused on green computing, AI, and IoT.',
    'Bridge academia and industry mentorship to transform classroom knowledge into deployable prototypes, patents, and open-source innovations.',
    'Promote technical leadership, ethical engineering, and holistic documentation contributing directly to institutional excellence and NAAC / NBA outcomes.'
  ]);

  const [activePhaseIdx, setActivePhaseIdx] = useState(0);
  const [eventFilter, setEventFilter] = useState('ALL');

  // Picture upload/replace/lightbox state
  const [heroBusy, setHeroBusy] = useState(false);
  const [isPostPicOpen, setIsPostPicOpen] = useState(false);
  const [editingPicItem, setEditingPicItem] = useState(null);
  const [picForm, setPicForm] = useState({ caption: '', program_id: '', file: null, previewUrl: '' });
  const [picSaving, setPicSaving] = useState(false);
  const [lightboxPic, setLightboxPic] = useState(null);

  const canManagePhotos = !currentUser?.is_website_handler || currentUser?.permissions?.manage_photos !== false;
  const canManageHomeAdmin = !currentUser?.is_website_handler || currentUser?.permissions?.manage_documents !== false || currentUser?.permissions?.manage_system_security === true;

  // Content editors (Vision & Mission, Achievements, Outcomes)
  const [isVmModalOpen, setIsVmModalOpen] = useState(false);
  const [vmForm, setVmForm] = useState({ vision: '', missionText: '' });
  const [isAchModalOpen, setIsAchModalOpen] = useState(false);
  const [editingAch, setEditingAch] = useState(null);
  const [achForm, setAchForm] = useState({ metric: '', title: '', subtitle: '', description: '' });

  const [isOutcomeModalOpen, setIsOutcomeModalOpen] = useState(false);
  const [editingOutcome, setEditingOutcome] = useState(null);
  const [outcomeForm, setOutcomeForm] = useState({ label: '', score: 90, kpi: '', detail: '' });

  const [savingContent, setSavingContent] = useState(false);
  const [navHidden, setNavHidden] = useState(false);

  const heroFileRef = useRef(null);
  const visionMissionRef = useRef(null);
  const officialDocRef = useRef(null);
  const achievementsRef = useRef(null);
  const eventsRef = useRef(null);
  const actionPlanRef = useRef(null);
  const outcomesRef = useRef(null);
  const galleryRef = useRef(null);

  const normalizeVisibleGalleryPhotos = (rawList) => {
    if (!Array.isArray(rawList)) return [];
    const seenIds = new Set();
    const visible = [];
    for (const item of rawList) {
      const resolvedUrl = item?.photo_url || item?.url || item?.image_url || '';
      if (!item || !resolvedUrl) continue;
      // Respect any explicit visibility flags on photo records
      if (
        item.is_visible === 0 ||
        item.is_visible === false ||
        item.is_hidden === 1 ||
        item.is_hidden === true ||
        item.visibility === 'private' ||
        item.visibility === 'hidden'
      ) {
        continue;
      }
      if (item.id !== undefined && item.id !== null) {
        const idKey = String(item.id);
        if (seenIds.has(idKey)) continue;
        seenIds.add(idKey);
      }
      visible.push(item.photo_url ? item : { ...item, photo_url: resolvedUrl });
    }
    return visible;
  };

  const loadShowcase = async () => {
    try {
      const res = await api.getHomeShowcase();
      const d = res?.data || {};
      setHeroPicture(d.home_hero_picture || null);
      setAchievements(Array.isArray(d.achievements) ? d.achievements : []);
      setActionPlan(Array.isArray(d.action_plan) ? d.action_plan : []);
      setOutcomes(Array.isArray(d.outcomes) ? d.outcomes : []);
      if (typeof d.vision === 'string' && d.vision.trim()) setVisionText(d.vision.trim());
      if (Array.isArray(d.mission) && d.mission.length > 0) setMissionItems(d.mission);
    } catch (err) {
      if (showToast) showToast('error', 'Home Showcase Error', err.message || 'Could not load Home Showcase.');
    }
  };

  const syncGalleryPhotos = async (showSpinner = false) => {
    try {
      if (showSpinner) setGalleryLoading(true);
      setGalleryError('');
      // Reuse the exact same Photo Gallery API endpoint & parameters as PhotosView
      const photosRes = await api.getPhotos({});
      const nextList = normalizeVisibleGalleryPhotos(photosRes?.data || []);
      setGalleryPhotos((prev) => {
        if (
          prev.length === nextList.length &&
          prev.every(
            (p, idx) =>
              p.id === nextList[idx].id &&
              p.photo_url === nextList[idx].photo_url &&
              p.caption === nextList[idx].caption &&
              p.program_id === nextList[idx].program_id
          )
        ) {
          return prev;
        }
        return nextList;
      });
    } catch (err) {
      setGalleryError(err?.message || 'Unable to load Photo Gallery.');
    } finally {
      if (showSpinner) setGalleryLoading(false);
    }
  };

  useEffect(() => {
    loadShowcase();
    syncGalleryPhotos(true);
  }, []);

  useEffect(() => {
    if (currentUser) {
      syncGalleryPhotos(false);
    }
  }, [currentUser]);

  useEffect(() => {
    const handleUserUpdated = (e) => {
      setCurrentUser(e?.detail || authState.getUser());
    };
    const handlePhotosUpdated = () => {
      syncGalleryPhotos();
    };
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncGalleryPhotos();
      }
    };

    window.addEventListener('stic_user_updated', handleUserUpdated);
    window.addEventListener('stic_photos_updated', handlePhotosUpdated);
    window.addEventListener('focus', syncGalleryPhotos);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const pollTimer = setInterval(syncGalleryPhotos, 15000);

    return () => {
      window.removeEventListener('stic_user_updated', handleUserUpdated);
      window.removeEventListener('stic_photos_updated', handlePhotosUpdated);
      window.removeEventListener('focus', syncGalleryPhotos);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      clearInterval(pollTimer);
    };
  }, []);

  // Scroll-based auto-hide for homepage top navigation bar (desktop & mobile)
  useEffect(() => {
    let lastY = Math.max(window.scrollY || 0, document.documentElement?.scrollTop || 0, 0);
    let rafId = null;

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const currentY = Math.max(window.scrollY || 0, document.documentElement?.scrollTop || 0, 0);
        if (currentY <= 48) {
          setNavHidden(false);
          lastY = currentY;
          return;
        }
        const delta = currentY - lastY;
        if (delta > 10) {
          setNavHidden(true);
          lastY = currentY;
        } else if (delta < -10) {
          setNavHidden(false);
          lastY = currentY;
        }
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const scrollToSection = (ref) => {
    ref?.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Spotlight Picture Handlers (Post / Replace / Delete)
  const handleHeroPictureChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setHeroBusy(true);
      const fd = new FormData();
      fd.append('picture', file);
      const res = await api.setHomePicture(fd);
      setHeroPicture(res.home_hero_picture);
      showToast('success', 'Spotlight Picture Updated', 'Your Home showcase picture has been posted.');
    } catch (err) {
      showToast('error', 'Upload Failed', err.message || 'Could not upload picture.');
    } finally {
      setHeroBusy(false);
    }
  };

  const handleDeleteHeroPicture = async () => {
    if (!window.confirm('Delete the Home spotlight picture?')) return;
    try {
      setHeroBusy(true);
      await api.deleteHomePicture();
      setHeroPicture(null);
      showToast('success', 'Spotlight Picture Deleted', 'Returned to animated STIC Neural Core view.');
    } catch (err) {
      showToast('error', 'Delete Failed', err.message || 'Could not delete picture.');
    } finally {
      setHeroBusy(false);
    }
  };

  // Gallery Picture Post / Replace / Delete (Synced directly with Photo Gallery API)
  const openPostGalleryModal = (item = null) => {
    if (!canManagePhotos) {
      showToast?.('error', 'Permission Restricted', 'Your account does not have permission to manage photos.');
      return;
    }
    if (item) {
      setEditingPicItem(item);
      setPicForm({
        caption: item.caption || '',
        program_id: item.program_id ? String(item.program_id) : '',
        file: null,
        previewUrl: item.photo_url
      });
    } else {
      setEditingPicItem(null);
      setPicForm({ caption: '', program_id: '', file: null, previewUrl: '' });
    }
    setIsPostPicOpen(true);
  };

  const handleGalleryFileSelect = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    setPicForm((prev) => ({
      ...prev,
      file: f,
      previewUrl: url
    }));
  };

  const handleSaveGalleryPicture = async (e) => {
    e.preventDefault();
    if (!canManagePhotos) return;
    if (!editingPicItem && !picForm.file) {
      showToast?.('error', 'Picture Required', 'Please select a picture file to upload.');
      return;
    }

    try {
      setPicSaving(true);
      const selectedProg = (allPrograms || []).find((p) => String(p.id) === String(picForm.program_id));

      if (editingPicItem && !picForm.file) {
        await api.updatePhoto(editingPicItem.id, {
          caption: picForm.caption.trim(),
          program_id: picForm.program_id ? Number(picForm.program_id) : null
        });
        showToast?.('success', 'Photo Updated', 'Gallery photo details updated and synced.');
      } else {
        const fd = new FormData();
        if (picForm.program_id) {
          fd.append('program_id', picForm.program_id);
          if (selectedProg?.program_code) fd.append('program_code', selectedProg.program_code);
        }
        fd.append('caption', picForm.caption.trim());
        fd.append('photo', picForm.file);

        await api.uploadPhotos(fd);

        if (editingPicItem) {
          await api.deletePhoto(editingPicItem.id);
          showToast?.('success', 'Picture Replaced', 'Photo replaced in the Photo Gallery and Home Showcase.');
        } else {
          showToast?.('success', 'Picture Uploaded', 'Added to Photo Gallery and synced to Home Showcase.');
        }
      }

      setIsPostPicOpen(false);
      await syncGalleryPhotos();
    } catch (err) {
      showToast?.('error', 'Save Failed', err.message || 'Could not save picture.');
    } finally {
      setPicSaving(false);
    }
  };

  const handleDeleteGalleryPicture = async (item) => {
    if (!canManagePhotos) return;
    const label = (item.caption || '').trim() || item.program_name || 'this photo';
    if (!window.confirm(`Delete "${label}" from the Photo Gallery and Home Showcase?`)) return;
    try {
      await api.deletePhoto(item.id);
      if (lightboxPic?.photoId === item.id) setLightboxPic(null);
      await syncGalleryPhotos();
      showToast?.('success', 'Picture Deleted', 'Removed from Photo Gallery and Home Showcase.');
    } catch (err) {
      showToast?.('error', 'Delete Failed', err.message || 'Could not delete picture.');
    }
  };

  const openCarouselLightbox = (photo) => {
    if (!photo) return;
    const title = (photo.caption || '').trim() || photo.program_name || 'CSE–STIC Highlight';
    const caption = photo.program_name
      ? `${photo.program_name}${photo.program_code ? ` (${photo.program_code})` : ''}`
      : 'Photo Gallery Archive';
    setLightboxPic({
      photoId: photo.id,
      url: photo.photo_url,
      title,
      caption
    });
  };

  // Persist structured Home Showcase content
  const persistContent = async (nextPayload, toastTitle) => {
    try {
      setSavingContent(true);
      await api.updateHomeShowcaseContent(nextPayload);
      if (toastTitle) showToast('success', toastTitle, 'Saved permanently to database.');
    } catch (err) {
      showToast('error', 'Save Failed', err.message || 'Could not save changes.');
    } finally {
      setSavingContent(false);
    }
  };

  // Vision & Mission Modal CRUD
  const openVisionMissionModal = () => {
    setVmForm({
      vision: visionText,
      missionText: missionItems.join('\n')
    });
    setIsVmModalOpen(true);
  };

  const handleSaveVisionMission = async (e) => {
    e.preventDefault();
    const cleanVision = vmForm.vision.trim();
    const cleanMission = vmForm.missionText
      .split(/\r?\n+/)
      .map((line) => line.replace(/^[\u2022\-*]\s*/, '').trim())
      .filter(Boolean);
    if (!cleanVision || cleanMission.length === 0) {
      showToast?.('error', 'Required Fields', 'Please enter both Vision and at least one Mission statement.');
      return;
    }
    setVisionText(cleanVision);
    setMissionItems(cleanMission);
    setIsVmModalOpen(false);
    await persistContent({ vision: cleanVision, mission: cleanMission }, 'Vision & Mission Updated');
  };

  // Achievement CRUD
  const openAchModal = (ach = null) => {
    if (ach) {
      setEditingAch(ach);
      setAchForm({ metric: ach.metric || '', title: ach.title || '', subtitle: ach.subtitle || '', description: ach.description || '' });
    } else {
      setEditingAch(null);
      setAchForm({ metric: 'Milestone', title: '', subtitle: '', description: '' });
    }
    setIsAchModalOpen(true);
  };

  const handleSaveAchievement = async (e) => {
    e.preventDefault();
    if (!achForm.title.trim()) return;
    const next = editingAch
      ? achievements.map((a) => (a.id === editingAch.id ? { ...a, ...achForm } : a))
      : [...achievements, { id: `ach-${Date.now()}`, ...achForm }];
    setAchievements(next);
    setIsAchModalOpen(false);
    await persistContent({ achievements: next }, editingAch ? 'Achievement Updated' : 'Achievement Added');
  };

  const handleDeleteAchievement = async (id) => {
    if (!window.confirm('Remove this achievement card?')) return;
    const next = achievements.filter((a) => a.id !== id);
    setAchievements(next);
    await persistContent({ achievements: next }, 'Achievement Removed');
  };

  // Outcome CRUD
  const openOutcomeModal = (out = null) => {
    if (out) {
      setEditingOutcome(out);
      setOutcomeForm({ label: out.label || '', score: out.score ?? 90, kpi: out.kpi || '', detail: out.detail || '' });
    } else {
      setEditingOutcome(null);
      setOutcomeForm({ label: '', score: 90, kpi: 'UN SDG Impact', detail: '' });
    }
    setIsOutcomeModalOpen(true);
  };

  const handleSaveOutcome = async (e) => {
    e.preventDefault();
    if (!outcomeForm.label.trim()) return;
    const cleanScore = Math.max(0, Math.min(100, Number(outcomeForm.score) || 0));
    const next = editingOutcome
      ? outcomes.map((o) => (o.id === editingOutcome.id ? { ...o, ...outcomeForm, score: cleanScore } : o))
      : [...outcomes, { id: `out-${Date.now()}`, ...outcomeForm, score: cleanScore }];
    setOutcomes(next);
    setIsOutcomeModalOpen(false);
    await persistContent({ outcomes: next }, editingOutcome ? 'Outcome Updated' : 'Outcome Added');
  };

  // Live merged events
  const livePrograms = (allPrograms && allPrograms.length > 0 ? allPrograms : stats?.recentPrograms) || [];
  const filteredPrograms = livePrograms.filter((p) =>
    eventFilter === 'ALL' ? true : (p.status || 'Planned').toUpperCase() === eventFilter
  );

  const totalMembersCount = stats?.summary?.totalMembers || allMembers.length || 0;
  const totalEventsCount = stats?.summary?.totalPrograms || livePrograms.length || 0;
  const totalDeptsCount = stats?.summary?.totalDepartments || 6;
  const completedCount = stats?.summary?.completedPrograms || livePrograms.filter((p) => p.status === 'Completed').length || 0;

  const activePhase = actionPlan[activePhaseIdx] || actionPlan[0];

  return (
    <div className="page-container home-mnc-page">
      {/* Hidden input for Hero Spotlight Picture upload/replace */}
      <input
        ref={heroFileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        style={{ display: 'none' }}
        onChange={handleHeroPictureChange}
      />

      {/* ================================================================ */}
      {/* FLOATING STICKY LIQUID GLASS TOP NAVBAR (AUTO-HIDE ON SCROLL)    */}
      {/* ================================================================ */}
      <header
        className={`home-sticky-navbar ${navHidden ? 'is-auto-hidden' : ''}`}
        data-testid="home-sticky-navbar"
      >
        <div className="home-navbar-left">
          <img
            src="/srit_logo_exact_dark.png"
            alt="SRIT Crest"
            className="home-college-round-emblem"
          />
          <SRITLogo height={44} />
          <div className="home-navbar-brand-text">
            <strong>Srinivasa Ramanujan Institute of Technology</strong>
            <span>AUTONOMOUS · CSE – STIC Showcase</span>
          </div>
        </div>

        <nav className="home-navbar-links" aria-label="Homepage Sections">
          <button type="button" onClick={() => scrollToSection(visionMissionRef)}>Vision &amp; Mission</button>
          <button type="button" onClick={() => scrollToSection(officialDocRef)}>Official Doc</button>
          <button type="button" onClick={() => scrollToSection(galleryRef)}>Gallery</button>
          <button type="button" onClick={() => scrollToSection(achievementsRef)}>Achievements</button>
          <button type="button" onClick={() => scrollToSection(eventsRef)}>Events</button>
        </nav>

        <div className="home-navbar-actions">
          {onToggleTheme && (
            <button
              type="button"
              className="btn btn-outline btn-sm home-nav-theme-btn"
              onClick={onToggleTheme}
              title="Switch Light / Dark Theme"
              data-testid="home-top-theme-btn"
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
              <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary home-nav-dashboard-btn"
            onClick={() => setView('dashboard')}
            data-testid="home-top-dashboard-btn"
          >
            <LayoutDashboard size={17} />
            <span>Open Executive Dashboard</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </header>

      {/* ================================================================ */}
      {/* 1. MNC AI COMMAND HERO (INSTITUTION + CLUB IDENTITY + TIMETABLE) */}
      {/* ================================================================ */}
      <section className="home-hero-shell">
        <div className="home-hero-grid-bg" aria-hidden="true" />

        <div className="home-hero-content">
          {/* Left Narrative & AI Navigation Matrix */}
          <div className="home-hero-left">
            <div className="home-ai-status-line">
              <span className="home-pulse-dot" />
              <span>CSE – STIC NEURAL ENTERPRISE HUB · INNOVATE • SUSTAIN • IMPACT</span>
            </div>

            <h1 className="home-hero-title">
              <span className="home-hero-title-green">Sustainable Technology</span> &amp;{' '}
              <span className="home-hero-title-accent">Innovation Club</span>
            </h1>

            <p className="home-hero-subtitle description">
              Department of Computer Science &amp; Engineering · Official Executive Showcase,
              Vision &amp; Mission, Official Charter Document, Achievements Matrix, Strategic Action Plan, and SDG Outcomes.
            </p>

            {/* Quick Section Jump Pills (AI Console Style) */}
            <div className="home-quick-nav-pills">
              <button type="button" className="home-nav-chip" onClick={() => scrollToSection(visionMissionRef)}>
                <Sparkles size={14} /> Vision &amp; Mission
              </button>
              <button type="button" className="home-nav-chip" onClick={() => scrollToSection(officialDocRef)}>
                <FileText size={14} /> Official Document
              </button>
              <button type="button" className="home-nav-chip" onClick={() => scrollToSection(galleryRef)}>
                <ImagePlus size={14} /> Spotlight Pictures
              </button>
              <button type="button" className="home-nav-chip" onClick={() => scrollToSection(achievementsRef)}>
                <Award size={14} /> Achievements
              </button>
              <button type="button" className="home-nav-chip" onClick={() => scrollToSection(eventsRef)}>
                <CalendarDays size={14} /> Club Events
              </button>
              <button type="button" className="home-nav-chip" onClick={() => scrollToSection(actionPlanRef)}>
                <Compass size={14} /> Action Plan
              </button>
              <button type="button" className="home-nav-chip" onClick={() => scrollToSection(outcomesRef)}>
                <Target size={14} /> Outcomes
              </button>
            </div>

            {/* Primary MNC CTAs (Duplicate Dashboard Button Removed — Dashboard Lives in Top Navbar) */}
            <div className="home-hero-cta-row">
              <button
                type="button"
                className="btn btn-primary home-cta-primary"
                onClick={() => setView('programs')}
              >
                <CalendarDays size={16} />
                <span>Explore Programs ({totalEventsCount})</span>
                <ArrowRight size={15} />
              </button>

              <button
                type="button"
                className="btn btn-outline home-cta-secondary"
                onClick={() => scrollToSection(officialDocRef)}
              >
                <FileText size={16} />
                <span>Official STIC Document</span>
              </button>
            </div>
          </div>

          {/* Right: Portrait Yearly Timetable Card (Post/Replace/Delete Picture) */}
          <div className="home-hero-right">
            <div className="home-spotlight-card">
              <div className="home-spotlight-topbar">
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <CalendarDays size={14} color="#ea580c" />
                  <span>YEARLY TIMETABLE</span>
                </div>
                <span className="home-live-tag">{heroPicture ? 'POSTED' : 'SCHEDULE'}</span>
              </div>

              <div className="home-spotlight-stage">
                {heroPicture ? (
                  <img
                    src={heroPicture}
                    alt="CSE–STIC Yearly Timetable"
                    className="home-spotlight-img"
                    onClick={() => setLightboxPic({ url: heroPicture, title: 'CSE – STIC Yearly Timetable', caption: 'Srinivasa Ramanujan Institute of Technology' })}
                  />
                ) : (
                  <YearlyTimetablePlaceholder />
                )}
              </div>

              {/* Direct Post / Replace / Delete Controls for Yearly Timetable Picture */}
              <div className="home-spotlight-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={heroBusy}
                  onClick={() => heroFileRef.current?.click()}
                >
                  {heroPicture ? <RefreshCw size={13} /> : <Upload size={13} />}
                  <span>{heroBusy ? 'Uploading...' : heroPicture ? 'Replace Picture' : 'Post Picture'}</span>
                </button>

                {heroPicture && (
                  <>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setLightboxPic({ url: heroPicture, title: 'CSE – STIC Yearly Timetable', caption: 'SRIT CSE–STIC' })}
                    >
                      <Eye size={13} /> View
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={heroBusy}
                      onClick={handleDeleteHeroPicture}
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Telemetry Ribbon inside Hero */}
        <div className="home-telemetry-strip">
          <div className="home-telemetry-item">
            <Users size={16} color="#ea580c" />
            <div>
              <strong>{totalMembersCount}</strong>
              <span>Club Members</span>
            </div>
          </div>
          <div className="home-telemetry-item">
            <Building2 size={16} color="#ea580c" />
            <div>
              <strong>{totalDeptsCount}</strong>
              <span>Technical Wings</span>
            </div>
          </div>
          <div className="home-telemetry-item">
            <CalendarDays size={16} color="#ea580c" />
            <div>
              <strong>{totalEventsCount}</strong>
              <span>Total Programs</span>
            </div>
          </div>
          <div className="home-telemetry-item">
            <CheckCircle2 size={16} color="#ea580c" />
            <div>
              <strong>{completedCount}</strong>
              <span>Completed Events</span>
            </div>
          </div>
          <div className="home-telemetry-item">
            <ShieldCheck size={16} color="#ea580c" />
            <div>
              <strong>100%</strong>
              <span>SDG Aligned</span>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 2. VISION & MISSION SECTION (EQUAL-HEIGHT LIQUID GLASS CARDS)    */}
      {/* ================================================================ */}
      <section ref={visionMissionRef} id="vision-mission" className="home-section" data-testid="vision-mission-section">
        <div className="home-section-header">
          <div>
            <div className="home-section-eyebrow">
              <Compass size={14} /> INSTITUTIONAL CHARTER &amp; PURPOSE
            </div>
            <h2>Vision &amp; Mission</h2>
            <p className="description">Guiding principles steering CSE – STIC toward sustainable innovation and technical leadership at SRIT.</p>
          </div>
          {canManageHomeAdmin && (
            <button type="button" className="btn btn-outline btn-sm" onClick={openVisionMissionModal} data-testid="edit-vision-mission-btn">
              <Edit2 size={14} /> Edit Vision &amp; Mission
            </button>
          )}
        </div>

        <div className="home-vm-grid">
          <div className="home-vm-card is-vision" data-testid="home-vision-card">
            <div className="home-vm-card-head">
              <span className="home-vm-icon is-green">
                <Eye size={22} />
              </span>
              <div>
                <span className="home-vm-eyebrow is-green">LONG-TERM ASPIRATION</span>
                <h3>Our Vision</h3>
              </div>
            </div>
            <p className="vision-description">{visionText}</p>
          </div>

          <div className="home-vm-card is-mission" data-testid="home-mission-card">
            <div className="home-vm-card-head">
              <span className="home-vm-icon is-orange">
                <Target size={22} />
              </span>
              <div>
                <span className="home-vm-eyebrow is-orange">CORE OBJECTIVES</span>
                <h3>Our Mission</h3>
              </div>
            </div>
            <ul className="home-vm-mission-list">
              {missionItems.map((statement, idx) => (
                <li key={`vm-m-${idx}`} className="mission-description">
                  <CheckCircle2 size={16} color="#ea580c" style={{ flexShrink: 0, marginTop: '3px' }} />
                  <span>{statement}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 3. OFFICIAL STIC DOCUMENT VIEWER & ADMIN MANAGEMENT              */}
      {/* ================================================================ */}
      <OfficialDocumentSection
        sectionRef={officialDocRef}
        canManage={canManageHomeAdmin}
        showToast={showToast}
      />

      {/* ================================================================ */}
      {/* 4. SPOTLIGHT PICTURES CAROUSEL (SYNCED WITH PHOTO GALLERY DB)    */}
      {/* ================================================================ */}
      <section ref={galleryRef} className="home-section">
        <div className="home-section-header">
          <div>
            <div className="home-section-eyebrow">
              <ImagePlus size={14} /> Visual Showcase Gallery
            </div>
            <h2>Club Highlights &amp; Showcase Pictures</h2>
            <p>
              Synced live with the club Photo Gallery — swipe, drag, or click any photo for fullscreen view.
            </p>
          </div>
          {canManagePhotos && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openPostGalleryModal(null)}>
              <Plus size={15} /> Post New Picture
            </button>
          )}
        </div>

        {galleryLoading ? (
          <div className="stic-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
            Loading showcase photos...
          </div>
        ) : galleryError ? (
          <div className="stic-card" style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <p style={{ margin: '0 0 12px' }}>{galleryError}</p>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => syncGalleryPhotos(true)}>
              <RefreshCw size={14} /> Retry Loading Gallery
            </button>
          </div>
        ) : galleryPhotos.length === 0 ? (
          canManagePhotos ? (
            <div className="home-empty-dropzone" onClick={() => openPostGalleryModal(null)}>
              <ImagePlus size={34} color="#ea580c" style={{ margin: '0 auto 10px' }} />
              <h4>Post Your First Club Highlight Picture</h4>
              <p>Upload photos to your Photo Gallery to showcase awards, team moments, and events here.</p>
              <button type="button" className="btn btn-primary btn-sm" style={{ marginTop: '12px' }}>
                <Upload size={14} /> Post Picture
              </button>
            </div>
          ) : (
            <div className="stic-card" style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
              No showcase photos available in the Photo Gallery yet.
            </div>
          )
        ) : (
          <ShowcasePhotoCarousel
            photos={galleryPhotos}
            viewMode={viewMode}
            canManage={canManagePhotos}
            paused={Boolean(lightboxPic)}
            onPreview={openCarouselLightbox}
            onReplace={(photo) => openPostGalleryModal(photo)}
            onDelete={(photo) => handleDeleteGalleryPicture(photo)}
            onOpenGallery={() => setView('photos')}
          />
        )}
      </section>

      {/* ================================================================ */}
      {/* 3. ACHIEVEMENTS & MILESTONES BENTO MATRIX                        */}
      {/* ================================================================ */}
      <section ref={achievementsRef} className="home-section">
        <div className="home-section-header">
          <div>
            <div className="home-section-eyebrow">
              <Award size={14} /> MILESTONES &amp; RECOGNITION
            </div>
            <h2>Our Achievements</h2>
            <p>Verified CSE – STIC milestones driving innovation, sustainability, and student leadership at SRIT.</p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => openAchModal(null)}>
            <Plus size={14} /> Add Achievement
          </button>
        </div>

        <div className="home-achievements-grid">
          {achievements.map((ach, idx) => (
            <div key={ach.id || idx} className="home-achievement-card">
              <div className="home-achievement-top">
                <span className="home-metric-pill">{ach.metric || `0${idx + 1}`}</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    type="button"
                    className="btn-icon"
                    title="Edit achievement"
                    onClick={() => openAchModal(ach)}
                    style={{ width: '28px', height: '28px' }}
                  >
                    <Edit2 size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    title="Delete achievement"
                    onClick={() => handleDeleteAchievement(ach.id)}
                    style={{ width: '28px', height: '28px', color: '#fb7185' }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
              <h3>{ach.title}</h3>
              {ach.subtitle && <div className="home-achievement-sub">{ach.subtitle}</div>}
              <p className="achievement-description">{ach.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ================================================================ */}
      {/* 4. STRATEGIC ACTION PLAN (4-PHASE INTERACTIVE AI PIPELINE)       */}
      {/* ================================================================ */}
      <section ref={actionPlanRef} className="home-section">
        <div className="home-section-header">
          <div>
            <div className="home-section-eyebrow">
              <Compass size={14} /> STRATEGIC EXECUTION ROADMAP
            </div>
            <h2>Action Plan &amp; Execution Architecture</h2>
            <p>Structured quarterly workflow turning student ideas into deployed prototypes, hackathons, and research.</p>
          </div>
        </div>

        <div className="home-action-plan-shell">
          <div className="home-phase-tabs">
            {actionPlan.map((phase, idx) => (
              <button
                key={phase.id || idx}
                type="button"
                className={`home-phase-tab ${activePhaseIdx === idx ? 'active' : ''}`}
                onClick={() => setActivePhaseIdx(idx)}
              >
                <span className="home-phase-num">{phase.phase || `PHASE 0${idx + 1}`}</span>
                <span className="home-phase-name">{phase.title}</span>
              </button>
            ))}
          </div>

          {activePhase && (
            <div key={activePhase.id || activePhaseIdx} className="home-phase-detail-panel">
              <div className="home-phase-detail-head">
                <div>
                  <span className="home-metric-pill">{activePhase.timeline}</span>
                  <h3>{activePhase.title}</h3>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Lead Owner: <strong style={{ color: 'var(--text-main)' }}>{activePhase.wing}</strong>
                  </div>
                </div>
                <span className={`badge ${STATUS_BADGE_CLASS[activePhase.status] || 'badge-info'}`}>
                  {activePhase.status || 'Active'}
                </span>
              </div>

              <div className="home-phase-deliverables">
                {(activePhase.items || []).map((line, lIdx) => (
                  <div key={lIdx} className="home-deliverable-row">
                    <CheckCircle2 size={17} color="#ea580c" style={{ flexShrink: 0, marginTop: '2px' }} />
                    <span>{line}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ================================================================ */}
      {/* 5. MEASURABLE OUTCOMES & SDG IMPACT VECTORS                      */}
      {/* ================================================================ */}
      <section ref={outcomesRef} className="home-section">
        <div className="home-section-header">
          <div>
            <div className="home-section-eyebrow">
              <Target size={14} /> IMPACT METRICS &amp; KPI MATRIX
            </div>
            <h2>Our Club Outcomes</h2>
            <p>Quantifiable academic, technical, sustainability, and governance outcomes delivered across SRIT CSE.</p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => openOutcomeModal(null)}>
            <Plus size={14} /> Add Outcome
          </button>
        </div>

        <div className="home-outcomes-grid">
          {outcomes.map((out, idx) => (
            <div key={out.id || idx} className="home-outcome-card">
              <div className="home-outcome-head">
                <OutcomeRing score={out.score} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <span className="home-kpi-chip">{out.kpi || 'SDG Impact'}</span>
                    <button
                      type="button"
                      className="btn-icon"
                      title="Edit outcome"
                      onClick={() => openOutcomeModal(out)}
                      style={{ width: '26px', height: '26px' }}
                    >
                      <Edit2 size={12} />
                    </button>
                  </div>
                  <h4>{out.label}</h4>
                </div>
              </div>
              <p className="card-description">{out.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ================================================================ */}
      {/* 6. LIVE EVENTS & PROGRAMS SHOWCASE                               */}
      {/* ================================================================ */}
      <section ref={eventsRef} className="home-section">
        <div className="home-section-header">
          <div>
            <div className="home-section-eyebrow">
              <Sparkles size={14} /> SYNCED WITH PROGRAMS &amp; EVENTS
            </div>
            <h2>Our Flagship Events &amp; Programs</h2>
            <p>Click any event card below to inspect photos, videos, coordinators, documents, and budget.</p>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            {['ALL', 'COMPLETED', 'UPCOMING', 'PLANNED'].map((f) => (
              <button
                key={f}
                type="button"
                className={`tab-btn ${eventFilter === f ? 'active' : ''}`}
                style={{ padding: '6px 12px', fontSize: '0.76rem' }}
                onClick={() => setEventFilter(f)}
              >
                {f === 'ALL' ? `All (${livePrograms.length})` : f}
              </button>
            ))}
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setView('programs')}>
              Manage All <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {filteredPrograms.length === 0 ? (
          <div className="stic-card" style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
            No programs match this filter yet.
          </div>
        ) : (
          <div className="home-events-grid">
            {filteredPrograms.slice(0, 6).map((prog) => (
              <div
                key={prog.id}
                className="home-event-card"
                onClick={() => {
                  setSelectedProgramId(prog.id);
                  setView('program-detail');
                }}
              >
                <div className="home-event-card-top">
                  <span className="home-metric-pill">{prog.program_code || `STIC-${prog.id}`}</span>
                  <span className={`badge ${STATUS_BADGE_CLASS[prog.status] || 'badge-info'}`}>
                    {prog.status || 'Planned'}
                  </span>
                </div>
                <h3>{prog.name}</h3>
                <p className="event-description">{prog.description || 'Technical & sustainability initiative organized by CSE – STIC at SRIT.'}</p>
                <div className="home-event-meta">
                  <span><CalendarDays size={13} /> {prog.program_date || prog.event_date || 'Scheduled'}</span>
                  <span><MapPin size={13} /> {prog.venue || 'SRIT Campus'}</span>
                </div>
                <div className="home-event-footer">
                  <span>{prog.coordinator_count || 0} Coordinators · {prog.photo_count || 0} Photos</span>
                  <span style={{ color: '#ea580c', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    Open Hub <ChevronRight size={14} />
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ================================================================ */}
      {/* 7. BOTTOM EXECUTIVE HANDOFF CTA                                  */}
      {/* ================================================================ */}
      <section className="home-bottom-handoff">
        <div>
          <h3>Ready for Operational &amp; Analytics Control?</h3>
          <p>Switch to the Executive Dashboard for live charts, financial ledgers, Stic AI alignment auditor, and member management.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setView('dashboard')}>
          <LayoutDashboard size={17} />
          <span>Proceed to Executive Dashboard</span>
          <ArrowRight size={16} />
        </button>
      </section>

      {/* ================================================================ */}
      {/* MODALS: POST/REPLACE PICTURE, LIGHTBOX, EDIT ACHIEVEMENT/OUTCOME */}
      {/* ================================================================ */}
      {isPostPicOpen && (
        <div className="modal-overlay" onClick={() => !picSaving && setIsPostPicOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingPicItem ? 'Replace or Edit Photo' : 'Upload Photo to Showcase Gallery'}</h3>
              <button className="btn-icon" onClick={() => !picSaving && setIsPostPicOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveGalleryPicture}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="form-group">
                  <label className="form-label">Select Program (Optional)</label>
                  <select
                    className="form-control"
                    value={picForm.program_id}
                    disabled={picSaving}
                    onChange={(e) => setPicForm({ ...picForm, program_id: e.target.value })}
                  >
                    <option value="">General STIC Club Archive</option>
                    {(allPrograms || []).map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.program_code})</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Picture File {editingPicItem ? '(Optional: choose file to replace)' : '*'}</label>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                    className="form-control"
                    disabled={picSaving}
                    onChange={handleGalleryFileSelect}
                  />
                </div>

                {picForm.previewUrl && (
                  <div style={{ borderRadius: '10px', overflow: 'hidden', border: '1px solid var(--border-subtle)', background: 'var(--bg-main)', padding: '6px', textAlign: 'center' }}>
                    <img src={picForm.previewUrl} alt="Preview" style={{ maxWidth: '100%', maxHeight: '190px', objectFit: 'contain', display: 'block', margin: '0 auto', borderRadius: '6px' }} />
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Title / Caption (Optional)</label>
                  <input
                    type="text"
                    className="form-control"
                    disabled={picSaving}
                    placeholder="e.g. EcoTech Hackathon Winners 2026"
                    value={picForm.caption}
                    onChange={(e) => setPicForm({ ...picForm, caption: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" disabled={picSaving} onClick={() => setIsPostPicOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={picSaving}>
                  {picSaving ? 'Saving...' : editingPicItem ? 'Save Changes' : 'Upload to Gallery'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {lightboxPic && (() => {
        const currentLbIdx = lightboxPic.photoId
          ? galleryPhotos.findIndex((p) => p.id === lightboxPic.photoId)
          : -1;
        const hasGalleryNav = currentLbIdx !== -1 && galleryPhotos.length > 1;
        const navigateLightbox = (delta) => {
          if (!hasGalleryNav) return;
          const nextIdx = (currentLbIdx + delta + galleryPhotos.length) % galleryPhotos.length;
          openCarouselLightbox(galleryPhotos[nextIdx]);
        };

        return (
          <div
            className="modal-overlay showcase-fullscreen-overlay"
            onClick={() => setLightboxPic(null)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setLightboxPic(null);
              if (e.key === 'ArrowLeft') navigateLightbox(-1);
              if (e.key === 'ArrowRight') navigateLightbox(1);
            }}
            tabIndex={0}
          >
            <div className="showcase-fullscreen-dialog" onClick={(e) => e.stopPropagation()}>
              <div className="showcase-fullscreen-header">
                <div style={{ minWidth: 0 }}>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)' }}>
                    {lightboxPic.title || 'Home Showcase Picture'}
                  </h3>
                  {lightboxPic.caption && (
                    <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {lightboxPic.caption}
                    </p>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                  {hasGalleryNav && (
                    <span className="showcase-counter-pill tabular-nums">
                      {String(currentLbIdx + 1).padStart(2, '0')} / {String(galleryPhotos.length).padStart(2, '0')}
                    </span>
                  )}
                  <a
                    href={lightboxPic.url}
                    download
                    className="btn btn-outline btn-sm"
                    title="Download original picture"
                  >
                    <Download size={14} /> Download
                  </a>
                  <button type="button" className="btn-icon" onClick={() => setLightboxPic(null)} aria-label="Close fullscreen preview">
                    <X size={16} />
                  </button>
                </div>
              </div>

              <div className="showcase-fullscreen-stage">
                {hasGalleryNav && (
                  <button
                    type="button"
                    className="showcase-carousel-arrow prev"
                    onClick={() => navigateLightbox(-1)}
                    aria-label="Previous photo"
                  >
                    <ChevronLeft size={22} />
                  </button>
                )}

                <img
                  src={lightboxPic.url}
                  alt={lightboxPic.title || 'STIC Showcase Photo'}
                  className="showcase-fullscreen-img"
                />

                {hasGalleryNav && (
                  <button
                    type="button"
                    className="showcase-carousel-arrow next"
                    onClick={() => navigateLightbox(1)}
                    aria-label="Next photo"
                  >
                    <ChevronRight size={22} />
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {isVmModalOpen && (
        <div className="modal-overlay" onClick={() => setIsVmModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '580px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Edit Official Vision &amp; Mission</h3>
              <button className="btn-icon" onClick={() => setIsVmModalOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveVisionMission}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="form-group">
                  <label className="form-label">Vision Statement *</label>
                  <textarea
                    rows={4}
                    required
                    className="form-textarea"
                    value={vmForm.vision}
                    onChange={(e) => setVmForm({ ...vmForm, vision: e.target.value })}
                    data-testid="edit-vision-textarea"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Mission Statements (One per line) *</label>
                  <textarea
                    rows={5}
                    required
                    className="form-textarea"
                    value={vmForm.missionText}
                    onChange={(e) => setVmForm({ ...vmForm, missionText: e.target.value })}
                    data-testid="edit-mission-textarea"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsVmModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={savingContent} data-testid="save-vision-mission-btn">
                  {savingContent ? 'Saving...' : 'Save Vision & Mission'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isAchModalOpen && (
        <div className="modal-overlay" onClick={() => setIsAchModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingAch ? 'Edit Achievement' : 'Add Achievement'}</h3>
              <button className="btn-icon" onClick={() => setIsAchModalOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveAchievement}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="form-group">
                  <label className="form-label">Badge / Metric *</label>
                  <input type="text" required className="form-control" value={achForm.metric} onChange={(e) => setAchForm({ ...achForm, metric: e.target.value })} placeholder="e.g. 1st Prize / UN SDG Aligned" />
                </div>
                <div className="form-group">
                  <label className="form-label">Achievement Title *</label>
                  <input type="text" required className="form-control" value={achForm.title} onChange={(e) => setAchForm({ ...achForm, title: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Subtitle</label>
                  <input type="text" className="form-control" value={achForm.subtitle} onChange={(e) => setAchForm({ ...achForm, subtitle: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Description</label>
                  <textarea rows={3} className="form-textarea" value={achForm.description} onChange={(e) => setAchForm({ ...achForm, description: e.target.value })} />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsAchModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={savingContent}>Save Achievement</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isOutcomeModalOpen && (
        <div className="modal-overlay" onClick={() => setIsOutcomeModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingOutcome ? 'Edit Club Outcome' : 'Add Club Outcome'}</h3>
              <button className="btn-icon" onClick={() => setIsOutcomeModalOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveOutcome}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="form-group">
                  <label className="form-label">Outcome Title *</label>
                  <input type="text" required className="form-control" value={outcomeForm.label} onChange={(e) => setOutcomeForm({ ...outcomeForm, label: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Achievement Score (0-100%)</label>
                  <input type="number" min="0" max="100" className="form-control" value={outcomeForm.score} onChange={(e) => setOutcomeForm({ ...outcomeForm, score: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">KPI Tag</label>
                  <input type="text" className="form-control" value={outcomeForm.kpi} onChange={(e) => setOutcomeForm({ ...outcomeForm, kpi: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Details</label>
                  <textarea rows={3} className="form-textarea" value={outcomeForm.detail} onChange={(e) => setOutcomeForm({ ...outcomeForm, detail: e.target.value })} />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsOutcomeModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={savingContent}>Save Outcome</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
