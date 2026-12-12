import React, { useEffect, useState, useRef, useCallback } from 'react';

/**
 * Formal ceremonial welcome transition exclusively for the Head of the Department,
 * featuring a dignified Emerald Green – Pearl White – Royal Crimson palette
 * with smooth flowing color transitions, honor rings around the salute, and crisp typography.
 */
export default function HodWelcomeTransition({ onComplete }) {
  const [isExiting, setIsExiting] = useState(false);
  const autoExitRef = useRef(null);
  const exitTimeoutRef = useRef(null);

  const handleExit = useCallback(() => {
    if (isExiting) return;
    setIsExiting(true);
    if (autoExitRef.current) clearTimeout(autoExitRef.current);
    exitTimeoutRef.current = setTimeout(() => {
      if (onComplete) onComplete();
    }, 600);
  }, [isExiting, onComplete]);

  useEffect(() => {
    autoExitRef.current = setTimeout(() => {
      handleExit();
    }, 3800);

    return () => {
      if (autoExitRef.current) clearTimeout(autoExitRef.current);
      if (exitTimeoutRef.current) clearTimeout(exitTimeoutRef.current);
    };
  }, [handleExit]);

  const titleText = 'Welcome back, Head of the Department';
  const subtitleText = 'It is an honour & privilege to have you';

  return (
    <div
      onClick={handleExit}
      className="hod-ceremonial-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: '#ffffff',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        overflow: 'hidden',
        userSelect: 'none',
        opacity: isExiting ? 0 : 1,
        transform: isExiting ? 'scale(1.025)' : 'scale(1)',
        transition: 'opacity 0.6s cubic-bezier(0.16, 1, 0.3, 1), transform 0.6s cubic-bezier(0.16, 1, 0.3, 1)',
        boxSizing: 'border-box',
        padding: '28px',
        willChange: 'opacity, transform'
      }}
    >
      <style>{`
        @keyframes hodTriAuraShift {
          0%, 100% {
            background-position: 0% 50%;
            opacity: 0.92;
          }
          50% {
            background-position: 100% 50%;
            opacity: 1;
          }
        }

        @keyframes hodGreenOrbDrift {
          0%, 100% {
            transform: translate(0px, 0px) scale(1);
            opacity: 0.85;
          }
          50% {
            transform: translate(36px, 24px) scale(1.08);
            opacity: 1;
          }
        }

        @keyframes hodRedOrbDrift {
          0%, 100% {
            transform: translate(0px, 0px) scale(1);
            opacity: 0.85;
          }
          50% {
            transform: translate(-36px, -24px) scale(1.08);
            opacity: 1;
          }
        }

        @keyframes hodRibbonFlow {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }

        @keyframes hodBadgeBorderCycle {
          0%, 100% {
            border-color: rgba(21, 128, 61, 0.45);
            box-shadow: 0 4px 20px rgba(21, 128, 61, 0.12), inset 0 1px 0 #ffffff;
          }
          50% {
            border-color: rgba(185, 28, 28, 0.45);
            box-shadow: 0 4px 20px rgba(185, 28, 28, 0.12), inset 0 1px 0 #ffffff;
          }
        }

        @keyframes hodHonorRingSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        @keyframes hodHonorRingCounter {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }

        @keyframes hodSalutePop {
          0% {
            transform: scale(0) rotate(-14deg);
            opacity: 0;
          }
          55% {
            transform: scale(1.14) rotate(3deg);
            opacity: 1;
          }
          78% {
            transform: scale(0.96) rotate(-1.5deg);
          }
          100% {
            transform: scale(1) rotate(0deg);
            opacity: 1;
          }
        }

        @keyframes hodFloatGentle {
          0%, 100% {
            transform: translateY(0px);
          }
          50% {
            transform: translateY(-5px);
          }
        }

        @keyframes hodLetterPop {
          0% {
            transform: translateY(22px) scale(0.45);
            opacity: 0;
          }
          65% {
            transform: translateY(-3px) scale(1.08);
            opacity: 1;
          }
          85% {
            transform: translateY(1px) scale(0.98);
          }
          100% {
            transform: translateY(0) scale(1);
            opacity: 1;
          }
        }

        @keyframes hodTitleAccentCycle {
          0%, 100% {
            color: #15803d;
            text-shadow: 0 2px 14px rgba(21, 128, 61, 0.18);
          }
          48% {
            color: #047857;
            text-shadow: 0 2px 14px rgba(4, 120, 87, 0.18);
          }
          75% {
            color: #b91c1c;
            text-shadow: 0 2px 14px rgba(185, 28, 28, 0.2);
          }
        }

        @keyframes hodSubLetterPop {
          0% {
            transform: translateY(14px) scale(0.6);
            opacity: 0;
          }
          70% {
            transform: translateY(-2px) scale(1.05);
            opacity: 1;
          }
          100% {
            transform: translateY(0) scale(1);
            opacity: 1;
          }
        }

        @keyframes hodBadgeIn {
          0% { opacity: 0; transform: translateY(-8px) scale(0.92); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }

        @keyframes hodDividerExpand {
          0% { width: 0px; opacity: 0; }
          100% { width: 160px; opacity: 1; }
        }

        @keyframes hodProgressRun {
          0% { width: 0%; }
          100% { width: 100%; }
        }
      `}</style>

      {/* Flowing Emerald Green – Pearl White – Royal Crimson Ceremonial Backdrop */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(125deg, rgba(22, 163, 74, 0.18) 0%, rgba(255, 255, 255, 0.96) 36%, rgba(255, 255, 255, 0.98) 50%, rgba(255, 255, 255, 0.96) 64%, rgba(185, 28, 28, 0.18) 100%)',
          backgroundSize: '200% 200%',
          animation: 'hodTriAuraShift 5.5s ease-in-out infinite',
          pointerEvents: 'none',
          zIndex: 0
        }}
      />

      {/* Left/Top Emerald Green Soft Ceremonial Wash */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '-140px',
          left: '-120px',
          width: '540px',
          height: '540px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(21, 128, 61, 0.22) 0%, rgba(16, 185, 129, 0.08) 45%, rgba(255, 255, 255, 0) 72%)',
          filter: 'blur(18px)',
          animation: 'hodGreenOrbDrift 6s ease-in-out infinite',
          pointerEvents: 'none',
          zIndex: 0
        }}
      />

      {/* Right/Bottom Royal Crimson Soft Ceremonial Wash */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          bottom: '-140px',
          right: '-120px',
          width: '540px',
          height: '540px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(185, 28, 28, 0.2) 0%, rgba(220, 38, 38, 0.08) 45%, rgba(255, 255, 255, 0) 72%)',
          filter: 'blur(18px)',
          animation: 'hodRedOrbDrift 6s ease-in-out infinite',
          pointerEvents: 'none',
          zIndex: 0
        }}
      />

      {/* Top & Bottom Formal Tricolor (Green · White · Red) Ceremonial Ribbons */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '5px',
          background: 'linear-gradient(90deg, #15803d 0%, #22c55e 25%, #f8fafc 50%, #ef4444 75%, #991b1b 100%)',
          backgroundSize: '200% 100%',
          animation: 'hodRibbonFlow 5s ease-in-out infinite',
          zIndex: 3
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: '5px',
          background: 'linear-gradient(90deg, #991b1b 0%, #ef4444 25%, #f8fafc 50%, #22c55e 75%, #15803d 100%)',
          backgroundSize: '200% 100%',
          animation: 'hodRibbonFlow 5s ease-in-out infinite',
          zIndex: 3
        }}
      />

      {/* Subtle Formal Inner Honor Frame */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: '18px',
          borderRadius: '18px',
          border: '1px solid rgba(15, 23, 42, 0.07)',
          boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.85)',
          pointerEvents: 'none',
          zIndex: 1
        }}
      />

      {/* Central Ceremonial Card / Stage */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          maxWidth: '880px',
          margin: '0 auto',
          padding: '32px 24px'
        }}
      >
        {/* Institution & Department Crest Pill */}
        <div
          style={{
            animation:
              'hodBadgeIn 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.08s both, hodBadgeBorderCycle 4.2s ease-in-out infinite',
            display: 'inline-flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '8px',
            background: 'rgba(255, 255, 255, 0.92)',
            backdropFilter: 'blur(8px)',
            border: '1.5px solid rgba(21, 128, 61, 0.4)',
            padding: '7px 20px',
            borderRadius: '999px',
            color: '#0f172a',
            fontSize: '0.78rem',
            fontWeight: 800,
            letterSpacing: '0.09em',
            textTransform: 'uppercase',
            marginBottom: '26px'
          }}
        >
          <span style={{ color: '#15803d' }}>🏛️ Srinivasa Ramanujan Institute of Technology</span>
          <span style={{ color: '#94a3b8' }}>•</span>
          <span style={{ color: '#b91c1c' }}>CSE Department</span>
        </div>

        {/* Respectful Ceremonial Halo + Salute */}
        <div
          style={{
            position: 'relative',
            marginBottom: '22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '176px',
            height: '176px'
          }}
        >
          {/* Soft White-Green-Red Radial Aura */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: '4px',
              borderRadius: '50%',
              background:
                'radial-gradient(circle, rgba(255, 255, 255, 0.95) 28%, rgba(22, 163, 74, 0.16) 58%, rgba(185, 28, 28, 0.16) 80%, transparent 100%)',
              filter: 'blur(8px)',
              pointerEvents: 'none'
            }}
          />

          {/* Outer Rotating Emerald-White-Crimson Honor Ring */}
          <svg
            aria-hidden="true"
            viewBox="0 0 180 180"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              animation: 'hodHonorRingSpin 16s linear infinite',
              pointerEvents: 'none'
            }}
          >
            <defs>
              <linearGradient id="hodHonorRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#15803d" stopOpacity="0.85" />
                <stop offset="50%" stopColor="#cbd5e1" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#b91c1c" stopOpacity="0.85" />
              </linearGradient>
            </defs>
            <circle
              cx="90"
              cy="90"
              r="84"
              fill="none"
              stroke="url(#hodHonorRingGrad)"
              strokeWidth="2"
              strokeDasharray="16 8 4 8"
              strokeLinecap="round"
            />
          </svg>

          {/* Inner Counter-Rotating Precision Seal Ring */}
          <svg
            aria-hidden="true"
            viewBox="0 0 180 180"
            style={{
              position: 'absolute',
              inset: '10px',
              width: 'calc(100% - 20px)',
              height: 'calc(100% - 20px)',
              animation: 'hodHonorRingCounter 12s linear infinite',
              pointerEvents: 'none'
            }}
          >
            <circle
              cx="90"
              cy="90"
              r="84"
              fill="none"
              stroke="rgba(15, 23, 42, 0.14)"
              strokeWidth="1.2"
              strokeDasharray="3 7"
            />
          </svg>

          {/* Popping Salute Icon */}
          <div
            style={{
              animation: 'hodSalutePop 0.85s cubic-bezier(0.175, 0.885, 0.32, 1.275) 0.15s both',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
              zIndex: 2
            }}
          >
            <div
              style={{
                animation: 'hodFloatGentle 3.2s ease-in-out 1s infinite',
                width: '126px',
                height: '126px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'transparent'
              }}
            >
              <img
                src="/hod_salute.png?v=apple_salute"
                alt="🫡"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  if (e.currentTarget.nextSibling) {
                    e.currentTarget.nextSibling.style.display = 'block';
                  }
                }}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  background: 'transparent',
                  filter: 'drop-shadow(0 10px 20px rgba(15, 23, 42, 0.18))'
                }}
              />
              <span
                style={{
                  display: 'none',
                  fontSize: '96px',
                  lineHeight: 1,
                  userSelect: 'none',
                  filter: 'drop-shadow(0 10px 20px rgba(15, 23, 42, 0.18))'
                }}
              >
                🫡
              </span>
            </div>
          </div>
        </div>

        {/* Respectful Micro-Header */}
        <span
          style={{
            animation: 'hodBadgeIn 0.6s ease 0.25s both',
            fontSize: '0.72rem',
            fontWeight: 700,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: '#475569',
            marginBottom: '10px'
          }}
        >
          With Highest Regards · Executive Welcome
        </span>

        {/* Formal Title: "Welcome back, Head of the Department" */}
        <h1
          style={{
            margin: '0 0 14px 0',
            fontSize: 'clamp(1.38rem, 3.3vw, 2.25rem)',
            fontWeight: 900,
            color: '#0f172a',
            letterSpacing: '-0.02em',
            lineHeight: 1.25,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '0.25em',
            maxWidth: '920px'
          }}
        >
          {titleText.split(' ').map((word, wordIdx) => {
            const cleanWord = word.replace(/[^a-z]/gi, '').toLowerCase();
            const isGreenWord = cleanWord === 'head';
            const isRedWord = cleanWord === 'department';
            const isCyclingAccent = isGreenWord || isRedWord;

            return (
              <span
                key={wordIdx}
                style={{
                  display: 'inline-flex',
                  whiteSpace: 'nowrap',
                  overflow: 'visible'
                }}
              >
                {word.split('').map((char, charIdx) => {
                  const globalIdx = wordIdx * 9 + charIdx;
                  const delay = 0.32 + globalIdx * 0.025;
                  return (
                    <span
                      key={charIdx}
                      style={{
                        display: 'inline-block',
                        animation: isCyclingAccent
                          ? `hodLetterPop 0.65s cubic-bezier(0.175, 0.885, 0.32, 1.275) ${delay}s both, hodTitleAccentCycle 4.6s ease-in-out ${isRedWord ? '-2.3s' : '0s'} infinite`
                          : `hodLetterPop 0.65s cubic-bezier(0.175, 0.885, 0.32, 1.275) ${delay}s both`,
                        color: isGreenWord ? '#15803d' : isRedWord ? '#b91c1c' : '#0f172a'
                      }}
                    >
                      {char}
                    </span>
                  );
                })}
              </span>
            );
          })}
        </h1>

        {/* Ornamental Green · White · Red Divider */}
        <div
          aria-hidden="true"
          style={{
            height: '2.5px',
            borderRadius: '999px',
            background: 'linear-gradient(90deg, #15803d 0%, #22c55e 28%, #e2e8f0 50%, #ef4444 72%, #b91c1c 100%)',
            backgroundSize: '200% 100%',
            animation: 'hodDividerExpand 0.8s ease 0.55s both, hodRibbonFlow 4.5s ease-in-out infinite',
            marginBottom: '14px'
          }}
        />

        {/* Formal Respectful Subtitle */}
        <div
          style={{
            fontSize: 'clamp(0.95rem, 1.9vw, 1.15rem)',
            fontWeight: 600,
            color: '#334155',
            letterSpacing: '0.015em',
            margin: '0 0 26px 0',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '0.28em'
          }}
        >
          {subtitleText.split(' ').map((word, wordIdx) => (
            <span
              key={wordIdx}
              style={{
                display: 'inline-flex',
                whiteSpace: 'nowrap'
              }}
            >
              {word.split('').map((char, charIdx) => {
                const delay = 0.88 + (wordIdx * 5 + charIdx) * 0.025;
                return (
                  <span
                    key={charIdx}
                    style={{
                      display: 'inline-block',
                      animation: `hodSubLetterPop 0.52s cubic-bezier(0.175, 0.885, 0.32, 1.275) ${delay}s both`,
                      color: '#334155'
                    }}
                  >
                    {char}
                  </span>
                );
              })}
            </span>
          ))}
        </div>

        {/* Tricolor (Green · White · Crimson) Smooth Progress Bar */}
        <div
          style={{
            width: '260px',
            height: '5px',
            background: 'rgba(226, 232, 240, 0.85)',
            borderRadius: '999px',
            overflow: 'hidden',
            boxShadow: 'inset 0 1px 2px rgba(15, 23, 42, 0.08)'
          }}
        >
          <div
            style={{
              height: '100%',
              background: 'linear-gradient(90deg, #15803d 0%, #22c55e 32%, #f8fafc 50%, #ef4444 68%, #b91c1c 100%)',
              backgroundSize: '200% 100%',
              borderRadius: '999px',
              animation: 'hodProgressRun 3.8s linear forwards, hodRibbonFlow 2.6s ease-in-out infinite'
            }}
          />
        </div>

        {/* Click to Skip Hint */}
        <p
          style={{
            marginTop: '14px',
            fontSize: '0.76rem',
            color: '#64748b',
            fontWeight: 600,
            letterSpacing: '0.04em'
          }}
        >
          Click anywhere to enter dashboard immediately • Initializing executive portal...
        </p>
      </div>
    </div>
  );
}
