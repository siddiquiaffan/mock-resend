export interface EndpointSpec {
  id: string;
  group:
    | 'Emails'
    | 'Receiving'
    | 'Domains'
    | 'API Keys'
    | 'Audiences'
    | 'Contacts'
    | 'Segments'
    | 'Contact Properties'
    | 'Topics'
    | 'Templates'
    | 'Broadcasts'
    | 'Webhooks'
    | 'Logs';
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  summary: string;
  sampleBody?: Record<string, unknown> | Array<Record<string, unknown>>;
}

export const RESEND_API_ENDPOINTS: EndpointSpec[] = [
  // Emails
  {
    id: 'send-email',
    group: 'Emails',
    method: 'POST',
    path: '/emails',
    summary: 'Send an email (supports HTML, text, attachments, tags, templates, scheduling)',
    sampleBody: {
      from: 'Acme <onboarding@acme.dev>',
      to: ['developer@example.com'],
      subject: 'Hello from mock-resend',
      html: '<strong>It works locally!</strong>',
      tags: [{ name: 'category', value: 'welcome' }],
    },
  },
  {
    id: 'send-batch-emails',
    group: 'Emails',
    method: 'POST',
    path: '/emails/batch',
    summary: 'Send up to 100 emails in a single batch',
    sampleBody: [
      {
        from: 'Acme <onboarding@acme.dev>',
        to: ['alice@example.com'],
        subject: 'Batch Message 1',
        html: '<p>Hi Alice</p>',
      },
      {
        from: 'Acme <onboarding@acme.dev>',
        to: ['bob@example.com'],
        subject: 'Batch Message 2',
        html: '<p>Hi Bob</p>',
      },
    ],
  },
  { id: 'list-emails', group: 'Emails', method: 'GET', path: '/emails', summary: 'List sent emails' },
  {
    id: 'get-email',
    group: 'Emails',
    method: 'GET',
    path: '/emails/em_01jmockwelcome000001',
    summary: 'Retrieve a single sent email',
  },
  {
    id: 'update-email',
    group: 'Emails',
    method: 'PATCH',
    path: '/emails/em_01jmockwelcome000001',
    summary: 'Update a scheduled email',
    sampleBody: { scheduled_at: new Date(Date.now() + 3600_000).toISOString() },
  },
  {
    id: 'cancel-email',
    group: 'Emails',
    method: 'POST',
    path: '/emails/em_01jmockwelcome000001/cancel',
    summary: 'Cancel a scheduled email',
  },
  {
    id: 'share-email',
    group: 'Emails',
    method: 'POST',
    path: '/emails/em_01jmockwelcome000001/share',
    summary: 'Create a shareable preview URL for an email',
  },
  {
    id: 'list-email-attachments',
    group: 'Emails',
    method: 'GET',
    path: '/emails/em_01jmockinvoice000002/attachments',
    summary: 'List attachments for a sent email',
  },
  {
    id: 'get-email-attachment',
    group: 'Emails',
    method: 'GET',
    path: '/emails/em_01jmockinvoice000002/attachments/att_01jmockinvpdf0001',
    summary: 'Retrieve a single attachment from a sent email',
  },
  {
    id: 'get-email-metrics',
    group: 'Emails',
    method: 'GET',
    path: '/emails/em_01jmockwelcome000001/metrics',
    summary: 'Retrieve delivery and engagement metrics for an email',
  },

  // Receiving
  { id: 'list-receiving-emails', group: 'Receiving', method: 'GET', path: '/emails/receiving', summary: 'List received inbound emails' },
  {
    id: 'get-receiving-email',
    group: 'Receiving',
    method: 'GET',
    path: '/emails/receiving/inb_01jmockinbound00001',
    summary: 'Retrieve a single inbound email',
  },
  {
    id: 'list-receiving-attachments',
    group: 'Receiving',
    method: 'GET',
    path: '/emails/receiving/inb_01jmockinbound00001/attachments',
    summary: 'List attachments for an inbound email',
  },
  {
    id: 'get-receiving-attachment',
    group: 'Receiving',
    method: 'GET',
    path: '/emails/receiving/inb_01jmockinbound00001/attachments/att_id',
    summary: 'Retrieve an inbound email attachment',
  },

  // Domains
  {
    id: 'create-domain',
    group: 'Domains',
    method: 'POST',
    path: '/domains',
    summary: 'Create a sending/receiving domain',
    sampleBody: { name: 'mail.example.org', region: 'us-east-1' },
  },
  { id: 'list-domains', group: 'Domains', method: 'GET', path: '/domains', summary: 'List all domains' },
  { id: 'get-domain', group: 'Domains', method: 'GET', path: '/domains/dom_01jmockverified0001', summary: 'Retrieve domain details & DNS records' },
  {
    id: 'update-domain',
    group: 'Domains',
    method: 'PATCH',
    path: '/domains/dom_01jmockverified0001',
    summary: 'Update domain tracking, TLS, or capabilities',
    sampleBody: { open_tracking: true, click_tracking: true, tls: 'enforced' },
  },
  { id: 'verify-domain', group: 'Domains', method: 'POST', path: '/domains/dom_01jmockpending00002/verify', summary: 'Verify domain DNS records' },
  {
    id: 'claim-domain',
    group: 'Domains',
    method: 'POST',
    path: '/domains/claim',
    summary: 'Claim ownership of a domain',
    sampleBody: { name: 'claimed.example.dev' },
  },
  { id: 'forge-domain', group: 'Domains', method: 'POST', path: '/domains/dom_01jmockverified0001/forge', summary: 'Enable Forge for a domain' },
  { id: 'delete-domain', group: 'Domains', method: 'DELETE', path: '/domains/dom_01jmockpending00002', summary: 'Delete a domain' },

  // API Keys
  {
    id: 'create-api-key',
    group: 'API Keys',
    method: 'POST',
    path: '/api-keys',
    summary: 'Create a new API key',
    sampleBody: { name: 'Production Key', permission: 'full_access' },
  },
  { id: 'list-api-keys', group: 'API Keys', method: 'GET', path: '/api-keys', summary: 'List API keys' },
  {
    id: 'update-api-key',
    group: 'API Keys',
    method: 'PATCH',
    path: '/api-keys/key_01jmocksendonly0002',
    summary: 'Rename an API key',
    sampleBody: { name: 'Renamed CI Key' },
  },
  { id: 'delete-api-key', group: 'API Keys', method: 'DELETE', path: '/api-keys/key_01jmocksendonly0002', summary: 'Delete an API key' },

  // Audiences
  {
    id: 'create-audience',
    group: 'Audiences',
    method: 'POST',
    path: '/audiences',
    summary: 'Create an audience',
    sampleBody: { name: 'Newsletter Subscribers' },
  },
  { id: 'list-audiences', group: 'Audiences', method: 'GET', path: '/audiences', summary: 'List audiences' },
  { id: 'get-audience', group: 'Audiences', method: 'GET', path: '/audiences/aud_01jmockcustomers001', summary: 'Retrieve an audience' },
  { id: 'delete-audience', group: 'Audiences', method: 'DELETE', path: '/audiences/aud_01jmockcustomers001', summary: 'Delete an audience' },
  {
    id: 'create-audience-contact',
    group: 'Audiences',
    method: 'POST',
    path: '/audiences/aud_01jmockcustomers001/contacts',
    summary: 'Create a contact inside an audience',
    sampleBody: { email: 'steve@example.com', first_name: 'Steve', last_name: 'Wozniak', unsubscribed: false },
  },
  {
    id: 'list-audience-contacts',
    group: 'Audiences',
    method: 'GET',
    path: '/audiences/aud_01jmockcustomers001/contacts',
    summary: 'List contacts in an audience',
  },
  {
    id: 'get-audience-contact',
    group: 'Audiences',
    method: 'GET',
    path: '/audiences/aud_01jmockcustomers001/contacts/con_01jmockada000000001',
    summary: 'Retrieve an audience contact by ID or email',
  },
  {
    id: 'update-audience-contact',
    group: 'Audiences',
    method: 'PATCH',
    path: '/audiences/aud_01jmockcustomers001/contacts/con_01jmockada000000001',
    summary: 'Update an audience contact',
    sampleBody: { first_name: 'Ada', unsubscribed: false },
  },
  {
    id: 'delete-audience-contact',
    group: 'Audiences',
    method: 'DELETE',
    path: '/audiences/aud_01jmockcustomers001/contacts/con_01jmockgrace0000003',
    summary: 'Delete an audience contact',
  },

  // Contacts
  {
    id: 'create-contact',
    group: 'Contacts',
    method: 'POST',
    path: '/contacts',
    summary: 'Create a global contact',
    sampleBody: { email: 'margaret@example.com', first_name: 'Margaret', last_name: 'Hamilton', unsubscribed: false },
  },
  { id: 'list-contacts', group: 'Contacts', method: 'GET', path: '/contacts', summary: 'List all contacts' },
  { id: 'get-contact', group: 'Contacts', method: 'GET', path: '/contacts/con_01jmockada000000001', summary: 'Retrieve contact by ID or email' },
  {
    id: 'update-contact',
    group: 'Contacts',
    method: 'PATCH',
    path: '/contacts/con_01jmockada000000001',
    summary: 'Update a contact',
    sampleBody: { unsubscribed: false, properties: { plan_tier: 'enterprise' } },
  },
  { id: 'delete-contact', group: 'Contacts', method: 'DELETE', path: '/contacts/con_01jmockgrace0000003', summary: 'Delete a contact' },
  {
    id: 'add-contact-segment',
    group: 'Contacts',
    method: 'POST',
    path: '/contacts/con_01jmockada000000001/segments/seg_01jmockbeta00000002',
    summary: 'Add contact to a segment',
  },
  {
    id: 'list-contact-segments',
    group: 'Contacts',
    method: 'GET',
    path: '/contacts/con_01jmockada000000001/segments',
    summary: 'List segments for a contact',
  },
  {
    id: 'remove-contact-segment',
    group: 'Contacts',
    method: 'DELETE',
    path: '/contacts/con_01jmockada000000001/segments/seg_01jmockbeta00000002',
    summary: 'Remove contact from a segment',
  },
  {
    id: 'get-contact-topics',
    group: 'Contacts',
    method: 'GET',
    path: '/contacts/con_01jmockada000000001/topics',
    summary: 'List topic subscriptions for a contact',
  },
  {
    id: 'update-contact-topics',
    group: 'Contacts',
    method: 'PATCH',
    path: '/contacts/con_01jmockada000000001/topics',
    summary: 'Update topic subscriptions for a contact',
    sampleBody: { topics: [{ id: 'top_01jmockchangelog001', subscription: 'opt_in' }] },
  },

  // Segments
  {
    id: 'create-segment',
    group: 'Segments',
    method: 'POST',
    path: '/segments',
    summary: 'Create a segment',
    sampleBody: { name: 'VIP Enterprise' },
  },
  { id: 'list-segments', group: 'Segments', method: 'GET', path: '/segments', summary: 'List all segments' },
  { id: 'get-segment', group: 'Segments', method: 'GET', path: '/segments/seg_01jmockprousers0001', summary: 'Retrieve a segment' },
  {
    id: 'update-segment',
    group: 'Segments',
    method: 'PATCH',
    path: '/segments/seg_01jmockprousers0001',
    summary: 'Rename a segment',
    sampleBody: { name: 'Pro & Growth Users' },
  },
  { id: 'delete-segment', group: 'Segments', method: 'DELETE', path: '/segments/seg_01jmockbeta00000002', summary: 'Delete a segment' },
  {
    id: 'list-segment-contacts',
    group: 'Segments',
    method: 'GET',
    path: '/segments/seg_01jmockprousers0001/contacts',
    summary: 'List contacts belonging to a segment',
  },

  // Contact Properties
  {
    id: 'create-contact-property',
    group: 'Contact Properties',
    method: 'POST',
    path: '/contact-properties',
    summary: 'Create a custom contact property',
    sampleBody: { key: 'company_name', type: 'string', fallback_value: 'Independent' },
  },
  { id: 'list-contact-properties', group: 'Contact Properties', method: 'GET', path: '/contact-properties', summary: 'List contact properties' },
  {
    id: 'get-contact-property',
    group: 'Contact Properties',
    method: 'GET',
    path: '/contact-properties/prop_01jmockplan0000001',
    summary: 'Retrieve a contact property',
  },
  {
    id: 'update-contact-property',
    group: 'Contact Properties',
    method: 'PATCH',
    path: '/contact-properties/prop_01jmockplan0000001',
    summary: 'Update a contact property',
    sampleBody: { fallback_value: 'starter' },
  },
  {
    id: 'delete-contact-property',
    group: 'Contact Properties',
    method: 'DELETE',
    path: '/contact-properties/prop_01jmockseats000002',
    summary: 'Delete a contact property',
  },

  // Topics
  {
    id: 'create-topic',
    group: 'Topics',
    method: 'POST',
    path: '/topics',
    summary: 'Create a subscription topic',
    sampleBody: { name: 'Weekly Digest', description: 'Top engineering links', default_subscription: 'opt_in', visibility: 'public' },
  },
  { id: 'list-topics', group: 'Topics', method: 'GET', path: '/topics', summary: 'List all topics' },
  { id: 'get-topic', group: 'Topics', method: 'GET', path: '/topics/top_01jmockchangelog001', summary: 'Retrieve a topic' },
  {
    id: 'update-topic',
    group: 'Topics',
    method: 'PATCH',
    path: '/topics/top_01jmockchangelog001',
    summary: 'Update a topic',
    sampleBody: { description: 'Weekly release notes and changelogs' },
  },
  { id: 'delete-topic', group: 'Topics', method: 'DELETE', path: '/topics/top_01jmocksecurity0002', summary: 'Delete a topic' },

  // Templates
  {
    id: 'create-template',
    group: 'Templates',
    method: 'POST',
    path: '/templates',
    summary: 'Create an email template with variables',
    sampleBody: {
      name: 'Order Confirmation',
      alias: 'order-confirmation',
      from: 'Store <orders@acme.dev>',
      subject: 'Order #{{{ORDER_ID}}} confirmed',
      html: '<p>Thanks for ordering <strong>{{{ITEM}}}</strong>.</p>',
      variables: [
        { key: 'ORDER_ID', type: 'string', fallbackValue: '1001' },
        { key: 'ITEM', type: 'string', fallbackValue: 'Keyboard' },
      ],
    },
  },
  { id: 'list-templates', group: 'Templates', method: 'GET', path: '/templates', summary: 'List templates' },
  { id: 'get-template', group: 'Templates', method: 'GET', path: '/templates/tpl_01jmockwelcome00001', summary: 'Retrieve template by ID or alias' },
  {
    id: 'update-template',
    group: 'Templates',
    method: 'PATCH',
    path: '/templates/tpl_01jmockwelcome00001',
    summary: 'Update a template',
    sampleBody: { subject: 'Welcome to Acme, {{{FIRST_NAME}}}!' },
  },
  { id: 'publish-template', group: 'Templates', method: 'POST', path: '/templates/tpl_01jmockwelcome00001/publish', summary: 'Publish a draft template' },
  { id: 'duplicate-template', group: 'Templates', method: 'POST', path: '/templates/tpl_01jmockwelcome00001/duplicate', summary: 'Duplicate a template' },
  { id: 'delete-template', group: 'Templates', method: 'DELETE', path: '/templates/tpl_01jmockwelcome00001', summary: 'Delete a template' },

  // Broadcasts
  {
    id: 'create-broadcast',
    group: 'Broadcasts',
    method: 'POST',
    path: '/broadcasts',
    summary: 'Create a broadcast campaign',
    sampleBody: {
      name: 'Spring Product Update',
      audience_id: 'aud_01jmockcustomers001',
      from: 'Acme <updates@acme.dev>',
      subject: 'New SDK features available',
      html: '<h1>Spring Update</h1><p>Check out our latest features.</p>',
    },
  },
  { id: 'list-broadcasts', group: 'Broadcasts', method: 'GET', path: '/broadcasts', summary: 'List broadcasts' },
  { id: 'get-broadcast', group: 'Broadcasts', method: 'GET', path: '/broadcasts/brd_01jmockrelease00001', summary: 'Retrieve a broadcast' },
  {
    id: 'update-broadcast',
    group: 'Broadcasts',
    method: 'PATCH',
    path: '/broadcasts/brd_01jmockrelease00001',
    summary: 'Update a broadcast',
    sampleBody: { name: 'SDK v4.1 Release Announcement' },
  },
  { id: 'send-broadcast', group: 'Broadcasts', method: 'POST', path: '/broadcasts/brd_01jmockrelease00001/send', summary: 'Send or schedule a broadcast' },
  { id: 'duplicate-broadcast', group: 'Broadcasts', method: 'POST', path: '/broadcasts/brd_01jmockrelease00001/duplicate', summary: 'Duplicate a broadcast' },
  { id: 'list-broadcast-recipients', group: 'Broadcasts', method: 'GET', path: '/broadcasts/brd_01jmockrelease00001/recipients', summary: 'List broadcast recipients' },
  { id: 'list-broadcast-clicks', group: 'Broadcasts', method: 'GET', path: '/broadcasts/brd_01jmockrelease00001/clicks', summary: 'List broadcast clicked links' },
  { id: 'delete-broadcast', group: 'Broadcasts', method: 'DELETE', path: '/broadcasts/brd_01jmockrelease00001', summary: 'Delete a broadcast' },

  // Webhooks
  {
    id: 'create-webhook',
    group: 'Webhooks',
    method: 'POST',
    path: '/webhooks',
    summary: 'Register a webhook endpoint with Svix signing secret',
    sampleBody: {
      endpoint: 'http://localhost:3000/_mock/webhook-sink',
      events: ['email.sent', 'email.delivered', 'email.bounced'],
    },
  },
  { id: 'list-webhooks', group: 'Webhooks', method: 'GET', path: '/webhooks', summary: 'List configured webhooks' },
  { id: 'get-webhook', group: 'Webhooks', method: 'GET', path: '/webhooks/wh_01jmockdefault00001', summary: 'Retrieve a webhook' },
  {
    id: 'update-webhook',
    group: 'Webhooks',
    method: 'PATCH',
    path: '/webhooks/wh_01jmockdefault00001',
    summary: 'Update webhook endpoint or subscribed events',
    sampleBody: { status: 'enabled', events: ['email.sent', 'email.delivered', 'email.opened', 'email.bounced'] },
  },
  { id: 'rotate-webhook-secret', group: 'Webhooks', method: 'POST', path: '/webhooks/wh_01jmockdefault00001/rotate-secret', summary: 'Rotate Svix signing secret' },
  { id: 'list-webhook-events', group: 'Webhooks', method: 'GET', path: '/webhooks/events', summary: 'List emitted webhook events' },
  { id: 'get-webhook-event', group: 'Webhooks', method: 'GET', path: '/webhooks/events/evt_01jmockevent0000001', summary: 'Retrieve a webhook event' },
  { id: 'replay-webhook-event', group: 'Webhooks', method: 'POST', path: '/webhooks/events/evt_01jmockevent0000001/replay', summary: 'Replay a webhook event to subscribers' },
  { id: 'list-webhook-attempts', group: 'Webhooks', method: 'GET', path: '/webhooks/events/evt_01jmockevent0000001/attempts', summary: 'List delivery attempts for an event' },
  { id: 'delete-webhook', group: 'Webhooks', method: 'DELETE', path: '/webhooks/wh_01jmockdefault00001', summary: 'Delete a webhook' },

  // Logs
  { id: 'list-logs', group: 'Logs', method: 'GET', path: '/logs', summary: 'List API request logs' },
  { id: 'get-log', group: 'Logs', method: 'GET', path: '/logs/log_id', summary: 'Retrieve a specific API log entry' },
];
