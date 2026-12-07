import type {
  ApiKeyRecord,
  ApiLogRecord,
  AudienceRecord,
  BroadcastRecord,
  ContactPropertyRecord,
  ContactRecord,
  DomainRecord,
  EmailRecord,
  ReceivingEmailRecord,
  SegmentRecord,
  TemplateRecord,
  TopicRecord,
  WebhookAttemptRecord,
  WebhookEventRecord,
  WebhookRecord,
} from '../mock-server/types.ts';

export type { EndpointSpec } from '../mock-server/openapi.ts';

export interface MockState {
  emails: EmailRecord[];
  receivingEmails: ReceivingEmailRecord[];
  domains: DomainRecord[];
  apiKeys: ApiKeyRecord[];
  audiences: AudienceRecord[];
  segments: SegmentRecord[];
  contacts: ContactRecord[];
  contactProperties: ContactPropertyRecord[];
  topics: TopicRecord[];
  templates: TemplateRecord[];
  broadcasts: BroadcastRecord[];
  webhooks: WebhookRecord[];
  webhookEvents: WebhookEventRecord[];
  webhookAttempts: WebhookAttemptRecord[];
  logs: ApiLogRecord[];
}

export const DEFAULT_AUTH_TOKEN = 're_mock_local';

export async function resendApiFetch<T = unknown>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
    token?: string;
  } = {},
): Promise<{ status: number; ok: boolean; durationMs: number; data: T }> {
  const start = performance.now();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${options.token ?? DEFAULT_AUTH_TOKEN}`,
    ...(options.headers ?? {}),
  };
  if (options.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const durationMs = Math.max(1, Math.round(performance.now() - start));
  const text = await res.text();
  let data: T;
  try {
    data = JSON.parse(text) as T;
  } catch {
    data = text as unknown as T;
  }
  return { status: res.status, ok: res.ok, durationMs, data };
}

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString();
}
