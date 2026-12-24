import React from 'react';

export default function SRITLogo({ height = 46 }) {
  const boxHeight = Math.round(height + 10);

  return (
    <div
      className="srit-banner-badge"
      style={{
        height: `${boxHeight}px`,
        background: 'rgba(255, 255, 255, 0.96)',
        padding: '4px 12px',
        borderRadius: '14px',
        border: '1px solid rgba(15, 23, 42, 0.10)',
        boxShadow: '0 2px 10px -3px rgba(15, 23, 42, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.96)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        overflow: 'hidden'
      }}
    >
      <img
        src="/srit_banner_logo.png"
        alt="Srinivasa Ramanujan Institute of Technology (SRIT)"
        style={{
          height: `${height}px`,
          width: 'auto',
          maxWidth: '100%',
          display: 'block',
          objectFit: 'contain'
        }}
      />
    </div>
  );
}
