import React, { useState, useEffect } from 'react';
import { authState, api } from '../api';
import {
  Users,
  Building2,
  CalendarDays,
  IndianRupee,
  TrendingUp,
  Clock,
  CheckCircle2,
  Plus,
  ArrowRight,
  Sparkles,
  ChevronRight,
  History,
  Wallet,
  UserPlus,
  CalendarPlus,
  Receipt,
  FileUp,
  ImagePlus,
  Award,
  ArrowUpRight,
  ArrowDownRight,
  ShieldCheck,
  Activity,
  Target,
  Compass,
  Lightbulb,
  RotateCcw,
  FileText,
  Bot,
  Copy,
  Check,
  KeyRound
} from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  PointElement,
  LineElement
} from 'chart.js';
import { Bar, Doughnut, Pie } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  PointElement,
  LineElement
);

export default function DashboardView({
  stats,
  loading,
  setView,
  setSelectedProgramId,
  onOpenQuickAction
}) {
  const user = authState.getUser();
  const [eventTitleInput, setEventTitleInput] = useState('');
  const [eventSummaryInput, setEventSummaryInput] = useState('');
  const [evaluationResult, setEvaluationResult] = useState(null);
  const [evalError, setEvalError] = useState('');
  const [evalLoading, setEvalLoading] = useState(false);
  const [copiedAiSummary, setCopiedAiSummary] = useState(false);
  const [showKeySetup, setShowKeySetup] = useState(false);
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [liveFinance, setLiveFinance] = useState(null);

  const handleEvaluateWithSticAi = async () => {
    if (!eventSummaryInput.trim() || eventSummaryInput.trim().length < 10) {
      setEvalError('Please enter a brief event summary before asking Stic AI to evaluate.');
      return;
    }
    try {
      setEvalError('');
      setEvalLoading(true);
      const res = await api.evaluateEventWithSticAi({
        eventTitle: eventTitleInput.trim(),
        eventSummary: eventSummaryInput.trim()
      });
      setEvaluationResult(res.data);
    } catch (err) {
      setEvalError(err.message || 'Stic AI could not evaluate this summary.');
      if (err.message && err.message.toLowerCase().includes('key')) {
        setShowKeySetup(true);
      }
    } finally {
      setEvalLoading(false);
    }
  };

  const handleSaveAiKey = async (e) => {
    e.preventDefault();
    if (!apiKeyDraft.trim().startsWith('sk-')) {
      setEvalError('API key must start with sk-...');
      return;
    }
    try {
      setSavingKey(true);
      await api.configureAiKey(apiKeyDraft.trim());
      setApiKeyDraft('');
      setShowKeySetup(false);
      setEvalError('');
      if (eventSummaryInput.trim().length >= 10) {
        await handleEvaluateWithSticAi();
      }
    } catch (err) {
      setEvalError(err.message);
    } finally {
      setSavingKey(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    api.getFinanceOverview()
      .then(res => {
        if (isMounted && res?.data?.allTime) {
          setLiveFinance(res.data);
        }
      })
      .catch(err => {
        console.warn('Dashboard finance sync warning:', err);
      });
    return () => { isMounted = false; };
  }, [stats]);

  if (loading || !stats) {
    return (
      <div style={{ padding: '80px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
        <div
          style={{
            display: 'inline-block',
            width: '36px',
            height: '36px',
            border: '3px solid var(--border-subtle)',
            borderTopColor: 'var(--primary-light)',
            borderRadius: '50%',
            animation: 'spin 0.9s cubic-bezier(0.4, 0, 0.2, 1) infinite'
          }}
        />
        <p style={{ marginTop: '16px', fontSize: '0.92rem', fontWeight: 500, letterSpacing: '0.02em' }}>
          Preparing CSE – STIC Executive Dashboard...
        </p>
      </div>
    );
  }

  const { summary, monthlyPrograms, departments, recentPrograms, recentTransactions, clubSettings } = stats;

  const formatINR = (val) => {
    return '₹' + Number(val || 0).toLocaleString('en-IN');
  };

  const totalInflow = liveFinance?.allTime?.totalIncome !== undefined
    ? Number(liveFinance.allTime.totalIncome)
    : Number(summary?.totalCollected || 0);
  const totalOutflow = liveFinance?.allTime?.totalExpense !== undefined
    ? Number(liveFinance.allTime.totalExpense)
    : Number(summary?.totalSpent || 0);
  const netBalance = liveFinance?.allTime?.netBalance !== undefined
    ? Number(liveFinance.allTime.netBalance)
    : Number(summary?.currentBalance || 0);
  const utilizationPct = totalInflow > 0 ? Math.min(100, Math.round((totalOutflow / totalInflow) * 100)) : 0;
  const reservePct = Math.max(0, 100 - utilizationPct);

  // Modern Bar Chart Configuration
  const monthlyChartData = {
    labels: (monthlyPrograms || []).map(m => m.month),
    datasets: [
      {
        label: 'Programs Conducted',
        data: (monthlyPrograms || []).map(m => m.count),
        backgroundColor: 'rgba(56, 189, 248, 0.85)',
        hoverBackgroundColor: '#38bdf8',
        borderRadius: 8,
        borderSkipped: false,
        barThickness: 24
      }
    ]
  };

  const monthlyChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#0c162c',
        titleColor: '#f8fafc',
        bodyColor: '#38bdf8',
        borderColor: 'rgba(56, 189, 248, 0.3)',
        borderWidth: 1,
        padding: 10,
        boxPadding: 4,
        usePointStyle: true,
        callbacks: {
          label: (context) => ` ${context.parsed.y} Programs Executed`
        }
      }
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: '#64748b', font: { size: 11, weight: '600' } }
      },
      y: {
        grid: { color: 'rgba(148, 163, 184, 0.16)', drawBorder: false },
        ticks: { color: '#64748b', font: { size: 11 }, stepSize: 1, precision: 0 }
      }
    }
  };

  // Modern Doughnut Chart Configuration
  const financeDoughnutData = {
    labels: ['Money Spent (Outflow)', 'Current Balance (Reserve)'],
    datasets: [
      {
        data: [totalOutflow, Math.max(0, netBalance)],
        backgroundColor: ['rgba(244, 63, 94, 0.85)', 'rgba(16, 185, 129, 0.9)'],
        borderColor: ['rgba(148, 163, 184, 0.25)', 'rgba(148, 163, 184, 0.25)'],
        borderWidth: 2,
        hoverOffset: 4
      }
    ]
  };

  const financeDoughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          color: '#64748b',
          boxWidth: 10,
          boxHeight: 10,
          padding: 16,
          font: { size: 12, weight: '600' },
          usePointStyle: true
        }
      },
      tooltip: {
        backgroundColor: '#0f172a',
        borderColor: 'rgba(51, 65, 85, 0.6)',
        borderWidth: 1,
        padding: 10,
        callbacks: {
          label: (ctx) => ` ${ctx.label}: ${formatINR(ctx.raw)}`
        }
      }
    },
    cutout: '74%'
  };

  return (
    <div className="page-container" style={{ maxWidth: '1440px', margin: '0 auto', paddingBottom: '40px' }}>
      
      {/* 1. CLASSY HERO & PORTAL EMBLEM HEADER */}
      <div className="dashboard-hero-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <div className="dashboard-logo-gem">
            <img
              src="/stic_logo.png"
              alt="CSE – STIC"
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
              <h1 style={{ margin: 0, fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span>CSE – STIC</span>
              </h1>
              <span className="dashboard-tag-pill">
                <Sparkles size={12} /> Innovate · Sustain · Impact
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', fontSize: '0.74rem', color: 'var(--text-subtle)', fontWeight: 600 }}>
                <span className="status-indicator-dot active" />
                AY {summary.currentYear || new Date().getFullYear()} Active
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-subtle)' }}>
              {clubSettings?.club_full_name || 'Sustainable Technology & Innovation Club'} · Executive Command Center
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            className="btn btn-outline btn-sm"
            onClick={() => setView('activity-log')}
            style={{ borderRadius: 'var(--radius-md)', padding: '8px 14px', fontSize: '0.84rem' }}
          >
            <History size={15} />
            Activity Log
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => onOpenQuickAction('program')}
            style={{ borderRadius: 'var(--radius-md)', padding: '8px 16px', fontSize: '0.84rem', boxShadow: '0 4px 14px rgba(16, 185, 129, 0.3)' }}
          >
            <Plus size={16} />
            + New Program
          </button>
        </div>
      </div>


      {/* 3. CLEAN EXECUTIVE QUICK ACTIONS DECK */}
      <div style={{ marginBottom: '22px' }}>
        <div className="dashboard-section-head">
          <div className="dashboard-section-title">
            <Sparkles size={14} className="accent-text" />
            <span>Executive Fast Track</span>
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-subtle)' }}>
            One-click creation for all club records
          </span>
        </div>

        <div className="dashboard-quick-deck">
          <button className="dashboard-quick-btn" onClick={() => onOpenQuickAction('member')}>
            <div className="dashboard-quick-icon" style={{ background: 'rgba(56, 189, 248, 0.12)', color: '#38bdf8' }}>
              <UserPlus size={16} />
            </div>
            <div>
              <div style={{ lineHeight: 1.2 }}>Add Member</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)', fontWeight: 400 }}>New Student</div>
            </div>
          </button>

          <button className="dashboard-quick-btn" onClick={() => onOpenQuickAction('program')}>
            <div className="dashboard-quick-icon" style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#34d399' }}>
              <CalendarPlus size={16} />
            </div>
            <div>
              <div style={{ lineHeight: 1.2 }}>Add Program</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)', fontWeight: 400 }}>Event / Workshop</div>
            </div>
          </button>

          <button className="dashboard-quick-btn" onClick={() => onOpenQuickAction('transaction')}>
            <div className="dashboard-quick-icon" style={{ background: 'rgba(245, 158, 11, 0.12)', color: '#fbbf24' }}>
              <Receipt size={16} />
            </div>
            <div>
              <div style={{ lineHeight: 1.2 }}>Add Transaction</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)', fontWeight: 400 }}>Inflow / Outflow</div>
            </div>
          </button>

          <button className="dashboard-quick-btn" onClick={() => onOpenQuickAction('document')}>
            <div className="dashboard-quick-icon" style={{ background: 'rgba(168, 85, 247, 0.12)', color: '#c084fc' }}>
              <FileUp size={16} />
            </div>
            <div>
              <div style={{ lineHeight: 1.2 }}>Upload Document</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)', fontWeight: 400 }}>Reports & Docs</div>
            </div>
          </button>

          <button className="dashboard-quick-btn" onClick={() => onOpenQuickAction('photo')}>
            <div className="dashboard-quick-icon" style={{ background: 'rgba(236, 72, 153, 0.12)', color: '#f472b6' }}>
              <ImagePlus size={16} />
            </div>
            <div>
              <div style={{ lineHeight: 1.2 }}>Upload Photo</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)', fontWeight: 400 }}>Gallery Moments</div>
            </div>
          </button>

          <button className="dashboard-quick-btn" onClick={() => onOpenQuickAction('sponsor')}>
            <div className="dashboard-quick-icon" style={{ background: 'rgba(234, 179, 8, 0.12)', color: '#facc15' }}>
              <Award size={16} />
            </div>
            <div>
              <div style={{ lineHeight: 1.2 }}>Add Sponsor</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)', fontWeight: 400 }}>Grant & Partner</div>
            </div>
          </button>
        </div>
      </div>

      {/* 4. FINANCIAL TREASURY FLOW (CLEAN, MATHEMATICAL & TRANSPARENT) */}
      <div style={{ marginBottom: '24px' }}>
        <div className="dashboard-section-head">
          <div className="dashboard-section-title">
            <Wallet size={14} style={{ color: '#34d399' }} />
            <span>STIC Treasury Overview</span>
            <span className="badge badge-success" style={{ fontSize: '0.68rem', padding: '2px 8px', marginLeft: '6px' }}>
              Mathematical Balance
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.76rem', color: 'var(--text-subtle)' }}>
            <span>Order of Flow:</span>
            <span style={{ color: '#34d399', fontWeight: 600 }}>1. Total Collected</span>
            <span>―</span>
            <span style={{ color: '#fb7185', fontWeight: 600 }}>2. Total Spent</span>
            <span>=</span>
            <span style={{ color: '#38bdf8', fontWeight: 600 }}>3. Current Balance</span>
          </div>
        </div>

        <div className="dashboard-treasury-grid">
          {/* Card 1: Total Inflow */}
          <div className="dashboard-treasury-card inflow" onClick={() => setView('finance')}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.12)', color: '#34d399', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <ArrowDownRight size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '0.74rem', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
                    1. TOTAL COLLECTED
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>Gross Club Inflow</div>
                </div>
              </div>
              <span className="badge badge-success" style={{ fontSize: '0.68rem', padding: '2px 8px' }}>
                + INFLOW
              </span>
            </div>

            <div style={{ fontSize: '1.95rem', fontWeight: 800, color: '#34d399', fontFamily: 'var(--font-display)', letterSpacing: '-0.02em', margin: '4px 0 10px 0' }}>
              {formatINR(totalInflow)}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px', fontSize: '0.75rem', color: 'var(--text-subtle)' }}>
              <span>Registrations & Grants</span>
              <span style={{ color: '#34d399', display: 'flex', alignItems: 'center', gap: '3px', fontWeight: 600 }}>
                Ledger <ChevronRight size={13} />
              </span>
            </div>
          </div>

          {/* Card 2: Total Outflow */}
          <div className="dashboard-treasury-card outflow" onClick={() => setView('finance')}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(244, 63, 94, 0.12)', color: '#fb7185', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <ArrowUpRight size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '0.74rem', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
                    2. TOTAL SPENT
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>Cumulative Outflow</div>
                </div>
              </div>
              <span className="badge badge-danger" style={{ fontSize: '0.68rem', padding: '2px 8px' }}>
                - OUTFLOW
              </span>
            </div>

            <div style={{ fontSize: '1.95rem', fontWeight: 800, color: '#fb7185', fontFamily: 'var(--font-display)', letterSpacing: '-0.02em', margin: '4px 0 10px 0' }}>
              {formatINR(totalOutflow)}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px', fontSize: '0.75rem', color: 'var(--text-subtle)' }}>
              <span>Event Operations & Logistics</span>
              <span style={{ color: '#fb7185', display: 'flex', alignItems: 'center', gap: '3px', fontWeight: 600 }}>
                Audit <ChevronRight size={13} />
              </span>
            </div>
          </div>

          {/* Card 3: Current Net Balance */}
          <div className="dashboard-treasury-card balance" onClick={() => setView('finance')}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(6, 182, 212, 0.12)', color: '#38bdf8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Wallet size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '0.74rem', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
                    3. CURRENT BALANCE
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>Net Liquid Treasury</div>
                </div>
              </div>
              <span className="badge badge-info" style={{ fontSize: '0.68rem', padding: '2px 8px' }}>
                = NET RESERVE
              </span>
            </div>

            <div
              style={{
                fontSize: '1.95rem',
                fontWeight: 800,
                color: netBalance >= 0 ? '#34d399' : '#fb7185',
                fontFamily: 'var(--font-display)',
                letterSpacing: '-0.02em',
                margin: '4px 0 10px 0'
              }}
            >
              {formatINR(netBalance)}
            </div>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-subtle)', marginBottom: '5px' }}>
                <span>Budget Ratio</span>
                <span style={{ color: '#38bdf8', fontWeight: 600 }}>
                  {utilizationPct}% Spent · {reservePct}% Available
                </span>
              </div>
              <div style={{ width: '100%', height: '6px', background: 'rgba(255, 255, 255, 0.08)', borderRadius: '3px', overflow: 'hidden', display: 'flex' }}>
                <div style={{ width: `${utilizationPct}%`, background: '#fb7185', transition: 'width 0.4s ease' }} />
                <div style={{ width: `${reservePct}%`, background: '#34d399', transition: 'width 0.4s ease' }} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 5. OPERATIONAL VITALITY STRIP (ALL 5 CORE METRICS OPEN & ELEGANT) */}
      <div style={{ marginBottom: '24px' }}>
        <div className="dashboard-section-head">
          <div className="dashboard-section-title">
            <Activity size={14} className="accent-text" />
            <span>Operational Vitality & Campus Activity</span>
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-subtle)' }}>
            Real-time club engagement metrics
          </span>
        </div>

        <div className="dashboard-ops-grid">
          {/* Metric 1: Total Members */}
          <div className="dashboard-op-card" onClick={() => setView('members')}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>Members</span>
              <div style={{ width: '28px', height: '28px', borderRadius: '7px', background: 'rgba(56, 189, 248, 0.12)', color: '#38bdf8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Users size={15} />
              </div>
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-main)', fontFamily: 'var(--font-display)' }}>
              {summary.totalMembers}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#38bdf8', marginTop: '4px', fontWeight: 500 }}>
              {summary.activeMembers} Active in Club
            </div>
          </div>

          {/* Metric 2: Functional Wings */}
          <div className="dashboard-op-card" onClick={() => setView('departments')}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>Wings / Depts</span>
              <div style={{ width: '28px', height: '28px', borderRadius: '7px', background: 'rgba(6, 182, 212, 0.12)', color: '#06b6d4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Building2 size={15} />
              </div>
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-main)', fontFamily: 'var(--font-display)' }}>
              {summary.totalDepartments}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)', marginTop: '4px' }}>
              5 Functional Wings
            </div>
          </div>

          {/* Metric 3: Total Programs */}
          <div className="dashboard-op-card" onClick={() => setView('programs')}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>Total Programs</span>
              <div style={{ width: '28px', height: '28px', borderRadius: '7px', background: 'rgba(168, 85, 247, 0.12)', color: '#c084fc', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <CalendarDays size={15} />
              </div>
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-main)', fontFamily: 'var(--font-display)' }}>
              {summary.totalPrograms}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)', marginTop: '4px' }}>
              {summary.programsThisYear} Scheduled in {summary.currentYear}
            </div>
          </div>

          {/* Metric 4: Upcoming Programs */}
          <div className="dashboard-op-card" onClick={() => setView('programs')}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>Upcoming</span>
              <div style={{ width: '28px', height: '28px', borderRadius: '7px', background: 'rgba(56, 189, 248, 0.12)', color: '#38bdf8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Clock size={15} />
              </div>
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#38bdf8', fontFamily: 'var(--font-display)' }}>
              {summary.upcomingPrograms}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)', marginTop: '4px' }}>
              Campus Agenda
            </div>
          </div>

          {/* Metric 5: Completed Programs */}
          <div className="dashboard-op-card" onClick={() => setView('programs')}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>Completed</span>
              <div style={{ width: '28px', height: '28px', borderRadius: '7px', background: 'rgba(16, 185, 129, 0.12)', color: '#34d399', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <CheckCircle2 size={15} />
              </div>
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#34d399', fontFamily: 'var(--font-display)' }}>
              {summary.completedPrograms}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)', marginTop: '4px' }}>
              Archived & Recorded
            </div>
          </div>
        </div>
      </div>

      {/* 6. VISUAL ANALYTICS (SIDE-BY-SIDE CHARTS WITH REFINED SURFACES) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '24px', marginBottom: '32px' }}>
        {/* Monthly Activity Bar Chart */}
        <div className="stic-card" style={{ marginBottom: 0 }}>
          <div className="card-header-bar" style={{ padding: '20px 24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <CalendarDays size={18} color="var(--primary-light)" />
              <h3 style={{ margin: 0, fontSize: '1.02rem' }}>
                Program Execution Cadence ({summary.currentYear})
              </h3>
            </div>
            <span className="badge badge-info" style={{ fontSize: '0.74rem', padding: '4px 10px' }}>
              {summary.programsThisMonth} This Month
            </span>
          </div>
          <div className="card-body" style={{ padding: '24px' }}>
            <div style={{ height: '240px' }}>
              <Bar data={monthlyChartData} options={monthlyChartOptions} />
            </div>
          </div>
        </div>

        {/* Financial Reserve Doughnut Chart */}
        <div className="stic-card" style={{ marginBottom: 0 }}>
          <div className="card-header-bar" style={{ padding: '20px 24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <ShieldCheck size={18} color="#34d399" />
              <h3 style={{ margin: 0, fontSize: '1.02rem' }}>
                Treasury Allocation &amp; Net Reserve
              </h3>
            </div>
            <span className="badge badge-success" style={{ fontSize: '0.74rem', padding: '4px 10px' }}>
              Live Calculations
            </span>
          </div>
          <div className="card-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
            <div style={{ height: '240px', width: '100%', position: 'relative' }}>
              <Doughnut data={financeDoughnutData} options={financeDoughnutOptions} />
              <div
                style={{
                  position: 'absolute',
                  top: '40%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  textAlign: 'center',
                  pointerEvents: 'none'
                }}
              >
                <div style={{ fontSize: '0.68rem', color: 'var(--text-subtle)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Total Inflow
                </div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#34d399', fontFamily: 'var(--font-display)', marginTop: '2px' }}>
                  {formatINR(totalInflow)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 7. STIC 6 FUNCTIONAL DEPARTMENTS & WINGS */}
      <div className="stic-card" style={{ marginBottom: '32px' }}>
        <div className="card-header-bar" style={{ padding: '20px 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Building2 size={18} color="var(--accent-cyan)" />
            <h3 style={{ margin: 0, fontSize: '1.02rem' }}>
              CSE – STIC Functional Wings &amp; Leadership (6 Wings)
            </h3>
          </div>
          <button
            className="btn btn-outline btn-sm"
            onClick={() => setView('departments')}
            style={{ fontSize: '0.8rem', padding: '7px 14px' }}
          >
            Manage Wings <ArrowRight size={13} />
          </button>
        </div>

        <div className="card-body" style={{ padding: '24px' }}>
          <div className="dashboard-dept-grid">
            {(departments || []).map((dept) => (
              <div
                key={dept.id}
                className="dashboard-dept-card"
                onClick={() => setView('departments')}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {dept.name}
                  </div>
                  <span className="badge badge-neutral" style={{ fontSize: '0.7rem', padding: '2px 8px', flexShrink: 0 }}>
                    {dept.member_count}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', marginTop: '6px' }}>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <span style={{ color: 'var(--text-subtle)', fontWeight: 600 }}>Lead:</span>
                    <span style={{ color: dept.lead_name ? 'var(--primary-light)' : 'var(--text-subtle)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {dept.lead_name || 'Unassigned'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <span style={{ color: 'var(--text-subtle)', fontWeight: 600 }}>Co-Lead 1:</span>
                    <span style={{ color: (dept.co_lead_1_name || dept.co_lead_name) ? '#38bdf8' : 'var(--text-subtle)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {dept.co_lead_1_name || dept.co_lead_name || 'Unassigned'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <span style={{ color: 'var(--text-subtle)', fontWeight: 600 }}>Co-Lead 2:</span>
                    <span style={{ color: dept.co_lead_2_name ? '#c084fc' : 'var(--text-subtle)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {dept.co_lead_2_name || 'Unassigned'}
                    </span>
                  </div>
                </div>

                <p style={{ fontSize: '0.74rem', color: 'var(--text-subtle)', lineHeight: 1.45, margin: '6px 0 0 0', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {dept.description || 'Core wing contributing to club operations and projects.'}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 8. RECENT ACTIVITY & LEDGER (PROGRAMS & FINANCIAL TRANSACTIONS) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '24px' }}>
        {/* Recent Programs Table */}
        <div className="stic-card" style={{ marginBottom: 0 }}>
          <div className="card-header-bar" style={{ padding: '20px 24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <CalendarDays size={18} color="var(--primary-light)" />
              <h3 style={{ margin: 0, fontSize: '1.02rem' }}>
                Recent Programs
              </h3>
            </div>
            <button
              className="btn btn-outline btn-sm"
              onClick={() => setView('programs')}
              style={{ fontSize: '0.8rem', padding: '6px 14px' }}
            >
              View All ({summary.totalPrograms})
            </button>
          </div>

          <div className="card-body" style={{ padding: 0 }}>
            {recentPrograms && recentPrograms.length > 0 ? (
              <div className="table-responsive">
                <table className="stic-table">
                  <thead>
                    <tr>
                      <th style={{ padding: '10px 16px', fontSize: '0.74rem' }}>Program & Venue</th>
                      <th style={{ padding: '10px 16px', fontSize: '0.74rem' }}>Date</th>
                      <th style={{ padding: '10px 16px', fontSize: '0.74rem' }}>Status</th>
                      <th style={{ padding: '10px 16px', fontSize: '0.74rem' }}>Balance</th>
                      <th style={{ padding: '10px 16px', fontSize: '0.74rem' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentPrograms.map((prog) => {
                      let statusBadge = 'badge-neutral';
                      let dotClass = '';
                      if (prog.status === 'Completed') {
                        statusBadge = 'badge-success';
                        dotClass = 'active';
                      } else if (prog.status === 'Upcoming') {
                        statusBadge = 'badge-info';
                        dotClass = 'upcoming';
                      } else if (prog.status === 'Ongoing') {
                        statusBadge = 'badge-warning';
                        dotClass = 'warning';
                      }

                      return (
                        <tr key={prog.id}>
                          <td style={{ padding: '12px 16px' }}>
                            <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.84rem' }}>
                              {prog.name}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>
                              {prog.program_code} {prog.venue ? `· ${prog.venue}` : ''}
                            </div>
                          </td>
                          <td style={{ padding: '12px 16px', fontSize: '0.78rem', whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>
                            {prog.program_date}
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            <span className={`badge ${statusBadge}`} style={{ display: 'inline-flex', alignItems: 'center', fontSize: '0.72rem', padding: '2px 8px' }}>
                              <span className={`status-indicator-dot ${dotClass}`} />
                              {prog.status}
                            </span>
                          </td>
                          <td style={{ padding: '12px 16px', fontWeight: 600, color: prog.balance >= 0 ? '#34d399' : '#fb7185', whiteSpace: 'nowrap', fontSize: '0.82rem' }}>
                            {formatINR(prog.balance)}
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setSelectedProgramId(prog.id);
                                setView('program-detail');
                              }}
                              style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                            >
                              Open <ChevronRight size={12} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-subtle)', fontSize: '0.86rem' }}>
                No recent programs found. Click "+ Add Program" to schedule an event.
              </div>
            )}
          </div>
        </div>

        {/* Recent Transactions Table */}
        <div className="stic-card" style={{ marginBottom: 0 }}>
          <div className="card-header-bar" style={{ padding: '16px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <IndianRupee size={17} color="#34d399" />
              <h3 style={{ margin: 0, fontSize: '0.98rem' }}>
                Recent Transactions
              </h3>
            </div>
            <button
              className="btn btn-outline btn-sm"
              onClick={() => setView('finance')}
              style={{ fontSize: '0.78rem', padding: '5px 12px' }}
            >
              View Ledger
            </button>
          </div>

          <div className="card-body" style={{ padding: 0 }}>
            {recentTransactions && recentTransactions.length > 0 ? (
              <div className="table-responsive">
                <table className="stic-table">
                  <thead>
                    <tr>
                      <th style={{ padding: '10px 16px', fontSize: '0.74rem' }}>Ref & Description</th>
                      <th style={{ padding: '10px 16px', fontSize: '0.74rem' }}>Category</th>
                      <th style={{ padding: '10px 16px', fontSize: '0.74rem', textAlign: 'right' }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentTransactions.map((txn) => (
                      <tr key={txn.id}>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.84rem' }}>
                            {txn.description || txn.transaction_code}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>
                            {txn.date} · {txn.program_name || 'General Operations'} · via {txn.payment_method}
                          </div>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <span className="badge badge-neutral" style={{ fontSize: '0.7rem', padding: '2px 7px' }}>
                            {txn.category}
                          </span>
                        </td>
                        <td
                          style={{
                            padding: '12px 16px',
                            fontWeight: 700,
                            color: txn.type === 'Income' ? '#34d399' : '#fb7185',
                            whiteSpace: 'nowrap',
                            textAlign: 'right',
                            fontSize: '0.86rem'
                          }}
                        >
                          {txn.type === 'Income' ? '+' : '-'} {formatINR(txn.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-subtle)', fontSize: '0.86rem' }}>
                No recent transactions recorded in ledger.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 9. CLUB VISION, OBJECTIVES & EVENT SUMMARY ALIGNMENT EVALUATOR (AT THE BOTTOM OF DASHBOARD) */}
      <div style={{ marginTop: '36px' }}>
        <div className="dashboard-section-head" style={{ marginBottom: '16px' }}>
          <div className="dashboard-section-title">
            <Compass size={16} style={{ color: 'var(--primary)' }} />
            <span style={{ fontWeight: 800, fontSize: '0.96rem', letterSpacing: '0.03em', color: 'var(--text-main)' }}>
              CSE – STIC VISION, OBJECTIVES &amp; EVENT ALIGNMENT EVALUATOR
            </span>
          </div>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-subtle)', fontWeight: 600 }}>
            UN SDGs · Sustainable Computing · Event Impact Audit
          </span>
        </div>

        {/* CLUB VISION & OBJECTIVES CARD (THICK LETTERS WITH DOTS IN SLEEK 2-COLUMN EXECUTIVE GRID) */}
        <div
          className="stic-card"
          style={{
            marginBottom: '28px',
            border: '1px solid var(--border-highlight)',
            boxShadow: 'var(--shadow-md)'
          }}
        >
          <div className="card-body" style={{ padding: '30px 32px' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
                gap: '32px',
                alignItems: 'stretch'
              }}
            >
              {/* LEFT COLUMN: CLUB VISION */}
              <div
                style={{
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderLeft: '4px solid var(--primary)',
                  borderRadius: '16px',
                  padding: '26px 28px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '18px'
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      marginBottom: '16px',
                      paddingBottom: '14px',
                      borderBottom: '1px solid var(--border-subtle)'
                    }}
                  >
                    <h3
                      style={{
                        margin: 0,
                        fontSize: '1.22rem',
                        fontWeight: 900,
                        color: 'var(--text-main)',
                        letterSpacing: '-0.01em',
                        fontFamily: 'var(--font-display)'
                      }}
                    >
                      Club Vision
                    </h3>
                    <span
                      className="badge badge-success"
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        padding: '4px 10px'
                      }}
                    >
                      Innovate · Sustain · Impact
                    </span>
                  </div>

                  {/* Club Vision Statement in Thick Letters with Dot */}
                  <ul
                    style={{
                      listStyle: 'none',
                      padding: 0,
                      margin: 0
                    }}
                  >
                    <li
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '14px',
                        fontSize: '1.08rem',
                        lineHeight: 1.7,
                        fontWeight: 700,
                        color: 'var(--text-main)'
                      }}
                    >
                      <span
                        style={{
                          fontSize: '1.5rem',
                          lineHeight: 1.15,
                          color: 'var(--primary)',
                          fontWeight: 900,
                          flexShrink: 0,
                          marginTop: '2px'
                        }}
                      >
                        •
                      </span>
                      <span style={{ fontWeight: 700, letterSpacing: '0.01em', color: 'var(--text-main)' }}>
                        To empower Computer Science students to design{' '}
                        <strong style={{ fontWeight: 900, color: 'var(--primary)' }}>
                          technology-driven solutions
                        </strong>{' '}
                        that address{' '}
                        <strong style={{ fontWeight: 900, color: 'var(--accent-cyan)' }}>
                          real-world problems
                        </strong>{' '}
                        aligned with the{' '}
                        <strong
                          style={{
                            fontWeight: 900,
                            color: 'var(--text-main)',
                            textDecoration: 'underline',
                            textDecorationColor: 'var(--primary)',
                            textUnderlineOffset: '4px'
                          }}
                        >
                          United Nations Sustainable Development Goals (SDGs)
                        </strong>
                        .
                      </span>
                    </li>
                  </ul>
                </div>

                <div
                  style={{
                    fontSize: '0.78rem',
                    color: 'var(--text-subtle)',
                    fontWeight: 600,
                    paddingTop: '12px',
                    borderTop: '1px dashed var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <span>Department of Computer Science &amp; Engineering</span>
                  <span style={{ color: 'var(--primary)', fontWeight: 700 }}>SRIT (Autonomous)</span>
                </div>
              </div>

              {/* RIGHT COLUMN: CLUB OBJECTIVES */}
              <div
                style={{
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderLeft: '4px solid var(--accent-cyan)',
                  borderRadius: '16px',
                  padding: '26px 28px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    marginBottom: '16px',
                    paddingBottom: '14px',
                    borderBottom: '1px solid var(--border-subtle)'
                  }}
                >
                  <h3
                    style={{
                      margin: 0,
                      fontSize: '1.22rem',
                      fontWeight: 900,
                      color: 'var(--text-main)',
                      letterSpacing: '-0.01em',
                      fontFamily: 'var(--font-display)'
                    }}
                  >
                    Club Objectives
                  </h3>
                  <span
                    className="badge badge-info"
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      padding: '4px 10px'
                    }}
                  >
                    4 Core Pillars
                  </span>
                </div>

                {/* Club Objectives List in Thick Letters with Dots */}
                <ul
                  style={{
                    listStyle: 'none',
                    padding: 0,
                    margin: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px'
                  }}
                >
                  <li
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '14px',
                      fontSize: '1.02rem',
                      lineHeight: 1.5,
                      fontWeight: 700,
                      color: 'var(--text-main)'
                    }}
                  >
                    <span style={{ fontSize: '1.45rem', lineHeight: 1.05, color: 'var(--primary)', fontWeight: 900, flexShrink: 0 }}>
                      •
                    </span>
                    <span>
                      Promote <strong style={{ fontWeight: 900, color: 'var(--text-main)' }}>socially responsible computing</strong>
                    </span>
                  </li>

                  <li
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '14px',
                      fontSize: '1.02rem',
                      lineHeight: 1.5,
                      fontWeight: 700,
                      color: 'var(--text-main)'
                    }}
                  >
                    <span style={{ fontSize: '1.45rem', lineHeight: 1.05, color: 'var(--accent-cyan)', fontWeight: 900, flexShrink: 0 }}>
                      •
                    </span>
                    <span>
                      Encourage <strong style={{ fontWeight: 900, color: 'var(--text-main)' }}>innovation, research, and entrepreneurship</strong>
                    </span>
                  </li>

                  <li
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '14px',
                      fontSize: '1.02rem',
                      lineHeight: 1.5,
                      fontWeight: 700,
                      color: 'var(--text-main)'
                    }}
                  >
                    <span style={{ fontSize: '1.45rem', lineHeight: 1.05, color: 'var(--accent-purple)', fontWeight: 900, flexShrink: 0 }}>
                      •
                    </span>
                    <span>
                      Apply <strong style={{ fontWeight: 900, color: 'var(--text-main)' }}>AI, Data Analytics, IoT, and Software Engineering</strong> to societal challenges
                    </span>
                  </li>

                  <li
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '14px',
                      fontSize: '1.02rem',
                      lineHeight: 1.5,
                      fontWeight: 700,
                      color: 'var(--text-main)'
                    }}
                  >
                    <span style={{ fontSize: '1.45rem', lineHeight: 1.05, color: 'var(--primary)', fontWeight: 900, flexShrink: 0 }}>
                      •
                    </span>
                    <span>
                      Align student projects with <strong style={{ fontWeight: 900, color: 'var(--text-main)' }}>global sustainability goals</strong>
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* REDESIGNED STIC AI EVENT SUMMARY & WORK IMPROVEMENT STUDIO */}
        <div
          className="stic-card"
          style={{
            marginBottom: 0,
            border: '2px solid #ea580c',
            boxShadow: '0 10px 30px rgba(234, 88, 12, 0.1)'
          }}
        >
          <div
            className="card-header-bar"
            style={{
              padding: '22px 28px',
              flexWrap: 'wrap',
              gap: '14px',
              borderBottom: '1.5px solid #ea580c',
              background: 'linear-gradient(90deg, rgba(234, 88, 12, 0.08) 0%, rgba(251, 146, 60, 0.03) 100%)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '12px',
                  background: 'linear-gradient(135deg, #c2410c 0%, #ea580c 60%, #fb923c 100%)',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 12px rgba(234, 88, 12, 0.35)',
                  flexShrink: 0
                }}
              >
                <Bot size={22} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <h3 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 900, color: 'var(--text-main)' }}>
                    Stic AI · Event Summary &amp; Alignment Advisor
                  </h3>
                  <span
                    className="badge"
                    style={{
                      background: 'rgba(234, 88, 12, 0.14)',
                      color: '#ea580c',
                      border: '1px solid #ea580c',
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      padding: '2px 9px'
                    }}
                  >
                    ChatGPT Powered
                  </span>
                </div>
                <p style={{ margin: '3px 0 0 0', fontSize: '0.8rem', color: 'var(--text-subtle)' }}>
                  Evaluates your event against CSE–STIC Vision &amp; 4 Objectives, writes an upgraded AI summary, and provides tailored work improvements
                </p>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setShowKeySetup((p) => !p)}
              style={{ borderColor: '#ea580c', color: '#ea580c' }}
            >
              <KeyRound size={14} />
              <span>{showKeySetup ? 'Hide API Config' : 'Configure Stic AI'}</span>
            </button>
          </div>

          <div className="card-body" style={{ padding: '26px 28px' }}>
            {showKeySetup && (
              <form
                onSubmit={handleSaveAiKey}
                style={{
                  marginBottom: '20px',
                  padding: '16px 18px',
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

            {/* Redesigned Input Box */}
            <div style={{ marginBottom: '20px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '16px' }}>
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: 'var(--text-muted)',
                      marginBottom: '7px'
                    }}
                  >
                    Event / Program Title (Optional)
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter your event or program name (e.g. Smart Campus IoT Hack)..."
                    value={eventTitleInput}
                    onChange={(e) => setEventTitleInput(e.target.value)}
                    style={{ fontSize: '0.92rem', padding: '12px 16px', borderColor: '#ea580c' }}
                  />
                </div>

                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.84rem',
                      fontWeight: 800,
                      color: 'var(--text-main)',
                      marginBottom: '7px'
                    }}
                  >
                    Event Summary / Concept <span style={{ color: '#ea580c' }}>*</span>
                  </label>
                  <textarea
                    rows={4}
                    className="form-textarea"
                    placeholder="Describe what your event does, technologies students use, real-world problem addressed, and expected outcomes..."
                    value={eventSummaryInput}
                    onChange={(e) => {
                      setEventSummaryInput(e.target.value);
                      if (evalError) setEvalError('');
                    }}
                    style={{
                      width: '100%',
                      fontSize: '0.94rem',
                      lineHeight: 1.6,
                      padding: '14px 16px',
                      borderRadius: '12px',
                      borderColor: '#ea580c',
                      resize: 'vertical'
                    }}
                  />
                  {evalError && (
                    <div style={{ color: '#e11d48', fontSize: '0.84rem', fontWeight: 700, marginTop: '8px' }}>
                      {evalError}
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '18px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={evalLoading}
                  onClick={handleEvaluateWithSticAi}
                  style={{
                    padding: '12px 24px',
                    fontSize: '0.92rem',
                    fontWeight: 800,
                    background: 'linear-gradient(135deg, #c2410c 0%, #ea580c 65%, #f97316 100%)',
                    color: '#ffffff',
                    border: 'none',
                    boxShadow: '0 4px 16px rgba(234, 88, 12, 0.35)',
                    cursor: evalLoading ? 'wait' : 'pointer'
                  }}
                >
                  <Sparkles size={16} />
                  {evalLoading ? 'Stic AI is Analyzing...' : 'Analyze with Stic AI'}
                </button>

                {evaluationResult && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => {
                      setEventTitleInput('');
                      setEventSummaryInput('');
                      setEvaluationResult(null);
                      setEvalError('');
                    }}
                    style={{ padding: '11px 18px', fontSize: '0.86rem', borderColor: '#ea580c' }}
                  >
                    <RotateCcw size={15} />
                    Reset
                  </button>
                )}

                <span style={{ fontSize: '0.78rem', color: 'var(--text-subtle)', marginLeft: 'auto', fontWeight: 600 }}>
                  Stic AI audits strictly against CSE–STIC Vision &amp; 4 Core Objectives
                </span>
              </div>
            </div>

            {/* STIC AI RESULTS: PIE CHART + PILLAR BREAKDOWN + AI SUMMARY + TAILORED IMPROVEMENTS */}
            {evaluationResult && (
              <div
                style={{
                  marginTop: '24px',
                  paddingTop: '24px',
                  borderTop: '1.5px solid #ea580c',
                  animation: 'fadeIn 0.35s ease'
                }}
              >
                {/* Stic AI Executive Summary Banner */}
                {evaluationResult.aiSummary && (
                  <div
                    style={{
                      marginBottom: '22px',
                      padding: '18px 22px',
                      borderRadius: '14px',
                      background: 'rgba(234, 88, 12, 0.07)',
                      border: '1.5px solid #ea580c'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                      <Bot size={18} color="#ea580c" />
                      <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 900, color: '#ea580c', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Stic AI Executive Summary &amp; Assessment
                      </h4>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.92rem', lineHeight: 1.65, color: 'var(--text-main)', fontWeight: 500 }}>
                      {evaluationResult.aiSummary}
                    </p>
                  </div>
                )}

                {/* Top Row: Pie Chart + Pillar Accuracy Breakdown */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                    gap: '22px',
                    marginBottom: '24px'
                  }}
                >
                  {/* PIE CHART CARD */}
                  <div
                    style={{
                      background: 'var(--bg-surface-elevated)',
                      border: '1.5px solid #ea580c',
                      borderRadius: '14px',
                      padding: '22px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                      <div>
                        <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-main)' }}>
                          Stic AI Vision &amp; Objectives Match
                        </h4>
                        <p style={{ margin: '2px 0 0 0', fontSize: '0.75rem', color: 'var(--text-subtle)' }}>
                          {eventTitleInput ? `Event: ${eventTitleInput}` : 'Evaluated Event Summary Match'}
                        </p>
                      </div>
                      <span
                        className="badge"
                        style={{
                          fontSize: '0.88rem',
                          fontWeight: 900,
                          padding: '5px 12px',
                          background: evaluationResult.overallMatchPct >= 75
                            ? 'var(--primary-soft)'
                            : 'rgba(234, 88, 12, 0.14)',
                          color: evaluationResult.overallMatchPct >= 75
                            ? 'var(--primary)'
                            : '#ea580c',
                          border: '1.5px solid currentColor'
                        }}
                      >
                        {evaluationResult.overallMatchPct}% Matched
                      </span>
                    </div>

                    <div style={{ height: '230px', width: '100%', maxWidth: '300px', position: 'relative', margin: '8px auto' }}>
                      <Pie
                        data={{
                          labels: [
                            `Club Vision & Objectives Matched (${evaluationResult.overallMatchPct}%)`,
                            `Improvement Potential (${evaluationResult.gapPct}%)`
                          ],
                          datasets: [
                            {
                              data: [evaluationResult.overallMatchPct, evaluationResult.gapPct],
                              backgroundColor: ['#ea580c', 'rgba(148, 163, 184, 0.25)'],
                              borderColor: ['#c2410c', '#94a3b8'],
                              borderWidth: 2,
                              hoverOffset: 6
                            }
                          ]
                        }}
                        options={{
                          responsive: true,
                          maintainAspectRatio: false,
                          plugins: {
                            legend: {
                              position: 'bottom',
                              labels: {
                                color: '#64748b',
                                padding: 14,
                                font: { size: 12, weight: '700' },
                                usePointStyle: true
                              }
                            }
                          }
                        }}
                      />
                    </div>

                    <div
                      style={{
                        width: '100%',
                        marginTop: '10px',
                        padding: '10px 14px',
                        borderRadius: '10px',
                        background: 'var(--bg-surface)',
                        border: '1px solid #ea580c',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: '0.8rem',
                        fontWeight: 800
                      }}
                    >
                      <span style={{ color: '#ea580c' }}>• Alignment: {evaluationResult.overallMatchPct}%</span>
                      <span style={{ color: 'var(--text-muted)' }}>• Upgrade Gap: {evaluationResult.gapPct}%</span>
                    </div>
                  </div>

                  {/* PILLAR-BY-PILLAR BREAKDOWN */}
                  <div
                    style={{
                      background: 'var(--bg-surface-elevated)',
                      border: '1.5px solid #ea580c',
                      borderRadius: '14px',
                      padding: '22px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between'
                    }}
                  >
                    <div>
                      <h4 style={{ margin: '0 0 4px 0', fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-main)' }}>
                        Pillar-by-Pillar AI Audit
                      </h4>
                      <p style={{ margin: '0 0 16px 0', fontSize: '0.75rem', color: 'var(--text-subtle)' }}>
                        Detailed score and reasoning from Stic AI for every STIC objective
                      </p>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                        {evaluationResult.pillars.map((pillar, idx) => (
                          <div key={idx}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', fontSize: '0.8rem', fontWeight: 700 }}>
                              <span style={{ color: 'var(--text-main)' }}>• {pillar.label}</span>
                              <span style={{ color: '#ea580c', fontWeight: 800 }}>{pillar.pct}%</span>
                            </div>
                            <div
                              style={{
                                width: '100%',
                                height: '8px',
                                background: 'rgba(234, 88, 12, 0.16)',
                                borderRadius: '999px',
                                overflow: 'hidden'
                              }}
                            >
                              <div
                                style={{
                                  width: `${pillar.pct}%`,
                                  height: '100%',
                                  background: pillar.color,
                                  borderRadius: '999px',
                                  transition: 'width 0.5s ease'
                                }}
                              />
                            </div>
                            {pillar.reason && (
                              <div style={{ fontSize: '0.73rem', color: 'var(--text-subtle)', marginTop: '4px', lineHeight: 1.4 }}>
                                {pillar.reason}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* STIC AI UPGRADED SUMMARY REWRITE */}
                {evaluationResult.improvedSummary && (
                  <div
                    style={{
                      marginBottom: '24px',
                      padding: '18px 22px',
                      borderRadius: '14px',
                      background: 'var(--bg-surface-elevated)',
                      border: '1.5px solid #ea580c'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Sparkles size={18} color="#ea580c" />
                        <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-main)' }}>
                          Stic AI Recommended Event Summary (Upgraded Version)
                        </h4>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            navigator.clipboard.writeText(evaluationResult.improvedSummary);
                            setCopiedAiSummary(true);
                            setTimeout(() => setCopiedAiSummary(false), 2000);
                          }}
                          style={{ borderColor: '#ea580c' }}
                        >
                          {copiedAiSummary ? <Check size={14} /> : <Copy size={14} />}
                          <span>{copiedAiSummary ? 'Copied' : 'Copy Summary'}</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => setEventSummaryInput(evaluationResult.improvedSummary)}
                        >
                          Use This Summary
                        </button>
                      </div>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.65, color: 'var(--text-main)', fontStyle: 'italic' }}>
                      &ldquo;{evaluationResult.improvedSummary}&rdquo;
                    </p>
                  </div>
                )}

                {/* TAILORED AI WORK IMPROVEMENTS */}
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '10px',
                      marginBottom: '16px',
                      padding: '12px 18px',
                      borderRadius: '10px',
                      background: 'rgba(234, 88, 12, 0.08)',
                      border: '1.5px solid #ea580c'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Lightbulb size={20} style={{ color: '#ea580c' }} />
                      <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 900, color: 'var(--text-main)' }}>
                        Stic AI Actionable Improvements to Upgrade Your Event
                      </h4>
                    </div>
                    <span className="badge" style={{ background: 'rgba(234, 88, 12, 0.14)', color: '#ea580c', border: '1px solid #ea580c', fontSize: '0.72rem', fontWeight: 800, padding: '4px 10px' }}>
                      {evaluationResult.improvementPoints.length} Tailored Recommendations
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                      gap: '16px'
                    }}
                  >
                    {evaluationResult.improvementPoints.map((pt) => (
                      <div
                        key={pt.number}
                        style={{
                          background: 'var(--bg-surface-elevated)',
                          border: '1.5px solid #ea580c',
                          borderRadius: '12px',
                          padding: '18px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <span
                              style={{
                                width: '32px',
                                height: '32px',
                                borderRadius: '8px',
                                background: 'rgba(234, 88, 12, 0.14)',
                                border: '1px solid #ea580c',
                                color: '#ea580c',
                                fontWeight: 900,
                                fontSize: '0.86rem',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                              }}
                            >
                              {pt.number}
                            </span>
                            <span style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#ea580c' }}>
                              {pt.category}
                            </span>
                          </div>
                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              padding: '2px 8px',
                              borderRadius: '999px',
                              background: 'rgba(234, 88, 12, 0.1)',
                              color: '#c2410c',
                              border: '1px solid #ea580c'
                            }}
                          >
                            {pt.status}
                          </span>
                        </div>

                        <div style={{ fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.35 }}>
                          • {pt.title}
                        </div>

                        <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.55, fontWeight: 500 }}>
                          {pt.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
