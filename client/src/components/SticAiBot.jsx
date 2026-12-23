import React, { useState, useEffect, useRef } from 'react';
import { Send, X, Sparkles, RotateCcw, Copy, Check, MessageSquare } from 'lucide-react';
import { api } from '../api';
import {
  normalizeOutcomeMapping,
  countSelectedMappings,
  formatOutcomeMappingLines
} from '../utils/outcomeMapping';

const VIEW_LABELS = {
  login: 'Member Login Page',
  home: 'CSE – STIC MNC Home Showcase',
  dashboard: 'Executive Dashboard',
  members: 'Club Members & Core Team',
  departments: 'Departments & Wings',
  programs: 'Programs & Events',
  'program-detail': 'Program Hub Details',
  coordinators: 'Event Coordinators',
  photos: 'Photo Gallery',
  videos: 'Club Videos & Studio',
  documents: 'Content & Documentation',
  finance: 'Finance & Accounts',
  sponsors: 'Sponsors & Partners',
  social: 'Social Media Hub',
  search: 'Portal Search',
  'activity-log': 'Activity Log & Reports',
  reports: 'Activity Log & Reports',
  settings: 'Club Settings & Security'
};

const IDLE_WAVE_INTERVAL_MS = 3 * 60 * 1000; // 3 minutes
const WAVE_DURATION_MS = 2800;

