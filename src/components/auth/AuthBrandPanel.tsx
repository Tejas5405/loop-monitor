import { LoopLogo, StatusLabel } from '../ui';

const PREVIEW_SERVICES = [
  { name: 'Payments API', target: 'api.example.com', status: 'up' as const, latency: '118 ms' },
  { name: 'Marketing Web', target: 'www.example.com', status: 'up' as const, latency: '64 ms' },
  { name: 'Webhook Relay', target: 'hooks.example.com', status: 'degraded' as const, latency: '492 ms' },
];

const WORKSPACE_GUARANTEES = [
  {
    index: '01',
    title: 'Isolated outbound prober',
    detail: '30s–3600s checks with SSRF IP pinning',
  },
  {
    index: '02',
    title: 'Deduplicated incidents',
    detail: '1–10 failure threshold & recovery logs',
  },
  {
    index: '03',
    title: 'Signed release context',
    detail: 'HMAC-SHA256 GitHub deployment events',
  },
  {
    index: '04',
    title: 'Scrubbed status output',
    detail: 'Public pages without internal endpoints',
  },
];

interface AuthBrandPanelProps {
  onNavigate: (path: string) => void;
}

export function AuthBrandPanel({ onNavigate }: AuthBrandPanelProps) {
  return (
    <aside
      aria-label="About Loop"
      className="hidden lg:flex lg:flex-col lg:justify-between border-r border-[var(--border-subtle)] bg-[var(--surface-subtle)]/35 p-8 xl:p-10"
    >
      <div className="space-y-7">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex min-h-10 items-center gap-2.5 rounded-[var(--radius-md)] text-left font-display text-lg font-bold tracking-tight text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] cursor-pointer"
        >
          <LoopLogo className="h-7 w-7 shrink-0" />
          <span>Loop</span>
        </button>

        <div className="max-w-md space-y-3">
          <h2 className="font-display text-3xl font-semibold leading-tight tracking-tight text-[var(--text-primary)]">
            Clear visibility across every service and release.
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            Loop brings uptime monitoring, incident response, deployment history, and public status
            pages into one calm engineering workspace.
          </p>
        </div>

        {/* Clean architectural preview card */}
        <div className="max-w-md overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-elevated)] shadow-[var(--shadow-sm)]">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-2.5">
            <span className="font-mono text-xs font-medium text-[var(--text-secondary)]">
              workspace / monitors
            </span>
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              Illustrative preview
            </span>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {PREVIEW_SERVICES.map((svc) => (
              <div key={svc.name} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                    {svc.name}
                  </p>
                  <p className="truncate font-mono text-xs text-[var(--text-muted)]">
                    {svc.target}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                    {svc.latency}
                  </span>
                  <StatusLabel status={svc.status} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Rebuilt Architectural Workspace Guarantees Ledger */}
      <div className="mt-8 max-w-md overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-elevated)] divide-y divide-[var(--border-subtle)]">
        {WORKSPACE_GUARANTEES.map((item) => (
          <div key={item.index} className="flex items-baseline justify-between gap-4 px-4 py-2.5 text-xs">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <span className="font-mono text-[11px] font-semibold text-[var(--accent-signal)] tabular-nums shrink-0">
                {item.index}
              </span>
              <span className="font-semibold text-[var(--text-primary)] truncate">
                {item.title}
              </span>
            </div>
            <span className="text-[11px] text-[var(--text-muted)] text-right shrink-0">
              {item.detail}
            </span>
          </div>
        ))}
      </div>
    </aside>
  );
}
