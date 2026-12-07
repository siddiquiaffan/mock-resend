import { useEffect, useState } from 'react';
import type { AnalyticsSnapshot } from '../mock-server/analytics.ts';
import { formatRelativeTime } from '../types/inspector.ts';

interface AnalyticsViewProps {
  refreshToken: number;
  onNavigateTab: (tab: 'inbox' | 'resources' | 'playground' | 'webhooks') => void;
}

function statusBarColor(status: string): string {
  switch (status) {
    case 'delivered':
    case 'opened':
    case 'clicked':
      return 'bg-emerald-600';
    case 'scheduled':
    case 'sent':
    case 'delivery_delayed':
      return 'bg-amber-600';
    case 'bounced':
    case 'complained':
    case 'canceled':
    case 'suppressed':
      return 'bg-red-600';
    default:
      return 'bg-zinc-900';
  }
}

function statusLabelColor(status: string): string {
  if (status.startsWith('HTTP 2') || status === 'delivered' || status === 'opened' || status === 'clicked' || status === 'received' || status === 'emitted') {
    return 'text-emerald-700';
  }
  if (status.startsWith('HTTP 4') || status.startsWith('HTTP 5') || status === 'bounced' || status === 'complained' || status === 'canceled') {
    return 'text-red-700';
  }
  return 'text-zinc-600';
}

