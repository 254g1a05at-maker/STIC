import React, { useEffect, useState, useRef, useCallback } from 'react';

/**
 * Formal ceremonial welcome transition exclusively for the Head of the Department.
 * Features vivid, unmistakable Emerald Green – Silk White – Royal Crimson Red
 * sweeping color transitions around a crisp white executive honor plaque.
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
    }, 4200);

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
        background: 'linear-gradient(135deg, #065f46 0%, #16a34a 22%, #ffffff 50%, #dc2626 78%, #7f1d1d 100%)',
        backgroundSize: '260% 260%',
        animation: 'hodTriBackdropSweep 3.8s ease-in-out infinite',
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
        padding: '24px',
        willChange: 'opacity, transform, background-position'
      }}
    >
      <style>{`
        @keyframes hodTriBackdropSweep {
          0% {
            background-position: 0% 50%;
          }
          50% {
            background-position: 100% 50%;
          }
          100% {
            background-position: 0% 50%;
          }
        }

        @keyframes hodWaveSweepLeft {
          0%, 100% {
            transform: translate(-18%, -12%) scale(1);
            opacity: 0.72;
          }
          50% {
            transform: translate(12%, 10%) scale(1.16);
            opacity: 0.92;
          }
        }

        @keyframes hodWaveSweepRight {
          0%, 100% {
            transform: translate(18%, 12%) scale(1);
            opacity: 0.72;
          }
          50% {
            transform: translate(-12%, -10%) scale(1.16);
            opacity: 0.92;
          }
        }

        @keyframes hodRibbonFlow {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }

        @keyframes hodCardHaloCycle {
          0%, 100% {
            box-shadow:
              0 24px 70px rgba(6, 95, 70, 0.34),
              0 0 0 2px rgba(22, 163, 74, 0.55),
              inset 0 0 28px rgba(22, 163, 74, 0.08);
          }
          50% {
            box-shadow:
              0 24px 70px rgba(153, 27, 27, 0.34),
              0 0 0 2px rgba(220, 38, 38, 0.55),
              inset 0 0 28px rgba(220, 38, 38, 0.08);
          }
        }

        @keyframes hodBadgeColorCycle {
          0%, 100% {
            background: rgba(220, 252, 231, 0.92);
            border-color: rgba(21, 128, 61, 0.6);
            box-shadow: 0 4px 16px rgba(21, 128, 61, 0.18);
          }
          50% {
            background: rgba(254, 226, 226, 0.92);
            border-color: rgba(185, 28, 28, 0.6);
            box-shadow: 0 4px 16px rgba(185, 28, 28, 0.18);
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
            text-shadow: 0 2px 16px rgba(22, 163, 74, 0.32);
          }
          50% {
            color: #b91c1c;
            text-shadow: 0 2px 16px rgba(220, 38, 38, 0.34);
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
          100% { width: 220px; opacity: 1; }
        }

        @keyframes hodProgressRun {
          0% { width: 0%; }
          100% { width: 100%; }
        }
      `}</style>

      {/* Bold Emerald Green Flowing Wave (Top-Left) */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '-18%',
          left: '-14%',
          width: '62vw',
          height: '62vw',
          maxWidth: '760px',
          maxHeight: '760px',
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(22, 163, 74, 0.72) 0%, rgba(5, 150, 105, 0.42) 45%, rgba(255, 255, 255, 0) 74%)',
          filter: 'blur(34px)',
          animation: 'hodWaveSweepLeft 3.6s ease-in-out infinite',
          pointerEvents: 'none',
          zIndex: 0
        }}
      />

      {/* Bold Royal Crimson Red Flowing Wave (Bottom-Right) */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          bottom: '-18%',
          right: '-14%',
          width: '62vw',
          height: '62vw',
          maxWidth: '760px',
          maxHeight: '760px',
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(220, 38, 38, 0.72) 0%, rgba(153, 27, 27, 0.42) 45%, rgba(255, 255, 255, 0) 74%)',
          filter: 'blur(34px)',
          animation: 'hodWaveSweepRight 3.6s ease-in-out infinite',
          pointerEvents: 'none',
          zIndex: 0
        }}
      />

      {/* Top & Bottom Bold Flowing Tricolor Ribbons (Green · White · Red) */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '7px',
          background: 'linear-gradient(90deg, #15803d 0%, #22c55e 22%, #ffffff 50%, #ef4444 78%, #991b1b 100%)',
          backgroundSize: '200% 100%',
          animation: 'hodRibbonFlow 2.8s ease-in-out infinite',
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
          height: '7px',
          background: 'linear-gradient(90deg, #991b1b 0%, #ef4444 22%, #ffffff 50%, #22c55e 78%, #15803d 100%)',
          backgroundSize: '200% 100%',
          animation: 'hodRibbonFlow 2.8s ease-in-out infinite',
          zIndex: 3
        }}
      />

      {/* Crisp White Executive Ceremonial Honor Plaque */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          maxWidth: '840px',
          width: '100%',
          margin: '0 auto',
          padding: 'clamp(26px, 4vw, 44px) clamp(20px, 4vw, 48px)',
          borderRadius: '26px',
          background: 'rgba(255, 255, 255, 0.94)',
          backdropFilter: 'blur(18px)',
          WebkitBackdropFilter: 'blur(18px)',
          animation: 'hodCardHaloCycle 3.2s ease-in-out infinite'
        }}
      >
        {/* Top Ornamental Tricolor Strip inside Card */}
        <div
          aria-hidden="true"
          style={{
            width: '120px',
            height: '4px',
            borderRadius: '999px',
            background: 'linear-gradient(90deg, #15803d 0%, #ffffff 50%, #b91c1c 100%)',
            backgroundSize: '200% 100%',
            animation: 'hodRibbonFlow 2.6s ease-in-out infinite',
            marginBottom: '20px',
            boxShadow: '0 2px 8px rgba(15, 23, 42, 0.1)'
          }}
        />

        {/* Institution & Department Crest Pill with Color Transition */}
        <div
          style={{
            animation:
              'hodBadgeIn 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.08s both, hodBadgeColorCycle 3.2s ease-in-out infinite',
            display: 'inline-flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '8px',
            border: '1.5px solid rgba(21, 128, 61, 0.55)',
            padding: '7px 20px',
            borderRadius: '999px',
            color: '#0f172a',
            fontSize: '0.78rem',
            fontWeight: 800,
            letterSpacing: '0.09em',
            textTransform: 'uppercase',
            marginBottom: '22px'
          }}
        >
          <span style={{ color: '#14532d' }}>🏛️ Srinivasa Ramanujan Institute of Technology</span>
          <span style={{ color: '#64748b' }}>•</span>
          <span style={{ color: '#991b1b' }}>CSE Department</span>
        </div>

        {/* Respectful Ceremonial Halo + Salute */}
        <div
          style={{
            position: 'relative',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '176px',
            height: '176px'
          }}
        >
          {/* Vivid Emerald–White–Crimson Aura Behind Salute */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: '2px',
              borderRadius: '50%',
              background:
                'radial-gradient(circle, rgba(255, 255, 255, 0.95) 26%, rgba(22, 163, 74, 0.32) 56%, rgba(220, 38, 38, 0.32) 82%, transparent 100%)',
              filter: 'blur(10px)',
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
              animation: 'hodHonorRingSpin 8s linear infinite',
              pointerEvents: 'none'
            }}
          >
            <defs>
              <linearGradient id="hodHonorRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#15803d" stopOpacity="1" />
                <stop offset="48%" stopColor="#f1f5f9" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#dc2626" stopOpacity="1" />
              </linearGradient>
            </defs>
            <circle
              cx="90"
              cy="90"
              r="84"
              fill="none"
              stroke="url(#hodHonorRingGrad)"
              strokeWidth="3.2"
              strokeDasharray="24 8 6 8"
              strokeLinecap="round"
            />
            <circle cx="90" cy="6" r="4" fill="#15803d" />
            <circle cx="90" cy="174" r="4" fill="#dc2626" />
          </svg>

          {/* Inner Counter-Rotating Crimson/Emerald Precision Ring */}
          <svg
            aria-hidden="true"
            viewBox="0 0 180 180"
            style={{
              position: 'absolute',
              inset: '12px',
              width: 'calc(100% - 24px)',
              height: 'calc(100% - 24px)',
              animation: 'hodHonorRingCounter 6s linear infinite',
              pointerEvents: 'none'
            }}
          >
            <circle
              cx="90"
              cy="90"
              r="84"
              fill="none"
              stroke="rgba(185, 28, 28, 0.45)"
              strokeWidth="1.8"
              strokeDasharray="6 10"
              strokeLinecap="round"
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
                animation: 'hodFloatGentle 3s ease-in-out 1s infinite',
                width: '122px',
                height: '122px',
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
                  filter: 'drop-shadow(0 10px 20px rgba(15, 23, 42, 0.22))'
                }}
              />
              <span
                style={{
                  display: 'none',
                  fontSize: '94px',
                  lineHeight: 1,
                  userSelect: 'none',
                  filter: 'drop-shadow(0 10px 20px rgba(15, 23, 42, 0.22))'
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
            fontSize: '0.74rem',
            fontWeight: 800,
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
                  const delay = 0.28 + globalIdx * 0.022;
                  return (
                    <span
                      key={charIdx}
                      style={{
                        display: 'inline-block',
                        animation: isCyclingAccent
                          ? `hodLetterPop 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275) ${delay}s both, hodTitleAccentCycle 2.4s ease-in-out ${isRedWord ? '-1.2s' : '0s'} infinite`
                          : `hodLetterPop 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275) ${delay}s both`,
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

        {/* Ornamental Flowing Green · White · Red Divider */}
        <div
          aria-hidden="true"
          style={{
            height: '3.5px',
            borderRadius: '999px',
            background: 'linear-gradient(90deg, #15803d 0%, #22c55e 24%, #ffffff 50%, #ef4444 76%, #b91c1c 100%)',
            backgroundSize: '200% 100%',
            animation: 'hodDividerExpand 0.7s ease 0.45s both, hodRibbonFlow 2.6s ease-in-out infinite',
            marginBottom: '14px',
            boxShadow: '0 1px 6px rgba(15, 23, 42, 0.1)'
          }}
        />

        {/* Formal Respectful Subtitle */}
        <div
          style={{
            fontSize: 'clamp(0.95rem, 1.9vw, 1.15rem)',
            fontWeight: 700,
            color: '#1e293b',
            letterSpacing: '0.015em',
            margin: '0 0 24px 0',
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
                const delay = 0.82 + (wordIdx * 5 + charIdx) * 0.022;
                return (
                  <span
                    key={charIdx}
                    style={{
                      display: 'inline-block',
                      animation: `hodSubLetterPop 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275) ${delay}s both`,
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

        {/* Vivid Tricolor (Green · White · Crimson) Smooth Progress Bar */}
        <div
          style={{
            width: '280px',
            height: '6px',
            background: 'rgba(226, 232, 240, 0.9)',
            borderRadius: '999px',
            overflow: 'hidden',
            boxShadow: 'inset 0 1px 2px rgba(15, 23, 42, 0.12)'
          }}
        >
          <div
            style={{
              height: '100%',
              background: 'linear-gradient(90deg, #15803d 0%, #22c55e 28%, #f8fafc 50%, #ef4444 72%, #b91c1c 100%)',
              backgroundSize: '200% 100%',
              borderRadius: '999px',
              animation: 'hodProgressRun 4.2s linear forwards, hodRibbonFlow 2s ease-in-out infinite'
            }}
          />
        </div>

        {/* Click to Skip Hint */}
        <p
          style={{
            marginTop: '14px',
            fontSize: '0.76rem',
            color: '#475569',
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
