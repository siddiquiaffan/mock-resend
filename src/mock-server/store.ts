import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ApiKeyRecord,
  ApiLogRecord,
  AudienceRecord,
  BroadcastRecord,
  ContactPropertyRecord,
  ContactRecord,
  DomainDnsRecord,
  DomainRecord,
  EmailAttachment,
  EmailLastEvent,
  EmailRecord,
  ReceivingEmailRecord,
  SegmentRecord,
  TemplateRecord,
  TopicRecord,
  WebhookAttemptRecord,
  WebhookEventRecord,
  WebhookEventType,
  WebhookRecord,
} from './types.ts';

interface IdempotencyEntry {
  requestHash: string;
  statusCode: number;
  body: unknown;
  createdAt: number;
}

export interface MockStoreSnapshot {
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

export interface StoreConfig {
  dataFile?: string;
  deliverWebhooks?: boolean;
  seed?: boolean;
}

export function normalizeArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

export function hashPayload(input: unknown): string {
  return createHash('sha256').update(JSON.stringify(input ?? {})).digest('hex');
}

export function paginate<T extends { id: string }>(
  items: T[],
  query: { limit?: unknown; after?: unknown; before?: unknown },
): { object: 'list'; has_more: boolean; data: T[] } {
  const rawLimit = Number(query.limit ?? 20);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(1, Math.floor(rawLimit)), 100) : 20;

  let startIndex = 0;
  let endIndex = items.length;

  if (typeof query.after === 'string' && query.after.length > 0) {
    const idx = items.findIndex((i) => i.id === query.after);
    if (idx !== -1) startIndex = idx + 1;
  }

  if (typeof query.before === 'string' && query.before.length > 0) {
    const idx = items.findIndex((i) => i.id === query.before);
    if (idx !== -1) endIndex = idx;
  }

  const sliced = items.slice(startIndex, endIndex);
  const data = sliced.slice(0, limit);
  const has_more = sliced.length > limit;

  return {
    object: 'list',
    has_more,
    data,
  };
}

export function buildDomainDnsRecords(domainName: string, verified = false): DomainDnsRecord[] {
  const status = verified ? 'verified' : 'not_started';
  return [
    {
      record: 'SPF',
      name: `send.${domainName}`,
      type: 'MX',
      ttl: 'Auto',
      priority: 10,
      status,
      value: 'feedback-smtp.us-east-1.amazonses.com',
    },
    {
      record: 'SPF',
      name: `send.${domainName}`,
      type: 'TXT',
      ttl: 'Auto',
      status,
      value: 'v=spf1 include:amazonses.com ~all',
    },
    {
      record: 'DKIM',
      name: `resend._domainkey.${domainName}`,
      type: 'TXT',
      ttl: 'Auto',
      status,
      value: `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCmock${createHash('md5').update(domainName).digest('hex')}IDAQAB`,
    },
    {
      record: 'Receiving',
      name: domainName,
      type: 'MX',
      ttl: 'Auto',
      priority: 10,
      status,
      value: 'inbound-smtp.us-east-1.amazonaws.com',
    },
  ];
}

export function signSvixPayload(secret: string, svixId: string, timestamp: string, payload: string): string {
  const rawSecret = secret.startsWith('whsec_') ? secret.slice('whsec_'.length) : secret;
  let key: Buffer;
  try {
    key = Buffer.from(rawSecret, 'base64');
    if (key.length === 0) key = Buffer.from(rawSecret, 'utf8');
  } catch {
    key = Buffer.from(rawSecret, 'utf8');
  }
  const signedContent = `${svixId}.${timestamp}.${payload}`;
  const signature = createHmac('sha256', key).update(signedContent).digest('base64');
  return `v1,${signature}`;
}

export class MockResendStore {
  emails: EmailRecord[] = [];
  receivingEmails: ReceivingEmailRecord[] = [];
  domains: DomainRecord[] = [];
  apiKeys: ApiKeyRecord[] = [];
  audiences: AudienceRecord[] = [];
  segments: SegmentRecord[] = [];
  contacts: ContactRecord[] = [];
  contactProperties: ContactPropertyRecord[] = [];
  topics: TopicRecord[] = [];
  templates: TemplateRecord[] = [];
  broadcasts: BroadcastRecord[] = [];
  webhooks: WebhookRecord[] = [];
  webhookEvents: WebhookEventRecord[] = [];
  webhookAttempts: WebhookAttemptRecord[] = [];
  logs: ApiLogRecord[] = [];

