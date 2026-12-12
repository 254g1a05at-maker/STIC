import React from 'react';

/**
 * Live 3D revolving & shining cyber-reactor medallion featuring VA (front) and VSK (back)
 * in a high-contrast neon crimson / laser-red techie aesthetic.
 */
export default function VaVskLiveLogo({ size = 42, compact = false }) {
  return (
    <div
      className={`va-vsk-logo-badge ${compact ? 'is-compact' : ''}`}
      title="VA × VSK"
      aria-label="VA and VSK live animated crimson logo"
    >
      <div
        className="va-vsk-stage"
        style={{ width: `${size}px`, height: `${size}px` }}
      >
        {/* Ambient crimson plasma aura */}
        <div className="va-vsk-aura" aria-hidden="true" />

        {/* Outer counter-rotating crimson HUD reactor ring */}
        <svg
          className="va-vsk-orbit va-vsk-orbit-outer"
          viewBox="0 0 100 100"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="vaVskRedRing1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ff1e42" stopOpacity="1" />
              <stop offset="45%" stopColor="#fb7185" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#ff4d6d" stopOpacity="1" />
            </linearGradient>
          </defs>
          <circle
            cx="50"
            cy="50"
            r="46"
            fill="none"
            stroke="url(#vaVskRedRing1)"
            strokeWidth="2.6"
            strokeDasharray="22 7 6 7"
            strokeLinecap="round"
          />
          {/* Cardinal laser ticks */}
          <path
            d="M50 1 L50 7 M50 93 L50 99 M1 50 L7 50 M93 50 L99 50"
            stroke="#fda4af"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="50" cy="4" r="3" fill="#ff2a4b" />
          <circle cx="50" cy="96" r="2.6" fill="#fda4af" />
        </svg>

        {/* Inner counter-rotating precision circuit ring */}
        <svg
          className="va-vsk-orbit va-vsk-orbit-inner"
          viewBox="0 0 100 100"
          aria-hidden="true"
        >
          <circle
            cx="50"
            cy="50"
            r="39"
            fill="none"
            stroke="#ff3b5c"
            strokeOpacity="0.72"
            strokeWidth="1.6"
            strokeDasharray="8 9"
            strokeLinecap="round"
          />
          <circle cx="89" cy="50" r="2.4" fill="#ffedd5" />
          <circle cx="11" cy="50" r="2.2" fill="#ff1e42" />
        </svg>

        {/* 3D Revolving Crimson Medallion Coin (Front: VA, Back: VSK) */}
        <div className="va-vsk-coin">
          {/* FRONT FACE: VA */}
          <div className="va-vsk-face va-vsk-front">
            <svg className="va-vsk-hex-bg" viewBox="0 0 64 64" aria-hidden="true">
              <polygon
                points="32,4 56,18 56,46 32,60 8,46 8,18"
                fill="none"
                stroke="rgba(255, 59, 92, 0.62)"
                strokeWidth="1.6"
              />
              <path
                d="M14 14 L21 14 M43 14 L50 14 M14 50 L21 50 M43 50 L50 50"
                stroke="rgba(253, 164, 175, 0.78)"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            <span className="va-vsk-monogram">VA</span>
            <span className="va-vsk-shine" aria-hidden="true" />
          </div>

          {/* BACK FACE: VSK */}
          <div className="va-vsk-face va-vsk-back">
            <svg className="va-vsk-hex-bg" viewBox="0 0 64 64" aria-hidden="true">
              <polygon
                points="32,4 56,18 56,46 32,60 8,46 8,18"
                fill="none"
                stroke="rgba(251, 113, 133, 0.72)"
                strokeWidth="1.6"
              />
              <path
                d="M13 22 L13 42 M51 22 L51 42"
                stroke="rgba(255, 42, 75, 0.85)"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            <span className="va-vsk-monogram is-vsk">VSK</span>
            <span className="va-vsk-shine" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Catchy Crimson Tech Label */}
      <div className="va-vsk-label-group">
        <span className="va-vsk-code-tag">
          <span className="va-vsk-token">VA</span>
          <span className="va-vsk-sep">×</span>
          <span className="va-vsk-token">VSK</span>
        </span>
        <span className="va-vsk-pulse-dot" aria-hidden="true" />
      </div>
    </div>
  );
}
