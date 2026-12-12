import React from 'react';
import VaVskLiveLogo from './VaVskLiveLogo';

/**
 * Shared footer displaying developer credits with animated cyan/purple glows,
 * the live revolving crimson VA × VSK medallion, and STIC copyright notice.
 */
export default function SiteFooter({ compact = false }) {
  return (
    <footer className={`site-footer no-print ${compact ? 'is-compact' : ''}`}>
      <div className="site-footer-credits">
        <span className="site-footer-kicker">CRAFTED WITH PASSION</span>
        <p className="site-footer-title">Designed &amp; Developed by</p>
        <p className="site-footer-names">
          <span className="creator-name creator-cyan">Vazeer Aman</span>
          <span className="creator-amp"> &amp; </span>
          <span className="creator-name creator-purple">Sai Venkata Krutheek</span>
        </p>
      </div>

      <div className="site-footer-bottom">
        <VaVskLiveLogo size={compact ? 34 : 42} compact={compact} />
        <p className="site-footer-copy">© 2026 STIC – SRIT. All Rights Reserved.</p>
      </div>
    </footer>
  );
}
