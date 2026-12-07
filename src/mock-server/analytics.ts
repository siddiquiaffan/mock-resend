import type { MockResendStore } from './store.ts';

export interface AnalyticsSnapshot {
  generated_at: string;
  emails: {
    total: number;
    inbound_total: number;
    attachments_total: number;
    by_status: Record<string, number>;
    metrics_totals: {
      sent: number;
      delivered: number;
      opened: number;
      clicked: number;
      bounced: number;
      complained: number;
    };
    delivery_rate_pct: number;
    open_rate_pct: number;
    click_rate_pct: number;
    bounce_rate_pct: number;
  };
  api: {
    total_requests: number;
    success_count: number;
    client_error_count: number;
    server_error_count: number;
    avg_latency_ms: number;
    p95_latency_ms: number;
    by_method: Record<string, number>;
    top_endpoints: Array<{
      method: string;
      endpoint: string;
      count: number;
      errors: number;
      avg_latency_ms: number;
      last_status: number;
    }>;
  };
  webhooks: {
    configured_endpoints: number;
    enabled_endpoints: number;
    total_events: number;
    total_attempts: number;
    succeeded_attempts: number;
    failed_attempts: number;
    by_event_type: Record<string, number>;
  };
  resources: {
    domains_total: number;
    domains_verified: number;
    api_keys_total: number;
    contacts_total: number;
    contacts_subscribed: number;
    contacts_unsubscribed: number;
    audiences_total: number;
    segments_total: number;
    topics_total: number;
    templates_total: number;
    templates_published: number;
    broadcasts_total: number;
    broadcasts_sent: number;
  };
  recent_activity: Array<{
    id: string;
    kind: 'email' | 'inbound' | 'webhook' | 'api';
    title: string;
    detail: string;
    status: string;
    created_at: string;
  }>;
}