function formatAiMessageParts(text) {
  const blocks = String(text || '').split(/(```[\s\S]*?```)/g);
  return blocks.map((block, bIdx) => {
    if (block.startsWith('```') && block.endsWith('```')) {
      const inner = block.replace(/^```[^\n]*\n?/, '').replace(/```$/, '');
      return (
        <pre key={bIdx} className="stic-ai-code-block">
          <code>{inner}</code>
        </pre>
      );
    }

    return block.split(/\n/).map((line, lIdx) => {
      const key = `${bIdx}-${lIdx}`;
      if (!line.trim()) return <div key={key} style={{ height: '6px' }} />;

      const renderInline = (str) => {
        const segments = str.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
        return segments.map((seg, sIdx) => {
          if (seg.startsWith('**') && seg.endsWith('**')) {
            return <strong key={sIdx}>{seg.slice(2, -2)}</strong>;
          }
          if (seg.startsWith('`') && seg.endsWith('`')) {
            return <code key={sIdx} className="stic-ai-inline-code">{seg.slice(1, -1)}</code>;
          }
          return seg;
        });
      };

      if (/^#{1,3}\s+/.test(line)) {
        return (
          <div key={key} className="stic-ai-md-heading">
            {renderInline(line.replace(/^#{1,3}\s+/, ''))}
          </div>
        );
      }

      if (/^[-*•]\s+/.test(line.trim())) {
        return (
          <div key={key} className="stic-ai-md-bullet">
            <span style={{ color: '#ea580c', fontWeight: 900 }}>•</span>
            <span>{renderInline(line.trim().replace(/^[-*•]\s+/, ''))}</span>
          </div>
        );
      }

      return (
        <p key={key} style={{ margin: '0 0 6px 0', lineHeight: 1.55 }}>
          {renderInline(line)}
        </p>
      );
    });
  });
}

function SticBotAvatar({ isWaving, size = 28 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      style={{ overflow: 'visible', flexShrink: 0 }}
    >
      {/* Antenna */}
      <line x1="32" y1="6" x2="32" y2="14" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="32" cy="5" r="3.5" fill="#fed7aa" />

      {/* Bot Head */}
      <rect x="13" y="14" width="38" height="28" rx="9" fill="#ffffff" stroke="#c2410c" strokeWidth="2.5" />
      {/* Screen Visor */}
      <rect x="18" y="20" width="28" height="15" rx="5" fill="#0f172a" />
      {/* Eyes */}
      <circle cx="26" cy="27.5" r="3" fill="#fb923c" />
      <circle cx="38" cy="27.5" r="3" fill="#fb923c" />
      {/* Friendly Smile */}
      <path d="M27 32.5 Q32 35.5 37 32.5" stroke="#fdba74" strokeWidth="2" strokeLinecap="round" fill="none" />

      {/* Body */}
      <rect x="20" y="44" width="24" height="14" rx="6" fill="#ffffff" stroke="#c2410c" strokeWidth="2.2" />
      <circle cx="32" cy="51" r="3" fill="#ea580c" />

      {/* Waving Right Hand */}
      <g className={isWaving ? 'stic-bot-hand-waving' : 'stic-bot-hand-idle'}>
        <path
          d="M46 47 C53 43, 57 34, 55 24"
          stroke="#ffffff"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <circle cx="55" cy="22" r="4.5" fill="#fed7aa" stroke="#c2410c" strokeWidth="2" />
      </g>
    </svg>
  );
}

export default function SticAiBot({
  currentView,
  selectedProgramId,
  currentUser,
  isMobile,
  outcomeMapping = null
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isWaving, setIsWaving] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);

  const normalizedOutcomeMapping = normalizeOutcomeMapping(outcomeMapping);
  const outcomeLines = formatOutcomeMappingLines(normalizedOutcomeMapping);
  const outcomeSelectedCount = countSelectedMappings(normalizedOutcomeMapping);
  const outcomeSummaryText = outcomeLines.join('\n');

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const pageTitle = VIEW_LABELS[currentView] || 'STIC Portal';

  // Wave hand once every 3 minutes strictly when bot is NOT in use (closed)
  useEffect(() => {
    if (isOpen) {
      setIsWaving(false);
      return;
    }

    let waveTimeoutId = null;
    const intervalId = setInterval(() => {
      setIsWaving(true);
      waveTimeoutId = setTimeout(() => {
        setIsWaving(false);
      }, WAVE_DURATION_MS);
    }, IDLE_WAVE_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
      if (waveTimeoutId) clearTimeout(waveTimeoutId);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        inputRef.current?.focus();
      }, 60);
    }
  }, [isOpen, messages, sending]);

  const captureCurrentPageSnapshot = () => {
    try {
      const mainEl = document.querySelector('.content-area') || document.querySelector('.split-login-left');
      const raw = mainEl ? mainEl.innerText : '';
      return raw.replace(/\n{3,}/g, '\n\n').trim().slice(0, 3200);
    } catch {
      return '';
    }
  };

  const handleSend = async (overrideText = null) => {
    const textToSend = (overrideText !== null ? overrideText : input).trim();
    if (!textToSend || sending) return;

    const nextMessages = [...messages, { role: 'user', content: textToSend }];
    setMessages(nextMessages);
    if (overrideText === null) setInput('');
    setSending(true);

    try {
      const pageSnapshot = captureCurrentPageSnapshot();
      const res = await api.chatWithSticAi({
        messages: nextMessages,
        currentView,
        selectedProgramId,
        pageTitle,
        pageSnapshot,
        outcomeMapping: normalizedOutcomeMapping,
        outcomeMappingSummary: outcomeSummaryText
      });

      const assistantReply = res?.data?.content || 'I could not generate a response right now.';
      setMessages((prev) => [...prev, { role: 'assistant', content: assistantReply }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: err.message || 'STIC - AI could not respond right now. Please try again in a moment.'
        }
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleCopyReply = (content, idx) => {
    navigator.clipboard.writeText(content);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1800);
  };

  const isLoginPage = currentView === 'login';

  const quickPrompts = isLoginPage
    ? [
        'How do I sign in to STIC Member Portal?',
        'How do I reset my password using @srit.ac.in?',
        'Tell me about CSE - STIC Vision & Objectives',
        'What programs & events does STIC organize?'
      ]
    : [
        `Summarize what is on the ${pageTitle} page`,
        'Suggest a UN SDG Hackathon idea for STIC',
        'How do our events align with Club Objectives?',
        'Draft a formal club event announcement'
      ];

  return (
    <div className={`stic-ai-bot-root ${isMobile ? 'is-mobile' : 'is-desktop'} ${isLoginPage ? 'is-login' : ''}`}>
      {/* Expanded ChatGPT-style Conversation Window */}
      {isOpen && (
        <section className="stic-ai-chat-panel" aria-label="STIC - AI Assistant">
          {/* Header */}
          <header className="stic-ai-chat-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <div className="stic-ai-header-badge">
                <SticBotAvatar isWaving={false} size={26} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-main)' }}>
                    STIC - AI
                  </span>
                  <span className="stic-ai-status-dot" title="Online" />
                </div>
                <div style={{ fontSize: '0.7rem', color: '#ea580c', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Viewing: {pageTitle}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {messages.length > 0 && (
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setMessages([])}
                  title="New Chat"
                  style={{ width: '30px', height: '30px' }}
                >
                  <RotateCcw size={14} />
                </button>
              )}
              <button
                type="button"
                className="btn-icon"
                onClick={() => setIsOpen(false)}
                title="Close STIC - AI"
                style={{ width: '30px', height: '30px' }}
              >
                <X size={16} />
              </button>
            </div>
          </header>

          {/* Chat Feed */}
          <div className="stic-ai-chat-body">
            {messages.length === 0 ? (
              <div className="stic-ai-welcome">
                <div className="stic-ai-welcome-icon">
                  <SticBotAvatar isWaving={false} size={40} />
                </div>
                <h4 style={{ margin: '10px 0 4px 0', fontSize: '0.98rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  Hi {currentUser?.full_name ? currentUser.full_name.split(' ')[0] : 'there'}! I&apos;m STIC - AI
                </h4>
                <p style={{ margin: '0 0 14px 0', fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  I know everything on the <strong>{pageTitle}</strong> page and across CSE–STIC. Ask me anything, just like ChatGPT!
                </p>

                <div className="stic-ai-suggestions">
                  {quickPrompts.map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="stic-ai-suggestion-chip"
                      onClick={() => handleSend(prompt)}
                    >
                      <Sparkles size={13} color="#ea580c" style={{ flexShrink: 0 }} />
                      <span>{prompt}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`stic-ai-msg-row ${msg.role === 'user' ? 'is-user' : 'is-assistant'}`}
                  >
                    <div className={`stic-ai-msg-bubble ${msg.role === 'user' ? 'is-user' : 'is-assistant'}`}>
                      {msg.role === 'assistant' ? (
                        <>
                          <div className="stic-ai-msg-meta">
                            <span style={{ fontWeight: 600, color: '#ea580c', fontSize: '0.72rem' }}>STIC - AI</span>
                            <button
                              type="button"
                              className="stic-ai-copy-btn"
                              onClick={() => handleCopyReply(msg.content, idx)}
                              title="Copy response"
                            >
                              {copiedIdx === idx ? <Check size={12} /> : <Copy size={12} />}
                            </button>
                          </div>
                          <div className="stic-ai-msg-content">{formatAiMessageParts(msg.content)}</div>
                        </>
                      ) : (
                        <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{msg.content}</div>
                      )}
                    </div>
                  </div>
                ))}

                {sending && (
                  <div className="stic-ai-msg-row is-assistant">
                    <div className="stic-ai-msg-bubble is-assistant">
                      <div className="stic-ai-typing">
                        <span /><span /><span />
                      </div>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Input Bar + Live Outcome Mapping Context */}
          <form
            className="stic-ai-chat-footer stic-ai-chat-footer-col"
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
          >
            {!isLoginPage && outcomeSelectedCount > 0 && (
              <div className="stic-ai-outcome-live-strip" data-testid="chatbot-outcome-summary">
                <div className="stic-ai-outcome-live-head">
                  <span>Outcome Mapping Context (Auto-Synced)</span>
                  <span className="stic-ai-outcome-badge">{outcomeSelectedCount} selected</span>
                </div>
                <div className="stic-ai-outcome-live-lines">
                  {outcomeLines.map((line) => (
                    <div key={line} className="stic-ai-outcome-line">{line}</div>
                  ))}
                </div>
              </div>
            )}

            <div className="stic-ai-input-row">
              <textarea
                ref={inputRef}
                rows={1}
                className="stic-ai-input"
                placeholder={`Ask STIC - AI about ${pageTitle} or anything...`}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={sending}
              />
              <button
                type="submit"
                className="stic-ai-send-btn"
                disabled={!input.trim() || sending}
                title="Send message"
              >
                <Send size={16} />
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Floating Bottom Launcher Button with 3-Minute Idle Hand Wave */}
      {!isOpen && isWaving && (
        <div className="stic-ai-wave-callout">
          Hi! Need help? Ask STIC - AI
        </div>
      )}

      <button
        type="button"
        className={`stic-ai-launcher-btn ${isWaving ? 'is-waving' : ''} ${isOpen ? 'is-open' : ''}`}
        onClick={() => {
          setIsOpen((prev) => !prev);
          setIsWaving(false);
        }}
        title="Chat with STIC - AI"
        aria-label="Open STIC - AI Assistant"
      >
        {isOpen ? (
          <MessageSquare size={18} color="#ffffff" />
        ) : (
          <SticBotAvatar isWaving={isWaving} size={28} />
        )}
        <span>STIC - AI</span>
      </button>
    </div>
  );
}
