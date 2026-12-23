import React, { useState, useEffect, Suspense, lazy } from 'react';
import { authState, api } from './api';
import { Monitor, Smartphone, Lock } from 'lucide-react';
import Sidebar from './components/Sidebar';
import TopHeader from './components/TopHeader';
import MobileBottomNav from './components/MobileBottomNav';
import Toast from './components/Toast';
import SiteFooter from './components/SiteFooter';
import SticAiBot from './components/SticAiBot';
import LiquidGlassBackdrop from './components/LiquidGlassBackdrop';

import LoginView from './views/LoginView';

const ClubAnimationStudio = lazy(() => import('./components/ClubAnimationStudio'));
const HodWelcomeTransition = lazy(() => import('./components/HodWelcomeTransition'));
const HomeView = lazy(() => import('./views/HomeView'));
const DashboardView = lazy(() => import('./views/DashboardView'));
const MembersView = lazy(() => import('./views/MembersView'));
const DepartmentsView = lazy(() => import('./views/DepartmentsView'));
const ProgramsView = lazy(() => import('./views/ProgramsView'));
const ProgramDetailView = lazy(() => import('./views/ProgramDetailView'));
const PhotosView = lazy(() => import('./views/PhotosView'));
const VideosView = lazy(() => import('./views/VideosView'));
const DocumentsView = lazy(() => import('./views/DocumentsView'));
const FinanceView = lazy(() => import('./views/FinanceView'));
const SponsorsView = lazy(() => import('./views/SponsorsView'));
const CoordinatorsView = lazy(() => import('./views/CoordinatorsView'));
const SearchView = lazy(() => import('./views/SearchView'));
const ActivityLogView = lazy(() => import('./views/ActivityLogView'));
const SettingsView = lazy(() => import('./views/SettingsView'));

