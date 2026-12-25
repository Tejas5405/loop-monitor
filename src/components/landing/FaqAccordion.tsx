import React, { useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../ui';

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'What is Loop?',
    answer:
      'Loop is a self-hostable uptime monitoring and deployment intelligence platform. It combines scheduled HTTP/HTTPS checks, consecutive-failure incident detection, response-time analytics, HMAC-signed GitHub deployment tracking, email notifications, and scrubbed public status pages in one workspace.',
  },
  {
    question: 'How does website monitoring work?',
    answer:
      'A background monitoring worker claims due monitors atomically from the database, validates DNS records against private and metadata IP ranges, sends a real GET or HEAD request with IP pinning and redirect checks, and persists status codes, latency, and outcome details.',
  },
  {
    question: 'Which endpoints can be monitored?',
    answer:
      'You can monitor public HTTP and HTTPS websites and REST API endpoints using GET or HEAD methods. Loop blocks loopback, RFC 1918 private networks, link-local and IPv6 local addresses, cloud metadata endpoints, embedded credentials, and non-HTTP ports to reduce SSRF risk.',
  },
  {
    question: 'How frequently are checks performed?',
    answer:
      'Check intervals are configurable per monitor from 30 seconds up to 3,600 seconds (1 hour), with a default of 60 seconds. Each monitor also supports a configurable timeout, expected HTTP status range, and consecutive failure threshold.',
  },
  {
    question: 'How is uptime calculated?',
    answer:
      'Uptime percentage is calculated strictly from recorded check results using (successful_checks / total_recorded_checks) × 100 across 24-hour, 7-day, and 30-day windows. Intervals without recorded checks are explicitly labeled as no data instead of being counted as 100% healthy.',
  },
  {
    question: 'How are incidents detected?',
    answer:
      'Each monitor defines a consecutive failure threshold between 1 and 10 checks (default 2). Loop opens a single active incident when consecutive failures reach that threshold, prevents duplicate open incidents via database uniqueness constraints, and resolves the incident automatically with recorded duration once checks recover.',
  },
  {
    question: 'Can I publish a public status page?',
    answer:
      'Yes. You can mark individual services as public and share a status page under a unique slug at /status/<slug>. Public views expose availability history and incident timelines while scrubbing private monitor URLs, headers, and internal metadata.',
  },
  {
    question: 'How does GitHub deployment tracking work?',
    answer:
      'You can log releases manually or post signed events from GitHub Actions to POST /api/webhooks/github. Loop verifies the HMAC-SHA256 signature against the raw request body, checks timestamp skew (±300 seconds), and tracks delivery IDs to reject replayed requests.',
  },
  {
    question: 'How is monitoring data stored?',
    answer:
      'PostgreSQL 16 is the production database for users, monitors, check results, incidents, deployments, notifications, and revoked tokens, accessed through the pg driver with versioned SQL migrations. SQLite is available only for explicit local development and unit testing.',
  },
  {
    question: 'How can I configure email notifications?',
    answer:
      'Configure SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, and SMTP_FROM in your environment to send real incident and recovery emails via Nodemailer. When SMTP_HOST is not set in development, notifications are recorded in the delivery log and stdout.',
  },
  {
    question: 'Can I deploy Loop myself?',
    answer:
      'Yes. Loop includes Dockerfiles for the API, standalone worker, and frontend Nginx container, a complete docker-compose.yml stack with PostgreSQL, Prometheus, and Grafana profiles, GitHub Actions CI/CD workflows, and modular AWS Terraform definitions for ECS Fargate and RDS PostgreSQL.',
  },
];

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const baseId = useId();
  const triggerRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const lastIdx = FAQ_ITEMS.length - 1;
    let nextIdx: number | null = null;
    if (event.key === 'ArrowDown') nextIdx = idx === lastIdx ? 0 : idx + 1;
    else if (event.key === 'ArrowUp') nextIdx = idx === 0 ? lastIdx : idx - 1;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = lastIdx;

    if (nextIdx !== null) {
      event.preventDefault();
      triggerRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
      {FAQ_ITEMS.map((item, idx) => {
        const isOpen = openIndex === idx;
        const triggerId = `${baseId}-trigger-${idx}`;
        const panelId = `${baseId}-panel-${idx}`;

        return (
          <div key={item.question}>
            <h3>
              <button
                ref={(el) => {
                  triggerRefs.current[idx] = el;
                }}
                type="button"
                id={triggerId}
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
                className="w-full min-h-14 py-4 px-2 -mx-2 rounded-[var(--radius-sm)] flex items-center justify-between gap-4 text-left cursor-pointer hover:text-[var(--brand-primary)] transition-colors focus-visible:outline-offset-[-2px]"
              >
                <span className="text-base font-semibold text-[var(--text-primary)]">
                  {item.question}
                </span>
                <ChevronDown
                  className={cn(
                    'w-4 h-4 shrink-0 text-[var(--text-muted)] transition-transform duration-[var(--duration-base)]',
                    isOpen && 'rotate-180 text-[var(--brand-primary)]'
                  )}
                  aria-hidden="true"
                />
              </button>
            </h3>
            {isOpen ? (
              <div
                id={panelId}
                role="region"
                aria-labelledby={triggerId}
                className="pb-5 pr-8 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-3xl"
              >
                {item.answer}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
