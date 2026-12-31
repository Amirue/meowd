import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Logo } from './Logo.tsx';
import type { LiveStatus } from '../lib/useBoard.ts';

export function TopBar({ children }: { children?: ReactNode }) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link to="/" className="brand-link" aria-label="Meowd home">
          <Logo />
        </Link>
        <div className="topbar-actions">{children}</div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <p>
          <strong>meowd.</strong> Live mood check-ins for workshops, lectures and team sessions.
        </p>
        <p>
          Built by Muhammad Amiruddin for the Netizen eXperience Purrfect Pitch. Cats rendered by{' '}
          <a href="https://cataas.com" target="_blank" rel="noreferrer">
            Cataas
          </a>
          .
        </p>
      </div>
    </footer>
  );
}

export function LivePill({ live }: { live: LiveStatus }) {
  const label = live === 'live' ? 'Live' : live === 'polling' ? 'Auto-refresh' : 'Connecting';
  return (
    <span className={`live-pill is-${live}`} role="status">
      <span className="live-dot" aria-hidden="true" />
      {label}
    </span>
  );
}

export function PageCard({
  emoji,
  title,
  children,
}: {
  emoji: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="page-center">
      <div className="message-card">
        <div className="message-emoji" aria-hidden="true">
          {emoji}
        </div>
        <h1 className="message-title">{title}</h1>
        {children}
      </div>
    </div>
  );
}
