/**
 * Loop – OpenAPI 3.1 Specification Document
 * Served at GET /api/openapi.json
 */
export const loopOpenApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'Loop – Uptime & Deployment Monitoring Platform API',
    version: '1.0.0',
    description:
      'REST API for SSRF-safe website/API uptime monitoring, incident lifecycle management, deployment tracking with HMAC-SHA256 GitHub webhooks, notifications, and public status pages.',
  },
  paths: {
    '/api/health': {
      get: { summary: 'Liveness probe', responses: { '200': { description: 'Service is live' } } },
    },
    '/api/health/ready': {
      get: { summary: 'Readiness probe including DB connectivity and worker status', responses: { '200': { description: 'Ready' } } },
    },
    '/metrics': {
      get: { summary: 'Prometheus text exposition metrics', responses: { '200': { description: 'Metrics payload' } } },
    },
    '/api/auth/register': {
      post: { summary: 'Register a new Loop user account', responses: { '201': { description: 'Account created' } } },
    },
    '/api/auth/login': {
      post: { summary: 'Authenticate and receive a bearer access token', responses: { '200': { description: 'Authenticated' } } },
    },
    '/api/auth/logout': {
      post: { summary: 'Revoke current access token', responses: { '200': { description: 'Logged out' } } },
    },
    '/api/dashboard': {
      get: { summary: 'Aggregated real dashboard metrics computed from persisted checks', responses: { '200': { description: 'Dashboard data' } } },
    },
    '/api/monitors': {
      get: { summary: 'List monitors owned by the authenticated user', responses: { '200': { description: 'Monitor list' } } },
      post: { summary: 'Create a new SSRF-validated monitor', responses: { '201': { description: 'Monitor created' } } },
    },
    '/api/monitors/{id}': {
      get: { summary: 'Get monitor details, 24h/7d/30d uptime stats, latency series, and history', responses: { '200': { description: 'Monitor detail' } } },
      patch: { summary: 'Update monitor configuration', responses: { '200': { description: 'Updated' } } },
      delete: { summary: 'Delete monitor and associated history', responses: { '200': { description: 'Deleted' } } },
    },
    '/api/monitors/{id}/check': {
      post: { summary: 'Trigger an immediate SSRF-safe HTTP check', responses: { '200': { description: 'Check recorded' } } },
    },
    '/api/incidents': {
      get: { summary: 'List active and resolved incidents', responses: { '200': { description: 'Incident list' } } },
    },
    '/api/incidents/{id}': {
      get: { summary: 'Get incident details and linked check logs', responses: { '200': { description: 'Incident detail' } } },
      patch: { summary: 'Acknowledge or resolve an incident with optional notes', responses: { '200': { description: 'Updated' } } },
    },
    '/api/deployments': {
      get: { summary: 'List recorded deployments', responses: { '200': { description: 'Deployments' } } },
      post: { summary: 'Record a deployment event', responses: { '201': { description: 'Deployment recorded' } } },
    },
    '/api/webhooks/github': {
      post: {
        summary: 'Receive GitHub Actions deployment webhook with HMAC-SHA256 verification, timestamp skew check, and replay protection',
        responses: { '201': { description: 'Webhook accepted' }, '401': { description: 'Signature or timestamp invalid' }, '409': { description: 'Replayed delivery ID' } },
      },
    },
    '/api/notifications': {
      get: { summary: 'List alert notification history', responses: { '200': { description: 'Notifications' } } },
    },
    '/api/notifications/{id}/retry': {
      post: { summary: 'Retry delivering a notification', responses: { '200': { description: 'Retried' } } },
    },
    '/api/status/{slug}': {
      get: { summary: 'Public status page data (internal URLs and secrets scrubbed)', responses: { '200': { description: 'Status page' } } },
    },
  },
};
