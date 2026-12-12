import React from 'react';

/**
 * Live 3D revolving & shining cyber-medallion logo featuring VA (front) and VSK (back),
 * surrounded by counter-rotating tech HUD rings and a sweeping holographic glare.
 */
export default function VaVskLiveLogo({ size = 40, compact = false }) {
  return (
    <div
      className={`va-vsk-logo-badge ${compact ? 'is-compact' : ''}`}
      title="VA • VSK"
      aria-label="VA and VSK live animated logo"
    >
      <div
        className="va-vsk-stage"
        style={{ width: `${size}px`, height: `${size}px` }}
      >
        {/* Ambient neon aura */}
        <div className="va-vsk-aura" aria-hidden="true" />

        {/* Outer counter-rotating tech circuit rings */}
        <svg
          className="va-vsk-orbit va-vsk-orbit-outer"
          viewBox="0 0 100 100"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="vaVskRingGrad1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.95" />
              <stop offset="50%" stopColor="#10b981" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#818cf8" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          <circle
            cx="50"
            cy="50"
            r="46"
            fill="none"
            stroke="url(#vaVskRingGrad1)"
            strokeWidth="2.2"
            strokeDasharray="18 8 4 8"
            strokeLinecap="round"
          />
          <circle cx="50" cy="4" r="2.6" fill="#22d3ee" />
          <circle cx="50" cy="96" r="2.2" fill="#10b981" />
        </svg>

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
            stroke="#34d399"
            strokeOpacity="0.55"
            strokeWidth="1.4"
            strokeDasharray="6 10"
            strokeLinecap="round"
          />
          <circle cx="89" cy="50" r="2" fill="#a78bfa" />
        </svg>

        {/* 3D Revolving Medallion Coin (Front: VA, Back: VSK) */}
        <div className="va-vsk-coin">
          {/* FRONT FACE: VA */}
          <div className="va-vsk-face va-vsk-front">
            <svg className="va-vsk-hex-bg" viewBox="0 0 64 64" aria-hidden="true">
              <polygon
                points="32,3 57,17.5 57,46.5 32,61 7,46.5 7,17.5"
                fill="none"
                stroke="rgba(34, 211, 238, 0.45)"
                strokeWidth="1.5"
              />
              <path
                d="M16 14 L22 14 M42 14 L48 14 M16 50 L22 50 M42 50 L48 50"
                stroke="rgba(16, 185, 129, 0.6)"
                strokeWidth="1.5"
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
                points="32,3 57,17.5 57,46.5 32,61 7,46.5 7,17.5"
                fill="none"
                stroke="rgba(16, 185, 129, 0.55)"
                strokeWidth="1.5"
              />
              <path
                d="M14 22 L14 42 M50 22 L50 42"
                stroke="rgba(34, 211, 238, 0.55)"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
            <span className="va-vsk-monogram is-vsk">VSK</span>
            <span className="va-vsk-shine" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Techie Dual-Core Label */}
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
