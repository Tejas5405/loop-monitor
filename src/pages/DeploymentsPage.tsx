import React, { useCallback, useEffect, useState } from 'react';
import { Rocket, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../api';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorPanel,
  formatDateTime,
  Input,
  PageHeader,
  Select,
  SkeletonRows,
  StatusLabel,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useToast,
} from '../components/ui';
import { classifyApiError, validateDeploymentFields } from '../utils/ux';
import type { Deployment, Monitor } from '../types';

interface DeploymentsPageProps {
  onNavigate?: (path: string) => void;
}

const RESULT_OPTIONS = [
  { value: 'success', label: 'Success' },
  { value: 'failed', label: 'Failed' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'rolled_back', label: 'Rolled back' },
];

export function DeploymentsPage({ onNavigate }: DeploymentsPageProps) {
  const [activeTab, setActiveTab] = useState('history');
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [loading, setLoading] = useState(true);

  const [appName, setAppName] = useState('loop-api');
  const [environment, setEnvironment] = useState('production');
  const [version, setVersion] = useState('v1.0.0');
  const [commitSha, setCommitSha] = useState('a1b2c3d4e5f6');
  const [result, setResult] = useState<Deployment['result']>('success');
  const [monitorId, setMonitorId] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [testingMode, setTestingMode] = useState<'valid' | 'tampered' | 'replay' | null>(null);
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [errorObj, setErrorObj] = useState<unknown>(null);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setErrorObj(null);
    try {
      const [dRes, mRes] = await Promise.all([
        apiFetch<{ deployments: Deployment[] }>('/api/deployments'),
        apiFetch<{ monitors: Monitor[] }>('/api/monitors'),
      ]);
      setDeployments(dRes.deployments);
      setMonitors(mRes.monitors);
    } catch (err) {
      setErrorObj(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleRecord(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setErrorObj(null);

    const validation = validateDeploymentFields({ appName, environment, version, commitSha });
    setFieldErrors(validation);
    if (Object.keys(validation).length > 0) {
      const firstId = validation.appName
        ? 'dep-app-name'
        : validation.environment
          ? 'dep-env'
          : validation.version
            ? 'dep-version'
            : 'dep-sha';
      document.getElementById(firstId)?.focus();
      toast({
        title: 'Check deployment fields',
        description: 'Fix the inline validation errors before saving.',
        variant: 'warning',
        dedupeKey: 'dep-validation-err',
      });
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/api/deployments', {
        method: 'POST',
        body: JSON.stringify({
          appName: appName.trim(),
          environment: environment.trim(),
          version: version.trim(),
          commitSha: commitSha.trim(),
          result,
          monitorId: monitorId || null,
          notes: notes.trim() || null,
        }),
      });
      setNotes('');
      setFieldErrors({});
      await load();
      setActiveTab('history');
      toast({
        title: 'Deployment registered',
        description: `${appName.trim()} ${version.trim()} logged in ${environment.trim()}.`,
        variant: 'success',
      });
    } catch (err) {
      setErrorObj(err);
      const classified = classifyApiError(err, { fallbackMessage: 'Failed to record deployment.' });
      toast({ title: 'Could not save deployment', description: classified.message, variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleWebhookTest(mode: 'valid' | 'tampered' | 'replay') {
    if (testingMode !== null) return;
    setTestingMode(mode);
    setWebhookStatus(null);
    setErrorObj(null);
    try {
      const signed = await apiFetch<{ rawBody: string; headers: Record<string, string> }>(
        '/api/webhooks/github/sign-preview',
        {
          method: 'POST',
          body: JSON.stringify({
            appName: appName.trim() || 'loop-api',
            environment: environment.trim() || 'production',
            version: version.trim() || 'v1.0.1',
            commitSha: /^[0-9a-fA-F]{7,40}$/.test(commitSha.trim())
              ? commitSha.trim()
              : 'deadbeef1234',
            result: 'success',
            monitorId: monitorId || null,
          }),
        }
      );

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...signed.headers,
      };
      if (mode === 'tampered') {
        headers['X-Loop-Signature-256'] = 'sha256=' + '0'.repeat(64);
      }

      const firstRes = await fetch('/api/webhooks/github', {
        method: 'POST',
        headers,
        body: signed.rawBody,
      });

      if (mode === 'replay') {
        const replayRes = await fetch('/api/webhooks/github', {
          method: 'POST',
          headers,
          body: signed.rawBody,
        });
        const blocked = replayRes.status >= 400 && replayRes.status < 500;
        setWebhookStatus(
          `First delivery: HTTP ${firstRes.status} · Replayed duplicate delivery: HTTP ${replayRes.status} (${blocked ? 'replay blocked' : 'unexpected result'}).`
        );
        toast({
          title: blocked ? 'Replay guard verified' : 'Unexpected replay result',
          description: `Initial HTTP ${firstRes.status}, replay HTTP ${replayRes.status}.`,
          variant: blocked ? 'success' : 'warning',
        });
      } else {
        const payload = await firstRes.json();
        const rejectedAsExpected = mode === 'tampered' && !firstRes.ok;
        setWebhookStatus(
          firstRes.ok
            ? `Signed webhook accepted (HTTP ${firstRes.status}) · Delivery ${String(payload.deliveryId).slice(0, 8)}`
            : `Webhook rejected (HTTP ${firstRes.status}): ${payload.error}`
        );
        toast({
          title:
            mode === 'valid'
              ? firstRes.ok
                ? 'Signed webhook accepted'
                : 'Signed webhook rejected'
              : rejectedAsExpected
                ? 'Invalid signature rejected'
                : 'Signature check unexpected',
          description: firstRes.ok
            ? `Delivery ${String(payload.deliveryId).slice(0, 8)} verified.`
            : String(payload.error || `HTTP ${firstRes.status}`),
          variant: (mode === 'valid' && firstRes.ok) || rejectedAsExpected ? 'success' : 'warning',
        });
      }
      await load();
    } catch (err) {
      setErrorObj(err);
      const classified = classifyApiError(err, { fallbackMessage: 'Webhook test failed.' });
      toast({ title: 'Webhook test failed', description: classified.message, variant: 'error' });
    } finally {
      setTestingMode(null);
    }
  }

  const monitorOptions = [
    { value: '', label: 'None (unlinked)' },
    ...monitors.map((m) => ({ value: m.id, label: m.name })),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deployments"
        description="Track releases alongside monitor health and verify GitHub Actions HMAC-SHA256 webhooks."
        actions={
          <Button variant="primary" size="sm" onClick={() => setActiveTab('register')}>
            <Rocket className="w-4 h-4" aria-hidden="true" />
            <span>Register Deployment</span>
          </Button>
        }
      />

      {errorObj ? (
        <ErrorPanel apiError={errorObj} onRetry={() => void load()} />
      ) : null}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList label="Deployments sections">
          <TabsTrigger value="history">
            Deployment History{' '}
            <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
              {deployments.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="register">Register Deployment</TabsTrigger>
          <TabsTrigger value="github">GitHub Integration</TabsTrigger>
        </TabsList>

        <TabsContent value="history">
          {loading ? (
            <SkeletonRows rows={4} />
          ) : deployments.length === 0 ? (
            <EmptyState
              icon={<Rocket className="w-5 h-5" aria-hidden="true" />}
              title="No deployments recorded yet"
              description="Register a release manually or send a signed webhook from the GitHub Integration tab."
              action={
                <>
                  <Button variant="primary" onClick={() => setActiveTab('register')}>
                    Register Deployment
                  </Button>
                  <Button variant="outline" onClick={() => setActiveTab('github')}>
                    GitHub Integration
                  </Button>
                </>
              }
            />
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Application</TableHead>
                      <TableHead>Version / Commit</TableHead>
                      <TableHead>Environment</TableHead>
                      <TableHead>Result</TableHead>
                      <TableHead>Source</TableHead>
                      <TableHead align="right">Deployed</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {deployments.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell>
                          <p className="font-semibold text-[var(--text-primary)]">{d.app_name}</p>
                          {d.monitor_id && d.monitor_name && onNavigate ? (
                            <button
                              type="button"
                              onClick={() => onNavigate(`/monitors/${d.monitor_id}`)}
                              className="text-xs text-[var(--brand-primary)] hover:underline cursor-pointer"
                            >
                              {d.monitor_name}
                            </button>
                          ) : (
                            <p className="text-xs text-[var(--text-muted)]">
                              {d.monitor_name || 'Unlinked'}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-[var(--text-primary)]">
                          {d.version} · {d.commit_sha.slice(0, 7)}
                        </TableCell>
                        <TableCell className="text-xs text-[var(--text-secondary)]">
                          {d.environment}
                        </TableCell>
                        <TableCell>
                          <StatusLabel status={d.result} />
                        </TableCell>
                        <TableCell className="text-xs text-[var(--text-muted)]">
                          {d.source === 'github_webhook' ? 'GitHub Webhook' : 'Manual'}
                        </TableCell>
                        <TableCell align="right" className="text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                          {formatDateTime(d.deployed_at)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="md:hidden space-y-3">
                {deployments.map((d) => (
                  <Card key={d.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[var(--text-primary)] truncate">
                          {d.app_name}
                        </p>
                        <p className="text-xs font-mono text-[var(--text-muted)] mt-0.5">
                          {d.version} · {d.commit_sha.slice(0, 7)}
                        </p>
                      </div>
                      <StatusLabel status={d.result} />
                    </div>
                    <div className="flex items-center justify-between text-xs text-[var(--text-muted)] pt-2 border-t border-[var(--border-subtle)]">
                      <span>
                        {d.environment} · {d.source === 'github_webhook' ? 'Webhook' : 'Manual'}
                      </span>
                      <span className="tabular-nums">{formatDateTime(d.deployed_at)}</span>
                    </div>
                  </Card>
                ))}
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="register">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Register deployment</CardTitle>
              <CardDescription>
                Manually record a release event so it appears alongside monitor incidents.
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleRecord} noValidate>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    id="dep-app-name"
                    label="Application name"
                    required
                    value={appName}
                    onChange={(e) => {
                      setAppName(e.target.value);
                      if (fieldErrors.appName) setFieldErrors((p) => ({ ...p, appName: '' }));
                    }}
                    error={fieldErrors.appName || undefined}
                    placeholder="loop-api"
                  />
                  <Input
                    id="dep-env"
                    label="Environment"
                    required
                    value={environment}
                    onChange={(e) => {
                      setEnvironment(e.target.value);
                      if (fieldErrors.environment) {
                        setFieldErrors((p) => ({ ...p, environment: '' }));
                      }
                    }}
                    error={fieldErrors.environment || undefined}
                    placeholder="production"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    id="dep-version"
                    label="Version"
                    required
                    value={version}
                    onChange={(e) => {
                      setVersion(e.target.value);
                      if (fieldErrors.version) setFieldErrors((p) => ({ ...p, version: '' }));
                    }}
                    error={fieldErrors.version || undefined}
                    placeholder="v1.0.0"
                    className="font-mono"
                  />
                  <Input
                    id="dep-sha"
                    label="Commit SHA"
                    required
                    value={commitSha}
                    onChange={(e) => {
                      setCommitSha(e.target.value);
                      if (fieldErrors.commitSha) setFieldErrors((p) => ({ ...p, commitSha: '' }));
                    }}
                    error={fieldErrors.commitSha || undefined}
                    placeholder="a1b2c3d4e5f6"
                    helperText="7–40 hexadecimal characters"
                    className="font-mono"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select
                    label="Result"
                    value={result}
                    onChange={(e) => setResult(e.target.value as Deployment['result'])}
                    options={RESULT_OPTIONS}
                  />
                  <Select
                    label="Linked monitor"
                    value={monitorId}
                    onChange={(e) => setMonitorId(e.target.value)}
                    options={monitorOptions}
                  />
                </div>
                <Input
                  label="Release notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional summary of changes in this release"
                />
              </CardContent>
              <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40 rounded-b-[var(--radius-lg)]">
                <Button variant="outline" onClick={() => setActiveTab('history')}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" loading={submitting}>
                  Save deployment
                </Button>
              </div>
            </form>
          </Card>
        </TabsContent>

        <TabsContent value="github">
          <div className="space-y-6 max-w-3xl">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[var(--brand-primary)]" aria-hidden="true" />
                  <span>GitHub Actions webhook integration</span>
                </CardTitle>
                <CardDescription>
                  Send signed deployment events directly from CI/CD pipelines.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm text-[var(--text-secondary)]">
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 p-4 space-y-2 text-xs">
                  <p>
                    <span className="font-semibold text-[var(--text-primary)]">Endpoint:</span>{' '}
                    <code className="font-mono text-[var(--text-primary)]">POST /api/webhooks/github</code>
                  </p>
                  <p>
                    <span className="font-semibold text-[var(--text-primary)]">Signature header:</span>{' '}
                    <code className="font-mono text-[var(--text-primary)]">X-Loop-Signature-256</code>{' '}
                    (HMAC-SHA256 using your workspace signing secret from Settings)
                  </p>
                  <p>
                    <span className="font-semibold text-[var(--text-primary)]">Replay protection:</span>{' '}
                    Validates ±300s timestamp skew (<code className="font-mono">X-Loop-Timestamp</code>) and unique delivery IDs (<code className="font-mono">X-Loop-Delivery</code>).
                  </p>
                </div>

                <div className="pt-2 flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    loading={testingMode === 'valid'}
                    disabled={testingMode !== null}
                    onClick={() => void handleWebhookTest('valid')}
                  >
                    Send signed test
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    loading={testingMode === 'tampered'}
                    disabled={testingMode !== null}
                    onClick={() => void handleWebhookTest('tampered')}
                  >
                    Test invalid signature
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    loading={testingMode === 'replay'}
                    disabled={testingMode !== null}
                    onClick={() => void handleWebhookTest('replay')}
                  >
                    Test replay guard
                  </Button>
                </div>

                {webhookStatus ? (
                  <div
                    role="status"
                    className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-xs font-mono text-[var(--text-primary)]"
                  >
                    {webhookStatus}
                  </div>
                ) : null}

                <p className="text-xs text-[var(--text-muted)]">
                  Manage or rotate your signing secret under{' '}
                  {onNavigate ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('/settings')}
                      className="text-[var(--brand-primary)] hover:underline font-medium cursor-pointer"
                    >
                      Settings → Integrations
                    </button>
                  ) : (
                    'Settings → Integrations'
                  )}
                  . Secrets are never exposed in webhook logs.
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
