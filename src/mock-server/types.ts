export type EmailLastEvent =
  | 'sent'
  | 'delivered'
  | 'delivery_delayed'
  | 'complained'
  | 'bounced'
  | 'opened'
  | 'clicked'
  | 'scheduled'
  | 'canceled'
  | 'suppressed';

export interface EmailAttachment {
  id: string;
  filename: string;
  content_type: string;
  size: number;
  content?: string;
  path?: string;
  content_id?: string;
  download_url?: string;
  expires_at?: string;
}

export interface EmailTag {
  name: string;
  value: string;
}

export interface EmailMetrics {
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  bounced: number;
  complained: number;
}

export interface EmailRecord {
  object: 'email';
  id: string;
  from: string;
  to: string[];
  cc: string[] | null;
  bcc: string[] | null;
  reply_to: string[] | null;
  subject: string;
  html: string | null;
  text: string | null;
  headers: Record<string, string> | null;
  tags: EmailTag[] | null;
  attachments: EmailAttachment[];
  scheduled_at: string | null;
  created_at: string;
  last_event: EmailLastEvent;
  template_id?: string | null;
  share_url?: string | null;
  metrics: EmailMetrics;
}

export interface ReceivingEmailRecord {
  object: 'email';
  id: string;
  to: string[];
  from: string;
  created_at: string;
  subject: string;
  html: string | null;
  text: string | null;
  headers: Record<string, string>;
  message_id: string;
  cc: string[];
  bcc: string[];
  reply_to: string[];
  attachments: EmailAttachment[];
}

export interface DomainDnsRecord {
  record: 'SPF' | 'DKIM' | 'MX' | 'Receiving';
  name: string;
  type: 'TXT' | 'MX' | 'CNAME';
  ttl: string;
  status: 'not_started' | 'pending' | 'verified' | 'failed';
  value: string;
  priority?: number;
}

export interface DomainCapabilities {
  sending: 'enabled' | 'disabled';
  receiving: 'enabled' | 'disabled';
}

export interface DomainRecord {
  object: 'domain';
  id: string;
  name: string;
  status: 'not_started' | 'pending' | 'verified' | 'failed' | 'temporary_failure';
  created_at: string;
  region: 'us-east-1' | 'eu-west-1' | 'sa-east-1' | 'ap-northeast-1';
  open_tracking: boolean;
  click_tracking: boolean;
  tls: 'enforced' | 'opportunistic';
  custom_return_path?: string;
  capabilities: DomainCapabilities;
  forge_enabled?: boolean;
  records: DomainDnsRecord[];
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  token_prefix: string;
  token?: string;
  permission: 'full_access' | 'sending_access';
  domain_id?: string | null;
  created_at: string;
  last_used_at: string | null;
}

export interface AudienceRecord {
  object: 'audience';
  id: string;
  name: string;
  created_at: string;
}

export interface SegmentRecord {
  object: 'segment';
  id: string;
  name: string;
  created_at: string;
}

export interface ContactRecord {
  object: 'contact';
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  created_at: string;
  unsubscribed: boolean;
  audience_id?: string | null;
  segment_ids: string[];
  topic_subscriptions: Record<string, 'opt_in' | 'opt_out'>;
  properties: Record<string, string | number | boolean | null>;
}

export interface ContactPropertyRecord {
  object: 'contact_property';
  id: string;
  key: string;
  type: 'string' | 'number';
  fallback_value: string | number | null;
  created_at: string;
}

export interface TopicRecord {
  object: 'topic';
  id: string;
  name: string;
  description: string | null;
  default_subscription: 'opt_in' | 'opt_out';
  visibility: 'public' | 'private';
  created_at: string;
}

export interface TemplateVariable {
  id?: string;
  key: string;
  type: 'string' | 'number';
  fallbackValue?: string | number | null;
  fallback_value?: string | number | null;
}

export interface TemplateRecord {
  object: 'template';
  id: string;
  name: string;
  alias: string | null;
  from: string | null;
  subject: string | null;
  reply_to: string[] | null;
  html: string | null;
  text: string | null;
  status: 'draft' | 'published';
  variables: TemplateVariable[];
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

export interface BroadcastRecipientRecord {
  email: string;
  contact_id: string;
  status: 'sent' | 'delivered' | 'bounced' | 'opened';
  sent_at: string;
}

export interface BroadcastClickRecord {
  url: string;
  clicks: number;
  unique_clicks: number;
  last_clicked_at: string;
}

export interface BroadcastRecord {
  object: 'broadcast';
  id: string;
  name: string | null;
  audience_id: string | null;
  segment_id: string | null;
  topic_id: string | null;
  from: string;
  subject: string;
  reply_to: string[] | null;
  preview_text: string | null;
  html: string | null;
  text: string | null;
  status: 'draft' | 'queued' | 'sent' | 'scheduled';
  created_at: string;
  scheduled_at: string | null;
  sent_at: string | null;
  recipients: BroadcastRecipientRecord[];
  clicks: BroadcastClickRecord[];
}

export type WebhookEventType =
  | 'email.sent'
  | 'email.delivered'
  | 'email.delivery_delayed'
  | 'email.complained'
  | 'email.bounced'
  | 'email.opened'
  | 'email.clicked'
  | 'email.scheduled'
  | 'email.canceled'
  | 'email.failed'
  | 'email.received'
  | 'contact.created'
  | 'contact.updated'
  | 'contact.deleted'
  | 'domain.created'
  | 'domain.updated'
  | 'domain.deleted';

export interface WebhookRecord {
  object: 'webhook';
  id: string;
  endpoint: string;
  events: WebhookEventType[];
  status: 'enabled' | 'disabled';
  signing_secret: string;
  created_at: string;
}

export interface WebhookAttemptRecord {
  id: string;
  event_id: string;
  webhook_id: string;
  endpoint: string;
  status: 'succeeded' | 'failed' | 'skipped';
  response_code: number | null;
  response_body: string | null;
  error_message: string | null;
  duration_ms: number;
  created_at: string;
  headers: Record<string, string>;
}

export interface WebhookEventRecord {
  object: 'event';
  id: string;
  type: WebhookEventType;
  created_at: string;
  data: Record<string, unknown>;
}

export interface ApiLogRecord {
  object: 'log';
  id: string;
  endpoint: string;
  method: string;
  status_code: number;
  user_agent: string | null;
  created_at: string;
  duration_ms: number;
  request_headers: Record<string, string>;
  request_body: unknown;
  response_body: unknown;
}

export interface MockResendOptions {
  requireAuth?: boolean;
  strictHeaders?: boolean;
  seed?: boolean;
  dataFile?: string;
  deliverWebhooks?: boolean;
  quiet?: boolean;
}

export interface ResendErrorBody {
  statusCode: number;
  name: string;
  message: string;
}