export function AnalyticsView({ refreshToken, onNavigateTab }: AnalyticsViewProps) {
  const [analytics, setAnalytics] = useState<AnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch('/_mock/analytics');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as AnalyticsSnapshot;
        if (active) {
          setAnalytics(data);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load analytics');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [refreshToken]);

  if (loading && !analytics) {
    return (
      <div className="border border-zinc-200 rounded-lg bg-white p-6 space-y-3">
        <div className="h-5 w-40 bg-zinc-100 rounded animate-pulse" />
        <div className="h-32 w-full bg-zinc-100 rounded animate-pulse" />
      </div>
    );
  }

  if (error || !analytics) {
    return (
      <div className="border border-red-200 bg-red-50 text-red-800 rounded-lg p-5 text-sm">
        Unable to load server analytics: {error ?? 'No data available'}
      </div>
    );
  }

  const emailEntries = Object.entries(analytics.emails.by_status).filter(([, count]) => count > 0);
  const maxEmailCount = Math.max(1, analytics.emails.total);
  const webhookEntries = Object.entries(analytics.webhooks.by_event_type).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-zinc-950">Server Analytics & Live Activity</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Real-time delivery funnel, HTTP endpoint traffic, webhook throughput, and resource state
          </p>
        </div>
        <div className="text-xs text-zinc-500 font-mono tabular-nums">
          Snapshot {new Date(analytics.generated_at).toLocaleTimeString()}
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-zinc-200 rounded-lg bg-white divide-y sm:divide-y-0 sm:divide-x divide-zinc-200">
        <div className="p-5">
          <div className="text-xs text-zinc-500">Outbound & Inbound Emails</div>
          <div className="text-2xl font-semibold text-zinc-950 font-mono tabular-nums mt-1">
            {analytics.emails.total}
          </div>
          <div className="text-xs text-zinc-600 mt-1 tabular-nums">
            {analytics.emails.delivery_rate_pct}% delivered · {analytics.emails.inbound_total} inbound
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-zinc-500">Opens & Clicks</div>
          <div className="text-2xl font-semibold text-zinc-950 font-mono tabular-nums mt-1">
            {analytics.emails.metrics_totals.opened}
          </div>
          <div className="text-xs text-zinc-600 mt-1 tabular-nums">
            {analytics.emails.open_rate_pct}% open · {analytics.emails.click_rate_pct}% click ·{' '}
            {analytics.emails.bounce_rate_pct}% bounce
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-zinc-500">API Requests Logged</div>
          <div className="text-2xl font-semibold text-zinc-950 font-mono tabular-nums mt-1">
            {analytics.api.total_requests}
          </div>
          <div className="text-xs text-zinc-600 mt-1 tabular-nums">
            {analytics.api.avg_latency_ms} ms avg · p95 {analytics.api.p95_latency_ms} ms ·{' '}
            {analytics.api.client_error_count + analytics.api.server_error_count} errors
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-zinc-500">Webhook Dispatches</div>
          <div className="text-2xl font-semibold text-zinc-950 font-mono tabular-nums mt-1">
            {analytics.webhooks.total_events}
          </div>
          <div className="text-xs text-zinc-600 mt-1 tabular-nums">
            {analytics.webhooks.succeeded_attempts} succeeded · {analytics.webhooks.failed_attempts} failed
          </div>
        </div>
      </div>

      {/* Row 2: Delivery Funnel & Top API Endpoints */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 border border-zinc-200 rounded-lg bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-950">Email Delivery Breakdown</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('inbox')}
              className="text-xs text-zinc-600 hover:text-zinc-950 underline underline-offset-2"
            >
              Open Inbox
            </button>
          </div>
          <div className="p-5 space-y-4">
            {emailEntries.length === 0 ? (
              <p className="text-xs text-zinc-500">
                No emails recorded yet. Send an email via <code className="font-mono">POST /emails</code> to see delivery metrics.
              </p>
            ) : (
              emailEntries.map(([status, count]) => {
                const share = Math.round((count / maxEmailCount) * 100);
                return (
                  <div key={status} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="capitalize font-medium text-zinc-800">{status.replace('_', ' ')}</span>
                      <span className="font-mono tabular-nums text-zinc-600">
                        {count} ({share}%)
                      </span>
                    </div>
                    <div className="h-2 w-full bg-zinc-100 rounded-sm overflow-hidden">
                      <div
                        className={`h-full transition-all ${statusBarColor(status)}`}
                        style={{ width: `${share}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-7 border border-zinc-200 rounded-lg bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-950">Top API Endpoints</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('playground')}
              className="text-xs text-zinc-600 hover:text-zinc-950 underline underline-offset-2"
            >
              Open Playground
            </button>
          </div>
          {analytics.api.top_endpoints.length === 0 ? (
            <div className="p-5 text-xs text-zinc-500">
              No Resend API requests have been logged in this session yet. Execute an endpoint in Playground or run a cURL/SDK request.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                    <th className="py-2.5 px-4 font-medium">Method</th>
                    <th className="py-2.5 px-4 font-medium">Endpoint</th>
                    <th className="py-2.5 px-4 text-right font-medium">Requests</th>
                    <th className="py-2.5 px-4 text-right font-medium">Errors</th>
                    <th className="py-2.5 px-4 text-right font-medium">Avg Latency</th>
                    <th className="py-2.5 px-4 text-right font-medium">Last Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {analytics.api.top_endpoints.map((ep) => (
                    <tr key={`${ep.method}-${ep.endpoint}`} className="hover:bg-zinc-50">
                      <td className="py-2.5 px-4 font-mono font-semibold text-zinc-900">{ep.method}</td>
                      <td className="py-2.5 px-4 font-mono text-zinc-700 max-w-xs truncate">{ep.endpoint}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-zinc-900">{ep.count}</td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                          ep.errors > 0 ? 'text-red-700 font-medium' : 'text-zinc-500'
                        }`}
                      >
                        {ep.errors}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-zinc-600">
                        {ep.avg_latency_ms} ms
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums font-medium ${
                          ep.last_status < 400 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {ep.last_status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Resource Health & Live Activity Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-6">
          <div className="border border-zinc-200 rounded-lg bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-950">Resource Inventory</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('resources')}
                className="text-xs text-zinc-600 hover:text-zinc-950 underline underline-offset-2"
              >
                Manage Resources
              </button>
            </div>
            <div className="divide-y divide-zinc-100 text-xs">
              {[
                ['Domains', `${analytics.resources.domains_verified} verified / ${analytics.resources.domains_total} total`],
                ['Contacts', `${analytics.resources.contacts_subscribed} subscribed · ${analytics.resources.contacts_unsubscribed} unsubscribed`],
                ['Audiences & Segments', `${analytics.resources.audiences_total} audiences · ${analytics.resources.segments_total} segments`],
                ['Templates', `${analytics.resources.templates_published} published / ${analytics.resources.templates_total} total`],
                ['Broadcasts', `${analytics.resources.broadcasts_sent} sent / ${analytics.resources.broadcasts_total} total`],
                ['Topics & API Keys', `${analytics.resources.topics_total} topics · ${analytics.resources.api_keys_total} keys`],
              ].map(([label, value]) => (
                <div key={label} className="px-5 py-3 flex items-center justify-between">
                  <span className="text-zinc-600">{label}</span>
                  <span className="font-mono tabular-nums text-zinc-950">{value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-zinc-200 rounded-lg bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-950">Webhook Events by Type</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('webhooks')}
                className="text-xs text-zinc-600 hover:text-zinc-950 underline underline-offset-2"
              >
                Inspect Webhooks
              </button>
            </div>
            <div className="divide-y divide-zinc-100 text-xs">
              {webhookEntries.length === 0 ? (
                <div className="px-5 py-4 text-zinc-500">No webhook events emitted yet.</div>
              ) : (
                webhookEntries.map(([evtType, count]) => (
                  <div key={evtType} className="px-5 py-2.5 flex items-center justify-between">
                    <span className="font-mono text-zinc-800">{evtType}</span>
                    <span className="font-mono tabular-nums font-semibold text-zinc-950">{count}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 border border-zinc-200 rounded-lg bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-950">Live Server Activity Feed</h3>
            <span className="text-xs text-zinc-500 tabular-nums">
              Latest {analytics.recent_activity.length} events
            </span>
          </div>
          {analytics.recent_activity.length === 0 ? (
            <div className="p-5 text-xs text-zinc-500">No recent activity recorded.</div>
          ) : (
            <div className="divide-y divide-zinc-100 max-h-[540px] overflow-y-auto">
              {analytics.recent_activity.map((item) => (
                <div key={item.id} className="px-5 py-3 flex items-start justify-between gap-4 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono uppercase text-[11px] text-zinc-400">{item.kind}</span>
                      <span aria-hidden="true" className="text-zinc-300">·</span>
                      <span className="font-medium text-zinc-950 truncate">{item.title}</span>
                    </div>
                    <div className="font-mono text-zinc-500 truncate">{item.detail}</div>
                  </div>
                  <div className="text-right shrink-0 space-y-0.5 tabular-nums">
                    <div className={`font-medium ${statusLabelColor(item.status)}`}>{item.status}</div>
                    <div className="text-zinc-400">{formatRelativeTime(item.created_at)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