  private idempotency = new Map<string, IdempotencyEntry>();
  private dataFile?: string;
  private deliverWebhooks: boolean;
  private listeners = new Set<() => void>();

  constructor(config: StoreConfig = {}) {
    this.dataFile = config.dataFile;
    this.deliverWebhooks = config.deliverWebhooks ?? true;

    if (this.dataFile && fs.existsSync(this.dataFile)) {
      this.loadFromFile(this.dataFile);
    } else if (config.seed !== false) {
      this.seedDefaults();
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    if (this.dataFile) {
      this.saveToFile(this.dataFile);
    }
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // ignore listener errors
      }
    }
  }

  snapshot(): MockStoreSnapshot {
    return {
      emails: this.emails,
      receivingEmails: this.receivingEmails,
      domains: this.domains,
      apiKeys: this.apiKeys,
      audiences: this.audiences,
      segments: this.segments,
      contacts: this.contacts,
      contactProperties: this.contactProperties,
      topics: this.topics,
      templates: this.templates,
      broadcasts: this.broadcasts,
      webhooks: this.webhooks,
      webhookEvents: this.webhookEvents,
      webhookAttempts: this.webhookAttempts,
      logs: this.logs,
    };
  }

  saveToFile(filePath: string): void {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(this.snapshot(), null, 2), 'utf8');
  }

  loadFromFile(filePath: string): void {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<MockStoreSnapshot>;
    this.emails = parsed.emails ?? [];
    this.receivingEmails = parsed.receivingEmails ?? [];
    this.domains = parsed.domains ?? [];
    this.apiKeys = parsed.apiKeys ?? [];
    this.audiences = parsed.audiences ?? [];
    this.segments = parsed.segments ?? [];
    this.contacts = parsed.contacts ?? [];
    this.contactProperties = parsed.contactProperties ?? [];
    this.topics = parsed.topics ?? [];
    this.templates = parsed.templates ?? [];
    this.broadcasts = parsed.broadcasts ?? [];
    this.webhooks = parsed.webhooks ?? [];
    this.webhookEvents = parsed.webhookEvents ?? [];
    this.webhookAttempts = parsed.webhookAttempts ?? [];
    this.logs = parsed.logs ?? [];
  }

  reset(options: { seed?: boolean } = {}): void {
    this.emails = [];
    this.receivingEmails = [];
    this.domains = [];
    this.apiKeys = [];
    this.audiences = [];
    this.segments = [];
    this.contacts = [];
    this.contactProperties = [];
    this.topics = [];
    this.templates = [];
    this.broadcasts = [];
    this.webhooks = [];
    this.webhookEvents = [];
    this.webhookAttempts = [];
    this.logs = [];
    this.idempotency.clear();

    if (options.seed) {
      this.seedDefaults();
    } else {
      this.notify();
    }
  }

  seedDefaults(): void {
    const now = new Date();
    const minsAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();

    const verifiedDomainId = 'dom_01jmockverified0001';
    const pendingDomainId = 'dom_01jmockpending00002';

    this.domains = [
      {
        object: 'domain',
        id: verifiedDomainId,
        name: 'acme.dev',
        status: 'verified',
        created_at: minsAgo(4320),
        region: 'us-east-1',
        open_tracking: true,
        click_tracking: true,
        tls: 'enforced',
        custom_return_path: 'send',
        capabilities: { sending: 'enabled', receiving: 'enabled' },
        forge_enabled: false,
        records: buildDomainDnsRecords('acme.dev', true),
      },
      {
        object: 'domain',
        id: pendingDomainId,
        name: 'staging.acme.dev',
        status: 'pending',
        created_at: minsAgo(180),
        region: 'eu-west-1',
        open_tracking: false,
        click_tracking: false,
        tls: 'opportunistic',
        capabilities: { sending: 'enabled', receiving: 'disabled' },
        forge_enabled: false,
        records: buildDomainDnsRecords('staging.acme.dev', false),
      },
    ];

    this.apiKeys = [
      {
        id: 'key_01jmockfullaccess001',
        name: 'Local Development Key',
        token_prefix: 're_mock_local',
        permission: 'full_access',
        domain_id: null,
        created_at: minsAgo(4320),
        last_used_at: minsAgo(2),
      },
      {
        id: 'key_01jmocksendonly0002',
        name: 'CI Sending Only',
        token_prefix: 're_mock_ci',
        permission: 'sending_access',
        domain_id: verifiedDomainId,
        created_at: minsAgo(1440),
        last_used_at: minsAgo(35),
      },
    ];

    const audienceId = 'aud_01jmockcustomers001';
    const segmentId = 'seg_01jmockprousers0001';
    const topicId = 'top_01jmockchangelog001';
    const templateId = 'tpl_01jmockwelcome00001';

    this.audiences = [
      {
        object: 'audience',
        id: audienceId,
        name: 'Acme Customers',
        created_at: minsAgo(2880),
      },
    ];

    this.segments = [
      {
        object: 'segment',
        id: segmentId,
        name: 'Pro Plan Users',
        created_at: minsAgo(2880),
      },
      {
        object: 'segment',
        id: 'seg_01jmockbeta00000002',
        name: 'Early Access Testers',
        created_at: minsAgo(1200),
      },
    ];

    this.topics = [
      {
        object: 'topic',
        id: topicId,
        name: 'Product Changelog',
        description: 'Monthly release notes and SDK updates',
        default_subscription: 'opt_in',
        visibility: 'public',
        created_at: minsAgo(2500),
      },
      {
        object: 'topic',
        id: 'top_01jmocksecurity0002',
        name: 'Security Advisories',
        description: 'Critical account and infrastructure alerts',
        default_subscription: 'opt_in',
        visibility: 'private',
        created_at: minsAgo(2500),
      },
    ];

    this.contactProperties = [
      {
        object: 'contact_property',
        id: 'prop_01jmockplan0000001',
        key: 'plan_tier',
        type: 'string',
        fallback_value: 'free',
        created_at: minsAgo(2000),
      },
      {
        object: 'contact_property',
        id: 'prop_01jmockseats000002',
        key: 'seat_count',
        type: 'number',
        fallback_value: 1,
        created_at: minsAgo(2000),
      },
    ];

    this.contacts = [
      {
        object: 'contact',
        id: 'con_01jmockada000000001',
        email: 'ada@example.com',
        first_name: 'Ada',
        last_name: 'Lovelace',
        created_at: minsAgo(2000),
        unsubscribed: false,
        audience_id: audienceId,
        segment_ids: [segmentId],
        topic_subscriptions: { [topicId]: 'opt_in' },
        properties: { plan_tier: 'pro', seat_count: 12 },
      },
      {
        object: 'contact',
        id: 'con_01jmocklinus0000002',
        email: 'linus@example.com',
        first_name: 'Linus',
        last_name: 'Torvalds',
        created_at: minsAgo(1500),
        unsubscribed: false,
        audience_id: audienceId,
        segment_ids: [segmentId, 'seg_01jmockbeta00000002'],
        topic_subscriptions: { [topicId]: 'opt_in' },
        properties: { plan_tier: 'enterprise', seat_count: 48 },
      },
      {
        object: 'contact',
        id: 'con_01jmockgrace0000003',
        email: 'grace@example.com',
        first_name: 'Grace',
        last_name: 'Hopper',
        created_at: minsAgo(900),
        unsubscribed: true,
        audience_id: audienceId,
        segment_ids: [],
        topic_subscriptions: { [topicId]: 'opt_out' },
        properties: { plan_tier: 'free', seat_count: 1 },
      },
    ];

    this.templates = [
      {
        object: 'template',
        id: templateId,
        name: 'Welcome Onboarding',
        alias: 'welcome-user',
        from: 'Acme <onboarding@acme.dev>',
        subject: 'Welcome to Acme, {{{FIRST_NAME}}}',
        reply_to: ['support@acme.dev'],
        html: `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 540px; margin: 0 auto; padding: 32px; color: #09090b; border: 1px solid #e4e4e7; border-radius: 8px;">
  <h2 style="margin: 0 0 12px; font-size: 20px;">Welcome aboard, {{{FIRST_NAME}}}</h2>
  <p style="margin: 0 0 16px; color: #3f3f46; line-height: 1.6;">Your workspace <strong>{{{WORKSPACE}}}</strong> is ready. Use your API key to begin sending transactional emails locally.</p>
  <a href="https://acme.dev/dashboard" style="display: inline-block; background: #09090b; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-size: 14px; font-weight: 500;">Open Workspace</a>
</div>`,
        text: 'Welcome aboard, {{{FIRST_NAME}}}. Your workspace {{{WORKSPACE}}} is ready.',
        status: 'published',
        variables: [
          { id: 'var_1', key: 'FIRST_NAME', type: 'string', fallbackValue: 'Developer' },
          { id: 'var_2', key: 'WORKSPACE', type: 'string', fallbackValue: 'Default Team' },
        ],
        created_at: minsAgo(2400),
        updated_at: minsAgo(1200),
        published_at: minsAgo(1200),
      },
    ];

    this.emails = [
      {
        object: 'email',
        id: 'em_01jmockwelcome000001',
        from: 'Acme <onboarding@acme.dev>',
        to: ['ada@example.com'],
        cc: null,
        bcc: null,
        reply_to: ['support@acme.dev'],
        subject: 'Verify your Acme workspace email',
        html: `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 560px; margin: 24px auto; padding: 32px; border: 1px solid #e4e4e7; border-radius: 8px; color: #18181b;">
  <p style="font-size: 12px; color: #71717a; margin: 0 0 8px;">Acme Security</p>
  <h1 style="font-size: 20px; margin: 0 0 16px;">Confirm your email address</h1>
  <p style="font-size: 14px; line-height: 1.6; color: #3f3f46; margin: 0 0 24px;">Click the verification button below to activate production sending for <strong>acme.dev</strong>. This link expires in 15 minutes.</p>
  <a href="https://acme.dev/verify?token=mock_918273" style="display: inline-block; padding: 10px 18px; background: #09090b; color: #ffffff; text-decoration: none; border-radius: 6px; font-size: 14px; font-weight: 500;">Verify Email Address</a>
  <p style="font-size: 12px; color: #71717a; margin: 24px 0 0;">Captured locally by mock-resend. No external email was transmitted.</p>
</div>`,
        text: 'Confirm your email address by visiting https://acme.dev/verify?token=mock_918273',
        headers: { 'X-Entity-Ref-ID': 'ws-verify-8492' },
        tags: [{ name: 'category', value: 'auth_verification' }],
        attachments: [],
        scheduled_at: null,
        created_at: minsAgo(14),
        last_event: 'delivered',
        template_id: null,
        share_url: null,
        metrics: { sent: 1, delivered: 1, opened: 1, clicked: 0, bounced: 0, complained: 0 },
      },
      {
        object: 'email',
        id: 'em_01jmockinvoice000002',
        from: 'Billing <billing@acme.dev>',
        to: ['linus@example.com'],
        cc: ['finance@acme.com'],
        bcc: null,
        reply_to: null,
        subject: 'Receipt for Invoice #INV-2026-0412 ($49.00)',
        html: `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 560px; margin: 24px auto; padding: 32px; border: 1px solid #e4e4e7; border-radius: 8px; color: #18181b;">
  <h2 style="font-size: 18px; margin: 0 0 12px;">Payment Receipt</h2>
  <p style="font-size: 14px; color: #3f3f46; margin: 0 0 16px;">Thanks for your payment of <strong>$49.00</strong> for Pro Plan (Monthly).</p>
  <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
    <tr style="border-bottom: 1px solid #e4e4e7;"><td style="padding: 8px 0; color: #71717a;">Invoice</td><td style="padding: 8px 0; text-align: right; font-family: monospace;">INV-2026-0412</td></tr>
    <tr style="border-bottom: 1px solid #e4e4e7;"><td style="padding: 8px 0; color: #71717a;">Amount Paid</td><td style="padding: 8px 0; text-align: right; font-family: monospace;">$49.00 USD</td></tr>
  </table>
</div>`,
        text: 'Payment Receipt: $49.00 USD for Invoice INV-2026-0412.',
        headers: null,
        tags: [{ name: 'category', value: 'billing' }],
        attachments: [
          {
            id: 'att_01jmockinvpdf0001',
            filename: 'INV-2026-0412.pdf',
            content_type: 'application/pdf',
            size: 18420,
            content: Buffer.from('%PDF-1.4 mock invoice pdf').toString('base64'),
          },
        ],
        scheduled_at: null,
        created_at: minsAgo(48),
        last_event: 'opened',
        template_id: null,
        share_url: null,
        metrics: { sent: 1, delivered: 1, opened: 2, clicked: 1, bounced: 0, complained: 0 },
      },
      {
        object: 'email',
        id: 'em_01jmockbounced000003',
        from: 'Acme <alerts@acme.dev>',
        to: ['bounced@resend.dev'],
        cc: null,
        bcc: null,
        reply_to: null,
        subject: 'Weekly API usage digest',
        html: '<p>Your weekly API digest is attached.</p>',
        text: 'Your weekly API digest is attached.',
        headers: null,
        tags: [{ name: 'env', value: 'test' }],
        attachments: [],
        scheduled_at: null,
        created_at: minsAgo(125),
        last_event: 'bounced',
        template_id: null,
        share_url: null,
        metrics: { sent: 1, delivered: 0, opened: 0, clicked: 0, bounced: 1, complained: 0 },
      },
    ];

    this.receivingEmails = [
      {
        object: 'email',
        id: 'inb_01jmockinbound00001',
        to: ['support@acme.dev'],
        from: 'Maya Lin <maya@customer.org>',
        created_at: minsAgo(32),
        subject: 'Re: Webhook signature verification question',
        html: '<p>Hi team, thanks for the quick turnaround—our Svix HMAC check now passes cleanly!</p>',
        text: 'Hi team, thanks for the quick turnaround—our Svix HMAC check now passes cleanly!',
        headers: {
          'message-id': '<msg-98123@customer.org>',
          'return-path': 'maya@customer.org',
        },
        message_id: '<msg-98123@customer.org>',
        cc: [],
        bcc: [],
        reply_to: ['maya@customer.org'],
        attachments: [],
      },
    ];

    this.broadcasts = [
      {
        object: 'broadcast',
        id: 'brd_01jmockrelease00001',
        name: 'SDK v4 Release Announcement',
        audience_id: audienceId,
        segment_id: segmentId,
        topic_id: topicId,
        from: 'Acme Changelog <changelog@acme.dev>',
        subject: 'Introducing Batch Templates & Inbound Receiving',
        reply_to: ['feedback@acme.dev'],
        preview_text: 'New features shipped this week.',
        html: '<h2>What is new in Acme</h2><p>Batch templates and inbound routing are now live.</p>',
        text: 'What is new in Acme: Batch templates and inbound routing are now live.',
        status: 'sent',
        created_at: minsAgo(600),
        scheduled_at: null,
        sent_at: minsAgo(590),
        recipients: [
          { email: 'ada@example.com', contact_id: 'con_01jmockada000000001', status: 'opened', sent_at: minsAgo(590) },
          { email: 'linus@example.com', contact_id: 'con_01jmocklinus0000002', status: 'delivered', sent_at: minsAgo(590) },
        ],
        clicks: [
          {
            url: 'https://acme.dev/changelog/sdk-v4',
            clicks: 4,
            unique_clicks: 2,
            last_clicked_at: minsAgo(410),
          },
        ],
      },
    ];

    const webhookId = 'wh_01jmockdefault00001';
    this.webhooks = [
      {
        object: 'webhook',
        id: webhookId,
        endpoint: 'http://localhost:3000/_mock/webhook-sink',
        events: ['email.sent', 'email.delivered', 'email.bounced', 'email.complained', 'email.opened'],
        status: 'enabled',
        signing_secret: 'whsec_bW9ja19yZXNlbmRfc2lnbmluZ19zZWNyZXQ=',
        created_at: minsAgo(1440),
      },
    ];

    this.webhookEvents = [
      {
        object: 'event',
        id: 'evt_01jmockevent0000001',
        type: 'email.delivered',
        created_at: minsAgo(14),
        data: {
          email_id: 'em_01jmockwelcome000001',
          from: 'Acme <onboarding@acme.dev>',
          to: ['ada@example.com'],
          subject: 'Verify your Acme workspace email',
          created_at: minsAgo(14),
        },
      },
    ];

    this.webhookAttempts = [
      {
        id: 'att_01jmockwhattempt001',
        event_id: 'evt_01jmockevent0000001',
        webhook_id: webhookId,
        endpoint: 'http://localhost:3000/_mock/webhook-sink',
        status: 'succeeded',
        response_code: 200,
        response_body: '{"received":true}',
        error_message: null,
        duration_ms: 4,
        created_at: minsAgo(14),
        headers: {
          'svix-id': 'msg_01jmockevent0000001',
          'svix-timestamp': String(Math.floor((now.getTime() - 14 * 60_000) / 1000)),
          'svix-signature': 'v1,mockSignedPayloadDigest==',
        },
      },
    ];

    this.notify();
  }

  checkIdempotency(key: string | undefined, requestHash: string): { hit: true; statusCode: number; body: unknown } | { conflict: true } | { hit: false } {
    if (!key) return { hit: false };
    const existing = this.idempotency.get(key);
    if (!existing) return { hit: false };
    if (existing.requestHash !== requestHash) {
      return { conflict: true };
    }
    return { hit: true, statusCode: existing.statusCode, body: existing.body };
  }

  storeIdempotency(key: string | undefined, requestHash: string, statusCode: number, body: unknown): void {
    if (!key) return;
    this.idempotency.set(key, { requestHash, statusCode, body, createdAt: Date.now() });
  }

  recordLog(entry: Omit<ApiLogRecord, 'object' | 'id'>): ApiLogRecord {
    const log: ApiLogRecord = {
      object: 'log',
      id: `log_${randomUUID().replace(/-/g, '').slice(0, 20)}`,
      ...entry,
    };
    this.logs.unshift(log);
    if (this.logs.length > 500) {
      this.logs = this.logs.slice(0, 500);
    }
    this.notify();
    return log;
  }

  renderTemplate(templateIdOrAlias: string, variables: Record<string, string | number | boolean> = {}): {
    template: TemplateRecord | undefined;
    html: string | null;
    text: string | null;
    subject: string | null;
    from: string | null;
    reply_to: string[] | null;
  } {
    const template = this.templates.find((t) => t.id === templateIdOrAlias || t.alias === templateIdOrAlias);
    if (!template) {
      return { template: undefined, html: null, text: null, subject: null, from: null, reply_to: null };
    }

    const merged: Record<string, string> = {};
    for (const v of template.variables) {
      const fb = v.fallbackValue ?? v.fallback_value;
      if (fb !== undefined && fb !== null) {
        merged[v.key] = String(fb);
      }
    }
    for (const [k, v] of Object.entries(variables)) {
      if (v !== undefined && v !== null) merged[k] = String(v);
    }

    const interpolate = (input: string | null): string | null => {
      if (!input) return input;
      return input
        .replace(/\{\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}\}/g, (_, key) => merged[key] ?? '')
        .replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_, key) => merged[key] ?? '');
    };

    return {
      template,
      html: interpolate(template.html),
      text: interpolate(template.text),
      subject: interpolate(template.subject),
      from: template.from,
      reply_to: template.reply_to,
    };
  }

  createEmail(payload: Record<string, unknown>): { email?: EmailRecord; error?: { statusCode: number; name: string; message: string } } {
    const toList = normalizeArray(payload.to as string | string[]);
    if (toList.length === 0) {
      return {
        error: {
          statusCode: 422,
          name: 'validation_error',
          message: 'Missing `to` field. At least one recipient email address is required.',
        },
      };
    }

    let html = typeof payload.html === 'string' ? payload.html : null;
    let text = typeof payload.text === 'string' ? payload.text : null;
    let subject = typeof payload.subject === 'string' ? payload.subject : null;
    let from = typeof payload.from === 'string' ? payload.from : null;
    let replyTo = normalizeArray((payload.reply_to ?? payload.replyTo) as string | string[]);
    let templateId: string | null = null;

    if (payload.template && typeof payload.template === 'object') {
      const tplInput = payload.template as { id?: string; variables?: Record<string, string | number | boolean> };
      if (!tplInput.id) {
        return {
          error: {
            statusCode: 422,
            name: 'validation_error',
            message: 'Template object must include `id`.',
          },
        };
      }
      const rendered = this.renderTemplate(tplInput.id, tplInput.variables ?? {});
      if (!rendered.template) {
        return {
          error: {
            statusCode: 404,
            name: 'not_found',
            message: `Template "${tplInput.id}" not found.`,
          },
        };
      }
      templateId = rendered.template.id;
      html = html ?? rendered.html;
      text = text ?? rendered.text;
      subject = subject ?? rendered.subject;
      from = from ?? rendered.from;
      if (replyTo.length === 0 && rendered.reply_to) {
        replyTo = rendered.reply_to;
      }
    }

    if (!from) {
      return {
        error: {
          statusCode: 422,
          name: 'validation_error',
          message: 'Missing `from` field.',
        },
      };
    }

    if (!subject) {
      return {
        error: {
          statusCode: 422,
          name: 'validation_error',
          message: 'Missing `subject` field.',
        },
      };
    }

    // Handle React element JSON fallback if someone sends `react` over HTTP
    if (!html && !text && payload.react) {
      html = `<pre style="font-family:monospace;">${JSON.stringify(payload.react, null, 2)}</pre>`;
    }

    if (!html && !text) {
      return {
        error: {
          statusCode: 422,
          name: 'validation_error',
          message: 'Missing `html` or `text` field.',
        },
      };
    }

    const scheduledAtRaw = (payload.scheduled_at ?? payload.scheduledAt) as string | undefined;
    const scheduledAt = scheduledAtRaw ? String(scheduledAtRaw) : null;

    const attachmentsInput = Array.isArray(payload.attachments) ? payload.attachments : [];
    const attachments: EmailAttachment[] = attachmentsInput.map((rawAtt, idx) => {
      const att = rawAtt as Record<string, unknown>;
      const contentStr = typeof att.content === 'string' ? att.content : undefined;
      const estimatedSize = contentStr ? Buffer.from(contentStr, 'base64').length : 1024;
      const attId = `att_${randomUUID().replace(/-/g, '').slice(0, 18)}_${idx}`;
      return {
        id: attId,
        filename: String(att.filename ?? `attachment-${idx + 1}`),
        content_type: String(att.content_type ?? att.contentType ?? 'application/octet-stream'),
        size: estimatedSize,
        content: contentStr,
        path: typeof att.path === 'string' ? att.path : undefined,
        content_id: typeof att.content_id === 'string' ? att.content_id : undefined,
        download_url: `/emails/attachments/${attId}`,
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      };
    });

    const cc = normalizeArray(payload.cc as string | string[]);
    const bcc = normalizeArray(payload.bcc as string | string[]);
    const tags = Array.isArray(payload.tags)
      ? (payload.tags as Array<{ name: string; value: string }>).map((t) => ({
          name: String(t.name),
          value: String(t.value),
        }))
      : null;

    // Resend magic test addresses semantics
    let initialEvent: EmailLastEvent = scheduledAt ? 'scheduled' : 'delivered';
    const joinedTo = toList.join(',').toLowerCase();
    if (!scheduledAt) {
      if (joinedTo.includes('bounced@resend.dev')) initialEvent = 'bounced';
      else if (joinedTo.includes('complained@resend.dev')) initialEvent = 'complained';
      else if (joinedTo.includes('suppressed@resend.dev')) initialEvent = 'suppressed';
      else if (joinedTo.includes('delivered@resend.dev')) initialEvent = 'delivered';
    }

    const nowIso = new Date().toISOString();
    const email: EmailRecord = {
      object: 'email',
      id: `em_${randomUUID().replace(/-/g, '')}`,
      from,
      to: toList,
      cc: cc.length ? cc : null,
      bcc: bcc.length ? bcc : null,
      reply_to: replyTo.length ? replyTo : null,
      subject,
      html,
      text,
      headers: payload.headers && typeof payload.headers === 'object' ? (payload.headers as Record<string, string>) : null,
      tags,
      attachments,
      scheduled_at: scheduledAt,
      created_at: nowIso,
      last_event: initialEvent,
      template_id: templateId,
      share_url: null,
      metrics: {
        sent: 1,
        delivered: initialEvent === 'delivered' ? 1 : 0,
        opened: 0,
        clicked: 0,
        bounced: initialEvent === 'bounced' ? 1 : 0,
        complained: initialEvent === 'complained' ? 1 : 0,
      },
    };

    this.emails.unshift(email);
    this.notify();

    // Emit webhook events asynchronously without blocking response
    const webhookEventType: WebhookEventType = scheduledAt
      ? 'email.scheduled'
      : initialEvent === 'bounced'
        ? 'email.bounced'
        : initialEvent === 'complained'
          ? 'email.complained'
          : 'email.delivered';

    if (!scheduledAt) {
      void this.emitEvent('email.sent', {
        email_id: email.id,
        from: email.from,
        to: email.to,
        subject: email.subject,
        created_at: email.created_at,
      });
    }
    void this.emitEvent(webhookEventType, {
      email_id: email.id,
      from: email.from,
      to: email.to,
      subject: email.subject,
      created_at: email.created_at,
    });

    return { email };
  }

  async simulateEmailEvent(emailId: string, eventType: WebhookEventType): Promise<EmailRecord | null> {
    const email = this.emails.find((e) => e.id === emailId);
    if (!email) return null;

    const map: Partial<Record<WebhookEventType, EmailLastEvent>> = {
      'email.sent': 'sent',
      'email.delivered': 'delivered',
      'email.delivery_delayed': 'delivery_delayed',
      'email.complained': 'complained',
      'email.bounced': 'bounced',
      'email.opened': 'opened',
      'email.clicked': 'clicked',
      'email.scheduled': 'scheduled',
      'email.canceled': 'canceled',
    };

    if (map[eventType]) {
      email.last_event = map[eventType]!;
    }
    if (eventType === 'email.delivered') email.metrics.delivered += 1;
    if (eventType === 'email.opened') email.metrics.opened += 1;
    if (eventType === 'email.clicked') email.metrics.clicked += 1;
    if (eventType === 'email.bounced') email.metrics.bounced += 1;
    if (eventType === 'email.complained') email.metrics.complained += 1;

    this.notify();

    await this.emitEvent(eventType, {
      email_id: email.id,
      from: email.from,
      to: email.to,
      subject: email.subject,
      created_at: new Date().toISOString(),
    });

    return email;
  }

  async emitEvent(type: WebhookEventType, data: Record<string, unknown>): Promise<WebhookEventRecord> {
    const event: WebhookEventRecord = {
      object: 'event',
      id: `evt_${randomUUID().replace(/-/g, '').slice(0, 22)}`,
      type,
      created_at: new Date().toISOString(),
      data,
    };

    this.webhookEvents.unshift(event);
    if (this.webhookEvents.length > 300) {
      this.webhookEvents = this.webhookEvents.slice(0, 300);
    }

    const targets = this.webhooks.filter((w) => w.status === 'enabled' && w.events.includes(type));
    for (const wh of targets) {
      await this.deliverWebhookToTarget(wh, event);
    }

    this.notify();
    return event;
  }

  async deliverWebhookToTarget(webhook: WebhookRecord, event: WebhookEventRecord): Promise<WebhookAttemptRecord> {
    const svixId = `msg_${event.id}`;
    const timestamp = String(Math.floor(Date.now() / 1000));
    const bodyStr = JSON.stringify({
      type: event.type,
      created_at: event.created_at,
      data: event.data,
    });
    const signature = signSvixPayload(webhook.signing_secret, svixId, timestamp, bodyStr);

    const headers: Record<string, string> = {
      'content-type': 'application/json',
      'svix-id': svixId,
      'svix-timestamp': timestamp,
      'svix-signature': signature,
      'user-agent': 'Resend-Webhook/1.0 (mock-resend)',
    };

    const start = Date.now();

    // Built-in local loopback sink avoids self-request deadlocks/failures in headless or custom ports
    if (!this.deliverWebhooks || webhook.endpoint.endsWith('/_mock/webhook-sink')) {
      const attempt: WebhookAttemptRecord = {
        id: `att_${randomUUID().replace(/-/g, '').slice(0, 18)}`,
        event_id: event.id,
        webhook_id: webhook.id,
        endpoint: webhook.endpoint,
        status: this.deliverWebhooks ? 'succeeded' : 'skipped',
        response_code: this.deliverWebhooks ? 200 : null,
        response_body: this.deliverWebhooks ? '{"received":true,"sink":"mock-resend-local"}' : null,
        error_message: null,
        duration_ms: Math.max(1, Date.now() - start),
        created_at: new Date().toISOString(),
        headers,
      };
      this.webhookAttempts.unshift(attempt);
      return attempt;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(webhook.endpoint, {
        method: 'POST',
        headers,
        body: bodyStr,
        signal: controller.signal,
      });
      clearTimeout(timer);
      const respText = await res.text().catch(() => '');
      const attempt: WebhookAttemptRecord = {
        id: `att_${randomUUID().replace(/-/g, '').slice(0, 18)}`,
        event_id: event.id,
        webhook_id: webhook.id,
        endpoint: webhook.endpoint,
        status: res.ok ? 'succeeded' : 'failed',
        response_code: res.status,
        response_body: respText.slice(0, 2000),
        error_message: res.ok ? null : `HTTP ${res.status}`,
        duration_ms: Date.now() - start,
        created_at: new Date().toISOString(),
        headers,
      };
      this.webhookAttempts.unshift(attempt);
      return attempt;
    } catch (err) {
      const attempt: WebhookAttemptRecord = {
        id: `att_${randomUUID().replace(/-/g, '').slice(0, 18)}`,
        event_id: event.id,
        webhook_id: webhook.id,
        endpoint: webhook.endpoint,
        status: 'failed',
        response_code: null,
        response_body: null,
        error_message: err instanceof Error ? err.message : 'Network error',
        duration_ms: Date.now() - start,
        created_at: new Date().toISOString(),
        headers,
      };
      this.webhookAttempts.unshift(attempt);
      return attempt;
    }
  }

  static generateToken(): string {
    return `re_mock_${randomBytes(16).toString('hex')}`;
  }

  static generateSigningSecret(): string {
    return `whsec_${randomBytes(24).toString('base64')}`;
  }
}
