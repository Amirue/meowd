export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" width="20" height="20" fill="currentColor" focusable="false">
          <ellipse cx="16" cy="21.5" rx="7.5" ry="6" />
          <circle cx="7.5" cy="14" r="3.1" />
          <circle cx="12.6" cy="9" r="3.2" />
          <circle cx="19.4" cy="9" r="3.2" />
          <circle cx="24.5" cy="14" r="3.1" />
        </svg>
      </span>
      <span className="brand-word">
        meowd{!compact && <span className="brand-dot">.</span>}
      </span>
    </span>
  );
}
