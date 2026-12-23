import React from 'react';

/**
 * Flowing 3D translucent orange & pearl glass ribbons rendered behind UI surfaces
 * when Liquid Glass mode is active. Uses GPU-friendly layers and reduced-motion support.
 */
export default function LiquidGlassBackdrop() {
  return (
    <div className="liquid-glass-backdrop" aria-hidden="true">
      <div className="liquid-orb liquid-orb-1" />
      <div className="liquid-orb liquid-orb-2" />
      <div className="liquid-orb liquid-orb-3" />

      <svg
        className="liquid-ribbons-svg"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <linearGradient id="sticRibbonOrangeA" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ea580c" stopOpacity="0.34" />
            <stop offset="45%" stopColor="#fb923c" stopOpacity="0.22" />
            <stop offset="80%" stopColor="#fed7aa" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.16" />
          </linearGradient>

          <linearGradient id="sticRibbonOrangeB" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#f97316" stopOpacity="0.28" />
            <stop offset="50%" stopColor="#ea580c" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#ffedd5" stopOpacity="0.3" />
          </linearGradient>

          <linearGradient id="sticRibbonHighlight" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.05" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.08" />
          </linearGradient>
        </defs>

        {/* Primary Flowing Upper 3D Glass Ribbon */}
        <g className="liquid-ribbon-layer liquid-ribbon-1">
          <path
            d="M-120,210 C180,60 440,320 760,180 C1060,50 1280,220 1560,90 L1560,235 C1280,350 1050,190 760,315 C440,455 170,200 -120,340 Z"
            fill="url(#sticRibbonOrangeA)"
          />
          <path
            d="M-120,210 C180,60 440,320 760,180 C1060,50 1280,220 1560,90"
            fill="none"
            stroke="url(#sticRibbonHighlight)"
            strokeWidth="2.5"
          />
        </g>

        {/* Secondary Cross-Sweeping Mid-Canvas Ribbon */}
        <g className="liquid-ribbon-layer liquid-ribbon-2">
          <path
            d="M-160,640 C160,460 460,720 820,560 C1140,415 1320,610 1580,470 L1580,615 C1320,745 1130,555 820,695 C460,855 160,605 -160,775 Z"
            fill="url(#sticRibbonOrangeB)"
          />
          <path
            d="M-160,640 C160,460 460,720 820,560 C1140,415 1320,610 1580,470"
            fill="none"
            stroke="url(#sticRibbonHighlight)"
            strokeWidth="2"
          />
        </g>

        {/* Tertiary Lower Pearl-Orange Specular Wave */}
        <g className="liquid-ribbon-layer liquid-ribbon-3">
          <path
            d="M120,960 C420,740 720,860 1040,710 C1240,615 1410,670 1560,590 L1560,715 C1400,790 1240,735 1040,825 C730,965 440,855 180,990 Z"
            fill="url(#sticRibbonOrangeA)"
          />
        </g>
      </svg>
    </div>
  );
}
