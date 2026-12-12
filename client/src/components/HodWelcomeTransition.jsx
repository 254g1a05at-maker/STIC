import React, { useEffect, useState, useRef, useCallback } from 'react';

/**
 * Formal ceremonial welcome transition exclusively for the Head of the Department.
 * Clean pure-white background framed with refined, smoothly transitioning orange borders.
 */
export default function HodWelcomeTransition({ onComplete }) {
  const [isExiting, setIsExiting] = useState(false);
  const isExitingRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const autoExitRef = useRef(null);
  const exitTimeoutRef = useRef(null);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const handleExit = useCallback(() => {
    if (isExitingRef.current) return;
    isExitingRef.current = true;
    setIsExiting(true);
    if (autoExitRef.current) clearTimeout(autoExitRef.current);
    exitTimeoutRef.current = setTimeout(() => {
      if (onCompleteRef.current) onCompleteRef.current();
    }, 600);
  }, []);

  useEffect(() => {
    autoExitRef.current = setTimeout(() => {
      handleExit();
    }, 3600);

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
        pointerEvents: isExiting ? 'none' : 'auto',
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
        @keyframes hodOrangeBorderPulse {
          0%, 100% {
            border-color: #c2410c;
            box-shadow: 0 0 0 1px rgba(234, 88, 12, 0.14), inset 0 0 0 1px rgba(234, 88, 12, 0.12);
          }
          50% {
            border-color: #fb923c;
            box-shadow: 0 0 24px rgba(249, 115, 22, 0.18), inset 0 0 0 1px rgba(249, 115, 22, 0.2);
          }
        }

        @keyframes hodRibbonFlow {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }

        @keyframes hodHonorRingSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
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

        @keyframes hodOrangeTitleCycle {
          0%, 100% {
            color: #c2410c;
          }
          50% {
            color: #f97316;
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
          100% { width: 180px; opacity: 1; }
        }

        @keyframes hodProgressRun {
          0% { width: 0%; }
          100% { width: 100%; }
        }
      `}</style>

      {/* Top & Bottom Orange Border Bars */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '5px',
          background: 'linear-gradient(90deg, #c2410c 0%, #f97316 35%, #fdba74 50%, #f97316 65%, #c2410c 100%)',
          backgroundSize: '200% 100%',
          animation: 'hodRibbonFlow 3s ease-in-out infinite',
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
          background: 'linear-gradient(90deg, #c2410c 0%, #f97316 35%, #fdba74 50%, #f97316 65%, #c2410c 100%)',
          backgroundSize: '200% 100%',
          animation: 'hodRibbonFlow 3s ease-in-out infinite',
          zIndex: 3
        }}
      />

      {/* Formal Outer & Inner Orange Border Frames on White Background */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: '16px',
          borderRadius: '20px',
          border: '2.5px solid #ea580c',
          animation: 'hodOrangeBorderPulse 3.2s ease-in-out infinite',
          pointerEvents: 'none',
          zIndex: 1
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: '24px',
          borderRadius: '14px',
          border: '1px solid rgba(249, 115, 22, 0.35)',
          pointerEvents: 'none',
          zIndex: 1
        }}
      />

      {/* Central Content on Clean White Background */}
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
          padding: '28px 24px'
        }}
      >
        {/* Institution & Department Pill with Orange Border */}
        <div
          style={{
            animation:
              'hodBadgeIn 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.08s both, hodOrangeBorderPulse 3.2s ease-in-out infinite',
            display: 'inline-flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '8px',
            background: '#ffffff',
            border: '1.5px solid #ea580c',
            padding: '7px 20px',
            borderRadius: '999px',
            color: '#c2410c',
            fontSize: '0.78rem',
            fontWeight: 800,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            marginBottom: '22px'
          }}
        >
          <span>🏛️ Srinivasa Ramanujan Institute of Technology</span>
          <span style={{ opacity: 0.45 }}>•</span>
          <span>CSE Department</span>
        </div>

        {/* Orange Honor Ring + Salute on White */}
        <div
          style={{
            position: 'relative',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '172px',
            height: '172px'
          }}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 180 180"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              animation: 'hodHonorRingSpin 10s linear infinite',
              pointerEvents: 'none'
            }}
          >
            <circle
              cx="90"
              cy="90"
              r="84"
              fill="none"
              stroke="#ea580c"
              strokeOpacity="0.75"
              strokeWidth="2.5"
              strokeDasharray="22 8 6 8"
              strokeLinecap="round"
            />
            <circle cx="90" cy="6" r="3.5" fill="#c2410c" />
            <circle cx="90" cy="174" r="3.5" fill="#fb923c" />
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
                width: '124px',
                height: '124px',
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
                  filter: 'drop-shadow(0 10px 20px rgba(234, 88, 12, 0.22))'
                }}
              />
              <span
                style={{
                  display: 'none',
                  fontSize: '96px',
                  lineHeight: 1,
                  userSelect: 'none',
                  filter: 'drop-shadow(0 10px 20px rgba(234, 88, 12, 0.22))'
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
            animation: 'hodBadgeIn 0.6s ease 0.22s both',
            fontSize: '0.72rem',
            fontWeight: 800,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: '#c2410c',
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
            const isAccentWord = cleanWord === 'head' || cleanWord === 'department';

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
                        animation: isAccentWord
                          ? `hodLetterPop 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275) ${delay}s both, hodOrangeTitleCycle 2.4s ease-in-out ${cleanWord === 'department' ? '-1.2s' : '0s'} infinite`
                          : `hodLetterPop 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275) ${delay}s both`,
                        color: isAccentWord ? '#c2410c' : '#0f172a'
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

        {/* Clean Orange Divider */}
        <div
          aria-hidden="true"
          style={{
            height: '3px',
            borderRadius: '999px',
            background: 'linear-gradient(90deg, #c2410c 0%, #f97316 50%, #c2410c 100%)',
            backgroundSize: '200% 100%',
            animation: 'hodDividerExpand 0.7s ease 0.45s both, hodRibbonFlow 2.6s ease-in-out infinite',
            marginBottom: '14px'
          }}
        />

        {/* Formal Respectful Subtitle */}
        <div
          style={{
            fontSize: 'clamp(0.95rem, 1.9vw, 1.15rem)',
            fontWeight: 600,
            color: '#475569',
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
                      color: '#475569'
                    }}
                  >
                    {char}
                  </span>
                );
              })}
            </span>
          ))}
        </div>

        {/* Orange Progress Bar */}
        <div
          style={{
            width: '260px',
            height: '5px',
            background: '#ffedd5',
            borderRadius: '999px',
            overflow: 'hidden',
            border: '1px solid rgba(234, 88, 12, 0.25)'
          }}
        >
          <div
            style={{
              height: '100%',
              background: 'linear-gradient(90deg, #c2410c, #f97316, #fb923c)',
              backgroundSize: '200% 100%',
              borderRadius: '999px',
              animation: 'hodProgressRun 3.6s linear forwards, hodRibbonFlow 2s ease-in-out infinite'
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