const ViewLoadingFallback = () => (
  <div style={{ padding: '64px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
    <div style={{ display: 'inline-block', width: '30px', height: '30px', border: '3px solid var(--border-subtle)', borderTopColor: 'var(--primary-light)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
  </div>
);

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('STIC render error caught by boundary:', error, errorInfo);
  }

  componentDidUpdate(prevProps) {
    if (prevProps.currentView !== this.props.currentView && this.state.hasError) {
      this.setState({ hasError: false, error: null });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="page-container" style={{ textAlign: 'center', padding: '80px 20px' }}>
          <div className="stic-card" style={{ maxWidth: '520px', margin: '0 auto', padding: '36px', borderColor: 'rgba(244, 63, 94, 0.4)' }}>
            <h3 style={{ color: '#fb7185', marginBottom: '12px' }}>View Display Glitch</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '24px', lineHeight: 1.6 }}>
              {this.state.error?.message || 'An unexpected error occurred rendering this section.'}
            </p>
            <button
              className="btn btn-primary"
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.reload();
              }}
            >
              Refresh View
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [showIntro, setShowIntro] = useState(false);
  const [showHodWelcome, setShowHodWelcome] = useState(false);
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const u = authState.getUser();
      const t = authState.getToken();
      if (u && t) return u;
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [currentView, setCurrentView] = useState('home');
  const [selectedProgramId, setSelectedProgramId] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return localStorage.getItem('stic_sidebar_collapsed') === 'true';
  });

  // Viewport Display Mode: 'auto' (Screen Adaptive) | 'desktop' (Force Desktop) | 'mobile' (Force Mobile)
  const [viewMode, setViewMode] = useState(() => {
    return localStorage.getItem('stic_view_mode') || 'auto';
  });
  const [windowWidth, setWindowWidth] = useState(() => {
    return typeof window !== 'undefined' ? window.innerWidth : 1200;
  });

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const isMobile = viewMode === 'mobile' || (viewMode === 'auto' && windowWidth <= 1024);

  const handleToggleViewMode = (mode) => {
    setViewMode(mode);
    localStorage.setItem('stic_view_mode', mode);
    showToast(
      'info',
      `${mode === 'auto' ? 'Auto Responsive' : mode === 'desktop' ? 'Desktop View' : 'Mobile View'} Active`,
      mode === 'auto'
        ? 'Viewport dynamically matches your screen size.'
        : `Interface mode switched to ${mode} layout.`
    );
    setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 200);
  };

  const toggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('stic_sidebar_collapsed', String(next));
      setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 310);
      return next;
    });
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        const target = e.target;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
          return;
        }
        e.preventDefault();
        toggleSidebarCollapse();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Theme Management (Light / Dark Background)
  const [theme, setTheme] = useState(() => {
    if (!localStorage.getItem('stic_liquid_v1')) {
      localStorage.setItem('stic_liquid_v1', '1');
      localStorage.setItem('stic_theme', 'light');
      localStorage.setItem('stic_ui_style', 'liquid');
      return 'light';
    }
    return localStorage.getItem('stic_theme') || 'light';
  });

  // UI Style Comparison Toggle (Original vs Liquid Glass)
  const [uiStyle, setUiStyle] = useState(() => {
    return localStorage.getItem('stic_ui_style') || 'liquid';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('stic_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-ui-style', uiStyle);
    localStorage.setItem('stic_ui_style', uiStyle);
  }, [uiStyle]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleToggleUiStyle = (nextStyle) => {
    const resolved = nextStyle === 'original' ? 'original' : 'liquid';
    setUiStyle(resolved);
    if (resolved === 'liquid' && theme === 'dark') {
      setTheme('light');
    }
    showToast(
      'info',
      resolved === 'liquid' ? 'Liquid Glass UI Active' : 'Original UI Active',
      resolved === 'liquid'
        ? 'Frosted pearl glass & vibrant STIC orange styling enabled.'
        : 'Switched back to the original clean enterprise UI.'
    );
  };

  // Dashboard Stats & Settings Cache
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [allMembers, setAllMembers] = useState([]);
  const [allPrograms, setAllPrograms] = useState([]);
  const [demoStats, setDemoStats] = useState(null);

  // Quick Action trigger states
  const [quickActionType, setQuickActionType] = useState(null);

  // Toast stack
  const [toasts, setToasts] = useState([]);

  const showToast = (type, title, message) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const dismissToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  useEffect(() => {
    const handleUnauthorized = () => {
      setCurrentUser(null);
      showToast('error', 'Session Expired', 'Please log in again.');
    };
    window.addEventListener('stic_unauthorized', handleUnauthorized);
    return () => window.removeEventListener('stic_unauthorized', handleUnauthorized);
  }, []);

  useEffect(() => {
    if (currentUser) {
      loadInitialData();
    }
  }, [currentUser]);

  const loadInitialData = async () => {
    try {
      setStatsLoading(true);
      const [statsRes, memRes, progRes, settRes, finRes] = await Promise.all([
        api.getDashboardStats().catch(() => ({ data: null })),
        api.getMembers().catch(() => ({ data: [] })),
        api.getPrograms().catch(() => ({ data: [] })),
        api.getSettings().catch(() => ({ data: null })),
        api.getFinanceOverview().catch(() => ({ data: null }))
      ]);

      if (statsRes.data) {
        const finalStats = { ...statsRes.data };
        if (finRes?.data?.allTime) {
          finalStats.summary = {
            ...finalStats.summary,
            totalCollected: Number(finRes.data.allTime.totalIncome || 0),
            totalSpent: Number(finRes.data.allTime.totalExpense || 0),
            currentBalance: Number(finRes.data.allTime.netBalance || 0)
          };
        }
        setStats(finalStats);
      }
      if (memRes.data) setAllMembers(memRes.data);
      if (progRes.data) setAllPrograms(progRes.data);
      if (settRes.data?.demo_stats) setDemoStats(settRes.data.demo_stats);
    } catch (err) {
      console.error(err);
    } finally {
      setStatsLoading(false);
    }
  };

  const fetchStats = loadInitialData;

  const handleOpenQuickAction = (type) => {
    if (type === 'member') {
      setCurrentView('members');
      setQuickActionType('member');
    } else if (type === 'program') {
      setCurrentView('programs');
      setQuickActionType('program');
    } else if (type === 'transaction') {
      setCurrentView('finance');
      setQuickActionType('transaction');
    } else if (type === 'document') {
      setCurrentView('documents');
      setQuickActionType('document');
    } else if (type === 'photo') {
      setCurrentView('photos');
      setQuickActionType('photo');
    } else if (type === 'sponsor') {
      setCurrentView('sponsors');
      setQuickActionType('sponsor');
    }
  };

  if (showIntro) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <ClubAnimationStudio
          isIntro={true}
          autoPlay={true}
          onComplete={() => setShowIntro(false)}
        />
      </Suspense>
    );
  }

  if (!currentUser) {
    return (
      <>
        {uiStyle === 'liquid' && <LiquidGlassBackdrop theme={theme} />}
        <LoginView
          theme={theme}
          onToggleTheme={toggleTheme}
          uiStyle={uiStyle}
          onToggleUiStyle={handleToggleUiStyle}
          onReplayIntro={() => setShowIntro(true)}
          viewMode={viewMode}
          onToggleViewMode={handleToggleViewMode}
          isMobile={isMobile}
          onLoginSuccess={(u) => {
            setCurrentUser(u);
            setCurrentView('home');
            if (u.role === 'HOD' || u.username === 'HOD') {
              setShowHodWelcome(true);
            } else {
              showToast('success', `Welcome back, ${u.full_name}!`, 'STIC management console initialized.');
            }
          }}
        />
        <SticAiBot
          currentView="login"
          selectedProgramId={null}
          currentUser={null}
          isMobile={isMobile}
        />
        <Toast toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const isStandaloneHome = currentView === 'home';

  return (
    <div className={`app-layout ${isMobile ? 'mode-mobile' : 'mode-desktop'}`}>
      {uiStyle === 'liquid' && <LiquidGlassBackdrop theme={theme} />}
      {/* Sidebar Navigation (hidden on standalone Home Showcase page) */}
      {!isStandaloneHome && (
        <Sidebar
          currentView={currentView}
          setView={(v) => {
            setCurrentView(v);
            setMobileOpen(false);
          }}
          mobileOpen={mobileOpen}
          setMobileOpen={setMobileOpen}
          stats={stats}
          collapsed={isMobile ? false : sidebarCollapsed}
          onToggleCollapse={toggleSidebarCollapse}
        />
      )}

      {/* Main Viewport */}
      <div className={`main-viewport ${isStandaloneHome ? 'is-standalone-home' : (isMobile ? 'mobile-viewport' : (sidebarCollapsed ? 'sidebar-collapsed' : ''))}`}>
        {/* Sticky Header with Live Search & Quick Actions (hidden on standalone Home Showcase page) */}
        {!isStandaloneHome && (
          <TopHeader
            theme={theme}
            onToggleTheme={toggleTheme}
            uiStyle={uiStyle}
            onToggleUiStyle={handleToggleUiStyle}
            setMobileOpen={setMobileOpen}
            sidebarCollapsed={sidebarCollapsed}
            onToggleSidebar={toggleSidebarCollapse}
            setView={setCurrentView}
            searchQuery={searchQuery}
            setSearchQuery={(q) => {
              setSearchQuery(q);
              if (q.length >= 2 && currentView !== 'search') {
                setCurrentView('search');
              }
            }}
            onOpenQuickAction={handleOpenQuickAction}
            demoStats={demoStats}
            isMobile={isMobile}
            viewMode={viewMode}
            onToggleViewMode={handleToggleViewMode}
          />
        )}

        {/* View Router */}
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <ErrorBoundary currentView={currentView}>
          <Suspense fallback={<ViewLoadingFallback />}>
          {currentView === 'home' && (
            <HomeView
              stats={stats}
              allPrograms={allPrograms}
              allMembers={allMembers}
              setView={setCurrentView}
              setSelectedProgramId={(id) => {
                setSelectedProgramId(id);
                setCurrentView('program-detail');
              }}
              showToast={showToast}
              theme={theme}
              onToggleTheme={toggleTheme}
              uiStyle={uiStyle}
              onToggleUiStyle={handleToggleUiStyle}
              viewMode={viewMode}
            />
          )}

          {currentView === 'dashboard' && (
            <DashboardView
              stats={stats}
              loading={statsLoading}
              setView={setCurrentView}
              setSelectedProgramId={(id) => {
                setSelectedProgramId(id);
                setCurrentView('program-detail');
              }}
              onOpenQuickAction={handleOpenQuickAction}
            />
          )}

          {(currentView === 'members' || currentView === 'all-members') && (
            <MembersView
              departments={stats?.departments || []}
              showToast={showToast}
              openAddTrigger={quickActionType === 'member'}
              onCloseAddTrigger={() => setQuickActionType(null)}
              isAllMembersDirectory={currentView === 'all-members'}
            />
          )}

          {currentView === 'departments' && (
            <DepartmentsView showToast={showToast} onRefreshStats={loadInitialData} />
          )}

          {currentView === 'programs' && (
            <ProgramsView
              showToast={showToast}
              allMembers={allMembers}
              onRefreshPrograms={loadInitialData}
              onSelectProgram={(id) => {
                setSelectedProgramId(id);
                setCurrentView('program-detail');
              }}
              openAddTrigger={quickActionType === 'program'}
              onCloseAddTrigger={() => setQuickActionType(null)}
            />
          )}

          {currentView === 'program-detail' && selectedProgramId && (
            <ProgramDetailView
              programId={selectedProgramId}
              onBack={() => setCurrentView('programs')}
              showToast={showToast}
              allMembers={allMembers}
              onRefreshPrograms={loadInitialData}
              onFinanceChange={fetchStats}
            />
          )}

          {currentView === 'coordinators' && (
            <CoordinatorsView
              showToast={showToast}
              allMembers={allMembers}
              onRefreshPrograms={loadInitialData}
              onSelectProgram={(id) => {
                setSelectedProgramId(id);
                setCurrentView('program-detail');
              }}
            />
          )}

          {currentView === 'photos' && (
            <PhotosView
              showToast={showToast}
              allPrograms={allPrograms}
              openAddTrigger={quickActionType === 'photo'}
              onCloseAddTrigger={() => setQuickActionType(null)}
            />
          )}

          {currentView === 'videos' && (
            <VideosView
              showToast={showToast}
              allPrograms={allPrograms}
            />
          )}

          {currentView === 'documents' && (
            <DocumentsView
              showToast={showToast}
              allPrograms={allPrograms}
              openAddTrigger={quickActionType === 'document'}
              onCloseAddTrigger={() => setQuickActionType(null)}
            />
          )}

          {currentView === 'finance' && (
            ((currentUser?.is_website_handler && !currentUser?.permissions?.manage_finance) ||
            currentUser?.role === 'Content and Documentation Lead' ||
            currentUser?.role === 'Social Media Lead' ||
            currentUser?.role === 'Technical Lead') ? (
              <div className="page-container" style={{ textAlign: 'center', padding: '60px 20px' }}>
                <div className="stic-card" style={{ maxWidth: '580px', margin: '0 auto', padding: '36px', borderColor: 'rgba(244, 63, 94, 0.35)', background: 'var(--bg-surface)' }}>
                  <div style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '14px',
                    background: 'rgba(244, 63, 94, 0.1)',
                    border: '1px solid rgba(244, 63, 94, 0.25)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 16px',
                    color: '#fb7185'
                  }}>
                    <Lock size={24} />
                  </div>
                  <h3 style={{ fontSize: '1.2rem', marginBottom: '8px', color: '#fb7185', fontWeight: 600 }}>
                    Access Restricted: Finance Lead & Administration Only
                  </h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: 1.6, marginBottom: '16px' }}>
                    The <strong>{currentUser?.role}</strong> role is restricted from accessing the Finance & Accounts section. Club financial ledgers, bank transactions, and budgets are reserved exclusively for the <strong>Finance Lead</strong> and Club Leadership.
                  </p>
                  <p style={{ color: 'var(--text-subtle)', fontSize: '0.82rem', marginBottom: '24px' }}>
                    You can manage programs, media, documents, and records assigned to your department.
                  </p>
                  <button className="btn btn-primary" onClick={() => setCurrentView('dashboard')}>
                    Return to Dashboard
                  </button>
                </div>
              </div>
            ) : (
              <FinanceView
                showToast={showToast}
                allPrograms={allPrograms}
                openAddTrigger={quickActionType === 'transaction'}
                onCloseAddTrigger={() => setQuickActionType(null)}
                onFinanceChange={fetchStats}
              />
            )
          )}

          {currentView === 'sponsors' && (
            <SponsorsView
              showToast={showToast}
              allPrograms={allPrograms}
              openAddTrigger={quickActionType === 'sponsor'}
              onCloseAddTrigger={() => setQuickActionType(null)}
            />
          )}

          {currentView === 'search' && (
            <SearchView
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              setView={setCurrentView}
              setSelectedProgramId={(id) => {
                setSelectedProgramId(id);
                setCurrentView('program-detail');
              }}
            />
          )}

          {(currentView === 'activity-log' || currentView === 'reports') && (
            <ActivityLogView showToast={showToast} />
          )}

          {currentView === 'settings' && (
            <SettingsView
              showToast={showToast}
              onRefreshStats={loadInitialData}
            />
          )}
          </Suspense>
          </ErrorBoundary>
        </main>

        <SiteFooter />
      </div>

      {/* Mobile Bottom Navigation Bar (hidden on standalone Home Showcase page) */}
      {isMobile && !isStandaloneHome && (
        <MobileBottomNav
          currentView={currentView}
          setView={(v) => {
            setCurrentView(v);
            window.scrollTo({ top: 0, behavior: 'auto' });
          }}
          onOpenMenu={() => setMobileOpen(true)}
          stats={stats}
        />
      )}

      {/* Floating View Mode Quick-Switcher Pill (allows instant Desktop / Mobile toggling anytime) */}
      <aside className="floating-view-mode-pill" aria-label="Floating View Switcher">
        <button
          type="button"
          className="floating-mode-btn"
          onClick={() => handleToggleViewMode(isMobile ? 'desktop' : 'mobile')}
          title={isMobile ? 'Currently in Mobile View. Click to switch to Desktop View.' : 'Currently in Desktop View. Click to switch to Mobile View.'}
        >
          {isMobile ? <Monitor size={15} /> : <Smartphone size={15} />}
          <span>{isMobile ? 'Desktop View' : 'Mobile View'}</span>
        </button>
      </aside>

      {/* Floating STIC - AI Chat Bot (waves hand every 3 mins when idle) */}
      <SticAiBot
        currentView={currentView}
        selectedProgramId={selectedProgramId}
        currentUser={currentUser}
        isMobile={isMobile}
      />

      {/* Global Toast Stack */}
      <Toast toasts={toasts} onDismiss={dismissToast} />

      {/* Special HOD Presidential Salute Pop Welcome Transition */}
      {showHodWelcome && (
        <Suspense fallback={null}>
          <HodWelcomeTransition
            onComplete={() => {
              setShowHodWelcome(false);
              showToast('success', 'Welcome back, Head of the Department 🫡', 'Executive CSE Department Head portal active.');
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
