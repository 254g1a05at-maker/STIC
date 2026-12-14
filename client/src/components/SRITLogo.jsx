import React from 'react';

export default function SRITLogo({ height = 32 }) {
  return (
    <div
      style={{
        height: '38px',
        background: '#ffffff',
        padding: '2px 8px',
        borderRadius: '9px',
        border: '1.5px solid #ea580c',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.1)',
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
          display: 'block',
          objectFit: 'contain'
        }}
      />
    </div>
  );
}
