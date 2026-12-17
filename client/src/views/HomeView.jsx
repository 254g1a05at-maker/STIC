import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  ArrowRight,
  CalendarDays,
  Award,
  Target,
  Compass,
  Cpu,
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
  Clock,
  MapPin,
  ChevronRight,
  ShieldCheck
} from 'lucide-react';
import { api } from '../api';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const SHORT_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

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

function NeuralOrbGraphic() {
  return (
    <div className="home-neural-graphic" aria-hidden="true">
      <svg viewBox="0 0 260 260" width="220" height="220" className="home-neural-svg">
        <defs>
          <radialGradient id="sticCoreGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fb923c" stopOpacity="0.45" />
            <stop offset="60%" stopColor="#ea580c" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#ea580c" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="130" cy="130" r="118" fill="url(#sticCoreGlow)" />
        <circle cx="130" cy="130" r="102" fill="none" stroke="rgba(234, 88, 12, 0.35)" strokeWidth="1.2" strokeDasharray="6 6" className="home-orbit-slow" />
        <circle cx="130" cy="130" r="76" fill="none" stroke="rgba(249, 115, 22, 0.5)" strokeWidth="1.5" strokeDasharray="18 8" className="home-orbit-reverse" />
        <circle cx="130" cy="130" r="48" fill="none" stroke="#ea580c" strokeWidth="2" opacity="0.8" />
        <circle cx="130" cy="28" r="5" fill="#fb923c" />
        <circle cx="206" cy="130" r="4.5" fill="#ea580c" />
        <circle cx="54" cy="130" r="4.5" fill="#fdba74" />
        <circle cx="130" cy="232" r="5" fill="#ea580c" />
      </svg>
      <div className="home-neural-center-emblem">
        <img src="/stic_logo.png" alt="CSE – STIC" />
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
  showToast
}) {
  const [loading, setLoading] = useState(true);
  const [heroPicture, setHeroPicture] = useState(null);
  const [gallery, setGallery] = useState([]);
  const [achievements, setAchievements] = useState([]);
  const [actionPlan, setActionPlan] = useState([]);
  const [outcomes, setOutcomes] = useState([]);
  const [yearlyTimetable, setYearlyTimetable] = useState([]);

  const [activePhaseIdx, setActivePhaseIdx] = useState(0);
  const [eventFilter, setEventFilter] = useState('ALL');
  const [quarterFilter, setQuarterFilter] = useState('ALL');

  // Picture upload/replace/lightbox state
  const [heroBusy, setHeroBusy] = useState(false);
  const [isPostPicOpen, setIsPostPicOpen] = useState(false);
  const [editingPicItem, setEditingPicItem] = useState(null);
  const [picForm, setPicForm] = useState({ title: '', caption: '', tag: 'Featured', file: null, previewUrl: '' });
  const [picSaving, setPicSaving] = useState(false);
  const [lightboxPic, setLightboxPic] = useState(null);

  // Content editors (Achievements, Timetable, Action Plan, Outcomes)
  const [isAchModalOpen, setIsAchModalOpen] = useState(false);
  const [editingAch, setEditingAch] = useState(null);
  const [achForm, setAchForm] = useState({ metric: '', title: '', subtitle: '', description: '' });

  const [isTimetableModalOpen, setIsTimetableModalOpen] = useState(false);
  const [editingTt, setEditingTt] = useState(null);
  const [ttForm, setTtForm] = useState({
    month: 1,
    date_label: '',
    title: '',
    wing: 'Technical Wing',
    category: 'Workshop',
    status: 'Scheduled'
  });

  const [isOutcomeModalOpen, setIsOutcomeModalOpen] = useState(false);
  const [editingOutcome, setEditingOutcome] = useState(null);
  const [outcomeForm, setOutcomeForm] = useState({ label: '', score: 90, kpi: '', detail: '' });

  const [savingContent, setSavingContent] = useState(false);

  const heroFileRef = useRef(null);
  const achievementsRef = useRef(null);
  const eventsRef = useRef(null);
  const actionPlanRef = useRef(null);
  const outcomesRef = useRef(null);
  const timetableRef = useRef(null);
  const galleryRef = useRef(null);

  useEffect(() => {
    loadShowcase();
  }, []);

  const loadShowcase = async () => {
    try {
      setLoading(true);
      const res = await api.getHomeShowcase();
      const d = res?.data || {};
      setHeroPicture(d.home_hero_picture || null);
      setGallery(Array.isArray(d.home_gallery) ? d.home_gallery : []);
      setAchievements(Array.isArray(d.achievements) ? d.achievements : []);
      setActionPlan(Array.isArray(d.action_plan) ? d.action_plan : []);
      setOutcomes(Array.isArray(d.outcomes) ? d.outcomes : []);
      setYearlyTimetable(Array.isArray(d.yearly_timetable) ? d.yearly_timetable : []);
    } catch (err) {
      if (showToast) showToast('error', 'Home Showcase Error', err.message || 'Could not load Home Showcase.');
    } finally {
      setLoading(false);
    }
  };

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

  // Gallery Picture Post / Replace / Delete
  const openPostGalleryModal = (item = null) => {
    if (item) {
      setEditingPicItem(item);
      setPicForm({
        title: item.title || '',
        caption: item.caption || '',
        tag: item.tag || 'Featured',
        file: null,
        previewUrl: item.url
      });
    } else {
      setEditingPicItem(null);
      setPicForm({ title: '', caption: '', tag: 'Featured', file: null, previewUrl: '' });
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
      previewUrl: url,
      title: prev.title || f.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ')
    }));
  };

  const handleSaveGalleryPicture = async (e) => {
    e.preventDefault();
    if (!editingPicItem && !picForm.file) {
      showToast('error', 'Picture Required', 'Please select a picture file to post.');
      return;
    }

    try {
      setPicSaving(true);
      const fd = new FormData();
      if (picForm.file) fd.append('picture', picForm.file);
      fd.append('title', picForm.title.trim() || 'CSE–STIC Spotlight');
      fd.append('caption', picForm.caption.trim());
      fd.append('tag', picForm.tag.trim() || 'Featured');

      if (editingPicItem) {
        const res = await api.replaceHomeGalleryPicture(editingPicItem.id, fd);
        setGallery(res.gallery || []);
        showToast('success', 'Picture Replaced', 'Showcase picture updated on Home page.');
      } else {
        const res = await api.addHomeGalleryPicture(fd);
        setGallery(res.gallery || []);
        showToast('success', 'Picture Posted', 'New picture added to Home page showcase.');
      }
      setIsPostPicOpen(false);
    } catch (err) {
      showToast('error', 'Save Failed', err.message || 'Could not save picture.');
    } finally {
      setPicSaving(false);
    }
  };

  const handleDeleteGalleryPicture = async (item) => {
    if (!window.confirm(`Delete "${item.title}" from the Home showcase?`)) return;
    try {
      const res = await api.deleteHomeGalleryPicture(item.id);
      setGallery(res.gallery || []);
      showToast('success', 'Picture Deleted', 'Removed from Home showcase.');
    } catch (err) {
      showToast('error', 'Delete Failed', err.message || 'Could not delete picture.');
    }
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

  // Yearly Timetable CRUD
  const openTimetableModal = (entry = null, defaultMonth = 1) => {
    if (entry) {
      setEditingTt(entry);
      setTtForm({
        month: Number(entry.month) || 1,
        date_label: entry.date_label || '',
        title: entry.title || '',
        wing: entry.wing || 'Technical Wing',
        category: entry.category || 'Workshop',
        status: entry.status || 'Scheduled'
      });
    } else {
      setEditingTt(null);
      setTtForm({
        month: defaultMonth,
        date_label: `Week 2 · ${SHORT_MONTHS[defaultMonth - 1]}`,
        title: '',
        wing: 'Technical Wing',
        category: 'Workshop',
        status: 'Scheduled'
      });
    }
    setIsTimetableModalOpen(true);
  };

  const handleSaveTimetableEntry = async (e) => {
    e.preventDefault();
    if (!ttForm.title.trim()) return;
    const cleanEntry = {
      id: editingTt ? editingTt.id : `tt-${Date.now()}`,
      month: Number(ttForm.month) || 1,
      date_label: ttForm.date_label.trim() || SHORT_MONTHS[(Number(ttForm.month) || 1) - 1],
      title: ttForm.title.trim(),
      wing: ttForm.wing.trim() || 'CSE–STIC',
      category: ttForm.category.trim() || 'Event',
      status: ttForm.status || 'Scheduled'
    };
    const next = editingTt
      ? yearlyTimetable.map((t) => (t.id === editingTt.id ? cleanEntry : t))
      : [...yearlyTimetable, cleanEntry];
    setYearlyTimetable(next);
    setIsTimetableModalOpen(false);
    await persistContent({ yearly_timetable: next }, editingTt ? 'Schedule Updated' : 'Event Scheduled');
  };

  const handleDeleteTimetableEntry = async (id) => {
    if (!window.confirm('Remove this scheduled item from the yearly timetable?')) return;
    const next = yearlyTimetable.filter((t) => t.id !== id);
    setYearlyTimetable(next);
    await persistContent({ yearly_timetable: next }, 'Schedule Entry Deleted');
  };

  // Live merged events
  const livePrograms = (allPrograms && allPrograms.length > 0 ? allPrograms : stats?.recentPrograms) || [];
  const filteredPrograms = livePrograms.filter((p) =>
    eventFilter === 'ALL' ? true : (p.status || 'Planned').toUpperCase() === eventFilter
  );

  // Quarter month filtering
  const quarterMonths =
    quarterFilter === 'Q1' ? [1, 2, 3]
      : quarterFilter === 'Q2' ? [4, 5, 6]
      : quarterFilter === 'Q3' ? [7, 8, 9]
      : quarterFilter === 'Q4' ? [10, 11, 12]
      : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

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
      {/* 1. MNC AI COMMAND HERO (INSTITUTION + CLUB IDENTITY + SPOTLIGHT) */}
      {/* ================================================================ */}
      <section className="home-hero-shell">
        <div className="home-hero-grid-bg" aria-hidden="true" />

        <div className="home-hero-content">
          {/* Left Narrative & AI Navigation Matrix */}
          <div className="home-hero-left">
            <div className="home-college-pill">
              <img src="/srit_wing_graphic_dark.png" alt="SRIT" className="home-college-wing-dark" />
              <img src="/srit_wing_graphic_light.png" alt="SRIT" className="home-college-wing-light" />
              <span>SRINIVASA RAMANUJAN INSTITUTE OF TECHNOLOGY (AUTONOMOUS) · ANANTAPUR</span>
            </div>

            <div className="home-ai-status-line">
              <span className="home-pulse-dot" />
              <span>CSE – STIC NEURAL ENTERPRISE HUB · INNOVATE • SUSTAIN • IMPACT</span>
            </div>

            <h1 className="home-hero-title">
              Sustainable Technology &amp;{' '}
              <span className="home-hero-title-accent">Innovation Club</span>
            </h1>

            <p className="home-hero-subtitle">
              Department of Computer Science &amp; Engineering · Official Executive Showcase,
              Achievements Matrix, Strategic Action Plan, Measurable SDG Outcomes, and Annual Timetable.
            </p>

            {/* Quick Section Jump Pills (AI Console Style) */}
            <div className="home-quick-nav-pills">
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
              <button type="button" className="home-nav-chip" onClick={() => scrollToSection(timetableRef)}>
                <Clock size={14} /> Yearly Timetable
              </button>
            </div>

            {/* Primary MNC CTAs */}
            <div className="home-hero-cta-row">
              <button
                type="button"
                className="btn btn-primary home-cta-primary"
                onClick={() => setView('dashboard')}
              >
                <LayoutDashboard size={17} />
                <span>Open Executive Dashboard</span>
                <ArrowRight size={16} />
              </button>

              <button
                type="button"
                className="btn btn-outline home-cta-secondary"
                onClick={() => setView('programs')}
              >
                <CalendarDays size={16} />
                <span>Explore Programs ({totalEventsCount})</span>
              </button>
            </div>
          </div>

          {/* Right: Spotlight Picture Frame OR Animated Neural Orb + Post/Replace/Delete */}
          <div className="home-hero-right">
            <div className="home-spotlight-card">
              <div className="home-spotlight-topbar">
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <Cpu size={14} color="#ea580c" />
                  <span>{heroPicture ? 'CLUB SPOTLIGHT VISUAL' : 'STIC AI CORE VISUALIZER'}</span>
                </div>
                <span className="home-live-tag">{heroPicture ? 'MEDIA ACTIVE' : 'LIVE TELEMETRY'}</span>
              </div>

              <div className="home-spotlight-stage">
                {heroPicture ? (
                  <img
                    src={heroPicture}
                    alt="CSE–STIC Spotlight"
                    className="home-spotlight-img"
                    onClick={() => setLightboxPic({ url: heroPicture, title: 'CSE – STIC Spotlight Picture', caption: 'Srinivasa Ramanujan Institute of Technology' })}
                  />
                ) : (
                  <NeuralOrbGraphic />
                )}
              </div>

              {/* Direct Post / Replace / Delete Controls on the Home Spotlight Picture */}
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
                      onClick={() => setLightboxPic({ url: heroPicture, title: 'CSE – STIC Spotlight Picture', caption: 'SRIT CSE–STIC' })}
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
      {/* 2. SPOTLIGHT PICTURES SHOWCASE (POST, REPLACE & DELETE ANYTIME)  */}
      {/* ================================================================ */}
      <section ref={galleryRef} className="home-section">
        <div className="home-section-header">
          <div>
            <div className="home-section-eyebrow">
              <ImagePlus size={14} /> VISUAL SHOWCASE GALLERY
            </div>
            <h2>Club Highlights &amp; Showcase Pictures</h2>
            <p>Post event highlights, awards, group portraits, or banners here—replace or delete any picture anytime.</p>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openPostGalleryModal(null)}>
            <Plus size={15} /> Post New Picture
          </button>
        </div>

        {loading ? (
          <div className="stic-card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
            Loading showcase...
          </div>
        ) : gallery.length === 0 ? (
          <div className="home-empty-dropzone" onClick={() => openPostGalleryModal(null)}>
            <ImagePlus size={34} color="#ea580c" style={{ margin: '0 auto 10px' }} />
            <h4>Post Your First Club Highlight Picture</h4>
            <p>Showcase awards, team moments, hackathons, or SRIT CSE–STIC banners directly on your Home Page.</p>
            <button type="button" className="btn btn-primary btn-sm" style={{ marginTop: '12px' }}>
              <Upload size={14} /> Post Picture
            </button>
          </div>
        ) : (
          <div className="home-gallery-grid">
            {gallery.map((item) => (
              <article key={item.id} className="home-gallery-card">
                <div className="home-gallery-img-wrap" onClick={() => setLightboxPic(item)}>
                  <img src={item.url} alt={item.title} />
                  <span className="home-gallery-tag">{item.tag || 'Featured'}</span>
                </div>
                <div className="home-gallery-body">
                  <h4>{item.title}</h4>
                  {item.caption && <p>{item.caption}</p>}
                  <div className="home-gallery-actions">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => openPostGalleryModal(item)}
                    >
                      <RefreshCw size={13} /> Replace
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDeleteGalleryPicture(item)}
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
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
              <p>{ach.description}</p>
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
              <p>{out.detail}</p>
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
                <p>{prog.description || 'Technical & sustainability initiative organized by CSE – STIC at SRIT.'}</p>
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
      {/* 7. YEARLY TIMETABLE / ANNUAL SCHEDULE OF EVENTS (12 MONTHS)      */}
      {/* ================================================================ */}
      <section ref={timetableRef} className="home-section">
        <div className="home-section-header">
          <div>
            <div className="home-section-eyebrow">
              <Clock size={14} /> ANNUAL ACADEMIC CALENDAR
            </div>
            <h2>Yearly Timetable &amp; Schedule of Events</h2>
            <p>Full 12-month execution roadmap combining annual planned milestones and live scheduled Programs.</p>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            {['ALL', 'Q1', 'Q2', 'Q3', 'Q4'].map((q) => (
              <button
                key={q}
                type="button"
                className={`tab-btn ${quarterFilter === q ? 'active' : ''}`}
                style={{ padding: '6px 12px', fontSize: '0.76rem' }}
                onClick={() => setQuarterFilter(q)}
              >
                {q === 'ALL' ? 'Full Year (12M)' : q}
              </button>
            ))}
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openTimetableModal(null, 1)}>
              <Plus size={14} /> Add Schedule Item
            </button>
          </div>
        </div>

        <div className="home-timetable-grid">
          {quarterMonths.map((monthNum) => {
            const customItems = yearlyTimetable.filter((t) => Number(t.month) === monthNum);
            const liveMonthPrograms = livePrograms.filter((p) => {
              const dt = String(p.program_date || p.event_date || '');
              const mMatch = dt.match(/^\d{4}-(\d{2})/);
              return mMatch && Number(mMatch[1]) === monthNum;
            });

            return (
              <div key={monthNum} className="home-month-card">
                <div className="home-month-head">
                  <div>
                    <span className="home-month-code">{SHORT_MONTHS[monthNum - 1]}</span>
                    <h4>{MONTH_NAMES[monthNum - 1]}</h4>
                  </div>
                  <button
                    type="button"
                    className="btn-icon"
                    title={`Add event to ${MONTH_NAMES[monthNum - 1]}`}
                    onClick={() => openTimetableModal(null, monthNum)}
                    style={{ width: '28px', height: '28px' }}
                  >
                    <Plus size={14} />
                  </button>
                </div>

                <div className="home-month-items">
                  {liveMonthPrograms.map((lp) => (
                    <div
                      key={`live-${lp.id}`}
                      className="home-tt-item is-live"
                      onClick={() => {
                        setSelectedProgramId(lp.id);
                        setView('program-detail');
                      }}
                    >
                      <div className="home-tt-top">
                        <span className="home-tt-date">{lp.program_date || lp.event_date}</span>
                        <span className={`badge ${STATUS_BADGE_CLASS[lp.status] || 'badge-info'}`} style={{ fontSize: '0.64rem', padding: '2px 7px' }}>
                          {lp.status || 'Live'}
                        </span>
                      </div>
                      <div className="home-tt-title">{lp.name}</div>
                      <div className="home-tt-sub">{lp.venue || 'SRIT Campus'} · Synced Event</div>
                    </div>
                  ))}

                  {customItems.map((item) => (
                    <div key={item.id} className="home-tt-item">
                      <div className="home-tt-top">
                        <span className="home-tt-date">{item.date_label}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span className={`badge ${STATUS_BADGE_CLASS[item.status] || 'badge-secondary'}`} style={{ fontSize: '0.64rem', padding: '2px 7px' }}>
                            {item.status}
                          </span>
                          <button
                            type="button"
                            className="btn-icon"
                            title="Edit schedule item"
                            onClick={() => openTimetableModal(item)}
                            style={{ width: '22px', height: '22px' }}
                          >
                            <Edit2 size={11} />
                          </button>
                          <button
                            type="button"
                            className="btn-icon"
                            title="Delete schedule item"
                            onClick={() => handleDeleteTimetableEntry(item.id)}
                            style={{ width: '22px', height: '22px', color: '#fb7185' }}
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                      <div className="home-tt-title">{item.title}</div>
                      <div className="home-tt-sub">{item.wing} · {item.category}</div>
                    </div>
                  ))}

                  {liveMonthPrograms.length === 0 && customItems.length === 0 && (
                    <div className="home-month-empty">No events scheduled yet</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ================================================================ */}
      {/* 8. BOTTOM EXECUTIVE HANDOFF CTA                                  */}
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
      {/* MODALS: POST/REPLACE PICTURE, LIGHTBOX, EDIT ACHIEVEMENT/OUTCOME/TIMETABLE */}
      {/* ================================================================ */}
      {isPostPicOpen && (
        <div className="modal-overlay" onClick={() => !picSaving && setIsPostPicOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingPicItem ? 'Replace Showcase Picture' : 'Post Showcase Picture'}</h3>
              <button className="btn-icon" onClick={() => !picSaving && setIsPostPicOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveGalleryPicture}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div className="form-group">
                  <label className="form-label">Picture File {editingPicItem ? '(Choose new file to replace image)' : '*'}</label>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                    className="form-control"
                    onChange={handleGalleryFileSelect}
                  />
                </div>

                {picForm.previewUrl && (
                  <div style={{ borderRadius: '10px', overflow: 'hidden', border: '1.5px solid #ea580c', maxHeight: '190px' }}>
                    <img src={picForm.previewUrl} alt="Preview" style={{ width: '100%', height: '180px', objectFit: 'cover', display: 'block' }} />
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Title *</label>
                  <input
                    type="text"
                    required
                    className="form-control"
                    placeholder="e.g. EcoTech Hackathon Winners 2026"
                    value={picForm.title}
                    onChange={(e) => setPicForm({ ...picForm, title: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Category Tag</label>
                  <select
                    className="form-control"
                    value={picForm.tag}
                    onChange={(e) => setPicForm({ ...picForm, tag: e.target.value })}
                  >
                    <option value="Featured">Featured</option>
                    <option value="Achievement">Achievement</option>
                    <option value="Event Highlight">Event Highlight</option>
                    <option value="Team Showcase">Team Showcase</option>
                    <option value="Innovation">Innovation</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Caption (Optional)</label>
                  <textarea
                    rows={2}
                    className="form-textarea"
                    placeholder="Short description of this picture..."
                    value={picForm.caption}
                    onChange={(e) => setPicForm({ ...picForm, caption: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" disabled={picSaving} onClick={() => setIsPostPicOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={picSaving}>
                  {picSaving ? 'Saving...' : editingPicItem ? 'Replace / Save Picture' : 'Post Picture'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {lightboxPic && (
        <div className="modal-overlay" onClick={() => setLightboxPic(null)}>
          <div className="modal-card modal-lg" style={{ maxWidth: '780px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{lightboxPic.title || 'Home Showcase Picture'}</h3>
              <button className="btn-icon" onClick={() => setLightboxPic(null)}><X size={16} /></button>
            </div>
            <div className="modal-body" style={{ textAlign: 'center' }}>
              <img
                src={lightboxPic.url}
                alt={lightboxPic.title}
                style={{ maxWidth: '100%', maxHeight: '68vh', borderRadius: '12px', border: '1.5px solid #ea580c' }}
              />
              {lightboxPic.caption && (
                <p style={{ marginTop: '12px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>{lightboxPic.caption}</p>
              )}
            </div>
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

      {isTimetableModalOpen && (
        <div className="modal-overlay" onClick={() => setIsTimetableModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingTt ? 'Edit Yearly Schedule Event' : 'Add Yearly Schedule Event'}</h3>
              <button className="btn-icon" onClick={() => setIsTimetableModalOpen(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveTimetableEntry}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: '10px' }}>
                  <div className="form-group">
                    <label className="form-label">Month *</label>
                    <select className="form-control" value={ttForm.month} onChange={(e) => setTtForm({ ...ttForm, month: Number(e.target.value) })}>
                      {MONTH_NAMES.map((m, idx) => (
                        <option key={m} value={idx + 1}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Date / Week Label</label>
                    <input type="text" className="form-control" value={ttForm.date_label} onChange={(e) => setTtForm({ ...ttForm, date_label: e.target.value })} placeholder="e.g. Week 2 · Sep" />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Event / Milestone Title *</label>
                  <input type="text" required className="form-control" value={ttForm.title} onChange={(e) => setTtForm({ ...ttForm, title: e.target.value })} placeholder="e.g. SRIT EcoTech 24-Hr Hackathon" />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: '10px' }}>
                  <div className="form-group">
                    <label className="form-label">Wing / Lead</label>
                    <input type="text" className="form-control" value={ttForm.wing} onChange={(e) => setTtForm({ ...ttForm, wing: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Category</label>
                    <input type="text" className="form-control" value={ttForm.category} onChange={(e) => setTtForm({ ...ttForm, category: e.target.value })} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Status</label>
                  <select className="form-control" value={ttForm.status} onChange={(e) => setTtForm({ ...ttForm, status: e.target.value })}>
                    <option value="Planned">Planned</option>
                    <option value="Scheduled">Scheduled</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsTimetableModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={savingContent}>Save Schedule</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