export function computeAnalytics(store: MockResendStore): AnalyticsSnapshot {
  const byStatus: Record<string, number> = {
    delivered: 0,
    opened: 0,
    clicked: 0,
    sent: 0,
    scheduled: 0,
    delivery_delayed: 0,
    bounced: 0,
    complained: 0,
    canceled: 0,
    suppressed: 0,
  };

  const metricsTotals = {
    sent: 0,
    delivered: 0,
    opened: 0,
    clicked: 0,
    bounced: 0,
    complained: 0,
  };

  let attachmentsTotal = 0;

  for (const email of store.emails) {
    byStatus[email.last_event] = (byStatus[email.last_event] ?? 0) + 1;
    metricsTotals.sent += email.metrics.sent;
    metricsTotals.delivered += email.metrics.delivered;
    metricsTotals.opened += email.metrics.opened;
    metricsTotals.clicked += email.metrics.clicked;
    metricsTotals.bounced += email.metrics.bounced;
    metricsTotals.complained += email.metrics.complained;
    attachmentsTotal += email.attachments.length;
  }

  for (const inb of store.receivingEmails) {
    attachmentsTotal += inb.attachments.length;
  }

  const totalEmails = store.emails.length;
  const pct = (num: number, den: number) => (den > 0 ? Math.round((num / den) * 1000) / 10 : 0);

  const deliveredOrEngagedCount =
    (byStatus.delivered ?? 0) + (byStatus.opened ?? 0) + (byStatus.clicked ?? 0);
  const openedCount = store.emails.filter((e) => e.metrics.opened > 0 || e.last_event === 'opened' || e.last_event === 'clicked').length;
  const clickedCount = store.emails.filter((e) => e.metrics.clicked > 0 || e.last_event === 'clicked').length;
  const bouncedCount = byStatus.bounced ?? 0;

  // API logs aggregation
  const byMethod: Record<string, number> = {};
  const endpointMap = new Map<
    string,
    { method: string; endpoint: string; count: number; errors: number; totalMs: number; last_status: number }
  >();
  const latencies: number[] = [];
  let successCount = 0;
  let clientErrorCount = 0;
  let serverErrorCount = 0;

  for (const log of store.logs) {
    byMethod[log.method] = (byMethod[log.method] ?? 0) + 1;
    latencies.push(log.duration_ms);
    if (log.status_code < 400) successCount += 1;
    else if (log.status_code < 500) clientErrorCount += 1;
    else serverErrorCount += 1;

    const cleanPath = log.endpoint.split('?')[0];
    const key = `${log.method} ${cleanPath}`;
    const existing = endpointMap.get(key);
    if (!existing) {
      endpointMap.set(key, {
        method: log.method,
        endpoint: cleanPath,
        count: 1,
        errors: log.status_code >= 400 ? 1 : 0,
        totalMs: log.duration_ms,
        last_status: log.status_code,
      });
    } else {
      existing.count += 1;
      if (log.status_code >= 400) existing.errors += 1;
      existing.totalMs += log.duration_ms;
    }
  }

  const sortedLatencies = [...latencies].sort((a, b) => a - b);
  const avgLatency =
    latencies.length > 0 ? Math.round(latencies.reduce((s, v) => s + v, 0) / latencies.length) : 0;
  const p95Latency =
    sortedLatencies.length > 0
      ? sortedLatencies[Math.min(sortedLatencies.length - 1, Math.floor(sortedLatencies.length * 0.95))]
      : 0;

  const topEndpoints = Array.from(endpointMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
    .map((e) => ({
      method: e.method,
      endpoint: e.endpoint,
      count: e.count,
      errors: e.errors,
      avg_latency_ms: Math.round(e.totalMs / e.count),
      last_status: e.last_status,
    }));

  // Webhooks aggregation
  const byEventType: Record<string, number> = {};
  for (const evt of store.webhookEvents) {
    byEventType[evt.type] = (byEventType[evt.type] ?? 0) + 1;
  }

  const succeededAttempts = store.webhookAttempts.filter((a) => a.status === 'succeeded').length;
  const failedAttempts = store.webhookAttempts.filter((a) => a.status === 'failed').length;

  // Recent combined activity feed
  const recentActivity: AnalyticsSnapshot['recent_activity'] = [
    ...store.emails.slice(0, 10).map((e) => ({
      id: `act_${e.id}`,
      kind: 'email' as const,
      title: e.subject,
      detail: `${e.from} -> ${e.to.join(', ')}`,
      status: e.last_event,
      created_at: e.created_at,
    })),
    ...store.receivingEmails.slice(0, 5).map((r) => ({
      id: `act_${r.id}`,
      kind: 'inbound' as const,
      title: r.subject,
      detail: `Inbound from ${r.from} -> ${r.to.join(', ')}`,
      status: 'received',
      created_at: r.created_at,
    })),
    ...store.webhookEvents.slice(0, 10).map((w) => ({
      id: `act_${w.id}`,
      kind: 'webhook' as const,
      title: w.type,
      detail: String(w.data.email_id ?? w.id),
      status: 'emitted',
      created_at: w.created_at,
    })),
    ...store.logs.slice(0, 10).map((l) => ({
      id: `act_${l.id}`,
      kind: 'api' as const,
      title: `${l.method} ${l.endpoint}`,
      detail: `${l.duration_ms} ms`,
      status: `HTTP ${l.status_code}`,
      created_at: l.created_at,
    })),
  ]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 20);

  return {
    generated_at: new Date().toISOString(),
    emails: {
      total: totalEmails,
      inbound_total: store.receivingEmails.length,
      attachments_total: attachmentsTotal,
      by_status: byStatus,
      metrics_totals: metricsTotals,
      delivery_rate_pct: pct(deliveredOrEngagedCount, totalEmails),
      open_rate_pct: pct(openedCount, totalEmails),
      click_rate_pct: pct(clickedCount, totalEmails),
      bounce_rate_pct: pct(bouncedCount, totalEmails),
    },
    api: {
      total_requests: store.logs.length,
      success_count: successCount,
      client_error_count: clientErrorCount,
      server_error_count: serverErrorCount,
      avg_latency_ms: avgLatency,
      p95_latency_ms: p95Latency,
      by_method: byMethod,
      top_endpoints: topEndpoints,
    },
    webhooks: {
      configured_endpoints: store.webhooks.length,
      enabled_endpoints: store.webhooks.filter((w) => w.status === 'enabled').length,
      total_events: store.webhookEvents.length,
      total_attempts: store.webhookAttempts.length,
      succeeded_attempts: succeededAttempts,
      failed_attempts: failedAttempts,
      by_event_type: byEventType,
    },
    resources: {
      domains_total: store.domains.length,
      domains_verified: store.domains.filter((d) => d.status === 'verified').length,
      api_keys_total: store.apiKeys.length,
      contacts_total: store.contacts.length,
      contacts_subscribed: store.contacts.filter((c) => !c.unsubscribed).length,
      contacts_unsubscribed: store.contacts.filter((c) => c.unsubscribed).length,
      audiences_total: store.audiences.length,
      segments_total: store.segments.length,
      topics_total: store.topics.length,
      templates_total: store.templates.length,
      templates_published: store.templates.filter((t) => t.status === 'published').length,
      broadcasts_total: store.broadcasts.length,
      broadcasts_sent: store.broadcasts.filter((b) => b.status === 'sent').length,
    },
    recent_activity: recentActivity,
  };
}
