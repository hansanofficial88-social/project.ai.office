export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="logo" aria-label="AI Agent Office">
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
        <rect width="34" height="34" rx="10" fill="var(--ink)" />
        <path d="M8 24V15l9-6 9 6v9z" fill="var(--accent)" />
        <rect x="14" y="17" width="6" height="7" rx="1.5" fill="var(--ink)" />
        <circle cx="17" cy="13" r="1.6" fill="var(--ink)" />
      </svg>
      {!compact && <span><b>AI Agent</b> Office</span>}
    </div>
  )
}
