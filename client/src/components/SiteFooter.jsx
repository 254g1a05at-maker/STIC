import React from 'react';

/**
 * Shared compact footer displaying handwritten animated creator credits
 * (cyan glow for Vazeer Aman, purple glow for Sai Venkata Krutheek) and STIC copyright.
 */
export default function SiteFooter({ compact = false }) {
  return (
    <footer className={`site-footer no-print ${compact ? 'is-compact' : ''}`}>
      <div className="site-footer-credits">
        <span className="site-footer-kicker">CRAFTED WITH PASSION</span>
        <p className="site-footer-title">Designed &amp; Developed by</p>
        <p className="site-footer-names">
          <span className="creator-name creator-cyan">Vazeer Aman</span>
          <span className="creator-amp">&amp;</span>
          <span className="creator-name creator-purple">Sai Venkata Krutheek</span>
        </p>
      </div>

      <p className="site-footer-copy">© 2026 STIC – SRIT. All Rights Reserved.</p>
    </footer>
  );
}
