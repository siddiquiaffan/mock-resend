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
      { from: 'Acme <onboarding@acme.dev>', to: ['alice@example.com'], subject: 'Batch 1', html: '<p>Hi Alice</p>' },
      { from: 'Acme <onboarding@acme.dev>', to: ['bob@example.com'], subject: 'Batch 2', html: '<p>Hi Bob</p>' },
    ],
  },
  { id: 'list-emails', group: 'Emails', method: 'GET', path: '/emails', summary: 'List sent emails' },
  { id: 'get-email', group: 'Emails', method: 'GET', path: '/emails/em_01jmockwelcome000001', summary: 'Retrieve a single sent email' },
  { id: 'update-email', group: 'Emails', method: 'PATCH', path: '/emails/em_01jmockwelcome000001', summary: 'Update a scheduled email' },
  { id: 'cancel-email', group: 'Emails', method: 'POST', path: '/emails/em_01jmockwelcome000001/cancel', summary: 'Cancel a scheduled email' },
  { id: 'share-email', group: 'Emails', method: 'POST', path: '/emails/em_01jmockwelcome000001/share', summary: 'Create a shareable preview URL' },
  { id: 'list-email-attachments', group: 'Emails', method: 'GET', path: '/emails/em_01jmockinvoice000002/attachments', summary: 'List email attachments' },
  { id: 'get-email-attachment', group: 'Emails', method: 'GET', path: '/emails/em_01jmockinvoice000002/attachments/att_01jmockinvpdf0001', summary: 'Retrieve email attachment' },
  { id: 'get-email-metrics', group: 'Emails', method: 'GET', path: '/emails/em_01jmockwelcome000001/metrics', summary: 'Retrieve email metrics' },
  { id: 'list-receiving-emails', group: 'Receiving', method: 'GET', path: '/emails/receiving', summary: 'List received inbound emails' },
  { id: 'get-receiving-email', group: 'Receiving', method: 'GET', path: '/emails/receiving/inb_01jmockinbound00001', summary: 'Retrieve inbound email' },
  { id: 'list-receiving-attachments', group: 'Receiving', method: 'GET', path: '/emails/receiving/inb_01jmockinbound00001/attachments', summary: 'List inbound attachments' },
  { id: 'get-receiving-attachment', group: 'Receiving', method: 'GET', path: '/emails/receiving/inb_01jmockinbound00001/attachments/att_id', summary: 'Retrieve inbound attachment' },
  { id: 'create-domain', group: 'Domains', method: 'POST', path: '/domains', summary: 'Create domain' },
  { id: 'list-domains', group: 'Domains', method: 'GET', path: '/domains', summary: 'List domains' },
  { id: 'get-domain', group: 'Domains', method: 'GET', path: '/domains/dom_01jmockverified0001', summary: 'Retrieve domain' },
  { id: 'update-domain', group: 'Domains', method: 'PATCH', path: '/domains/dom_01jmockverified0001', summary: 'Update domain' },
  { id: 'verify-domain', group: 'Domains', method: 'POST', path: '/domains/dom_01jmockpending00002/verify', summary: 'Verify domain' },
  { id: 'claim-domain', group: 'Domains', method: 'POST', path: '/domains/claim', summary: 'Claim domain' },
  { id: 'forge-domain', group: 'Domains', method: 'POST', path: '/domains/dom_01jmockverified0001/forge', summary: 'Enable Forge for domain' },
  { id: 'delete-domain', group: 'Domains', method: 'DELETE', path: '/domains/dom_01jmockpending00002', summary: 'Delete domain' },
  { id: 'create-api-key', group: 'API Keys', method: 'POST', path: '/api-keys', summary: 'Create API key' },
  { id: 'list-api-keys', group: 'API Keys', method: 'GET', path: '/api-keys', summary: 'List API keys' },
  { id: 'update-api-key', group: 'API Keys', method: 'PATCH', path: '/api-keys/key_01jmocksendonly0002', summary: 'Update API key' },
  { id: 'delete-api-key', group: 'API Keys', method: 'DELETE', path: '/api-keys/key_01jmocksendonly0002', summary: 'Delete API key' },
  { id: 'create-audience', group: 'Audiences', method: 'POST', path: '/audiences', summary: 'Create audience' },
  { id: 'list-audiences', group: 'Audiences', method: 'GET', path: '/audiences', summary: 'List audiences' },
  { id: 'get-audience', group: 'Audiences', method: 'GET', path: '/audiences/aud_01jmockcustomers001', summary: 'Retrieve audience' },
  { id: 'delete-audience', group: 'Audiences', method: 'DELETE', path: '/audiences/aud_01jmockcustomers001', summary: 'Delete audience' },
  { id: 'create-audience-contact', group: 'Audiences', method: 'POST', path: '/audiences/aud_01jmockcustomers001/contacts', summary: 'Create audience contact' },
  { id: 'list-audience-contacts', group: 'Audiences', method: 'GET', path: '/audiences/aud_01jmockcustomers001/contacts', summary: 'List audience contacts' },
  { id: 'get-audience-contact', group: 'Audiences', method: 'GET', path: '/audiences/aud_01jmockcustomers001/contacts/con_01jmockada000000001', summary: 'Retrieve audience contact' },
  { id: 'update-audience-contact', group: 'Audiences', method: 'PATCH', path: '/audiences/aud_01jmockcustomers001/contacts/con_01jmockada000000001', summary: 'Update audience contact' },
  { id: 'delete-audience-contact', group: 'Audiences', method: 'DELETE', path: '/audiences/aud_01jmockcustomers001/contacts/con_01jmockgrace0000003', summary: 'Delete audience contact' },
  { id: 'create-contact', group: 'Contacts', method: 'POST', path: '/contacts', summary: 'Create contact' },
  { id: 'list-contacts', group: 'Contacts', method: 'GET', path: '/contacts', summary: 'List contacts' },
  { id: 'get-contact', group: 'Contacts', method: 'GET', path: '/contacts/con_01jmockada000000001', summary: 'Retrieve contact' },
  { id: 'update-contact', group: 'Contacts', method: 'PATCH', path: '/contacts/con_01jmockada000000001', summary: 'Update contact' },
  { id: 'delete-contact', group: 'Contacts', method: 'DELETE', path: '/contacts/con_01jmockgrace0000003', summary: 'Delete contact' },
  { id: 'add-contact-segment', group: 'Contacts', method: 'POST', path: '/contacts/con_01jmockada000000001/segments/seg_01jmockbeta00000002', summary: 'Add contact to segment' },
  { id: 'list-contact-segments', group: 'Contacts', method: 'GET', path: '/contacts/con_01jmockada000000001/segments', summary: 'List contact segments' },
  { id: 'remove-contact-segment', group: 'Contacts', method: 'DELETE', path: '/contacts/con_01jmockada000000001/segments/seg_01jmockbeta00000002', summary: 'Remove contact from segment' },
  { id: 'get-contact-topics', group: 'Contacts', method: 'GET', path: '/contacts/con_01jmockada000000001/topics', summary: 'List contact topics' },
  { id: 'update-contact-topics', group: 'Contacts', method: 'PATCH', path: '/contacts/con_01jmockada000000001/topics', summary: 'Update contact topics' },
  { id: 'create-segment', group: 'Segments', method: 'POST', path: '/segments', summary: 'Create segment' },
  { id: 'list-segments', group: 'Segments', method: 'GET', path: '/segments', summary: 'List segments' },
  { id: 'get-segment', group: 'Segments', method: 'GET', path: '/segments/seg_01jmockprousers0001', summary: 'Retrieve segment' },
  { id: 'update-segment', group: 'Segments', method: 'PATCH', path: '/segments/seg_01jmockprousers0001', summary: 'Update segment' },
  { id: 'delete-segment', group: 'Segments', method: 'DELETE', path: '/segments/seg_01jmockbeta00000002', summary: 'Delete segment' },
  { id: 'list-segment-contacts', group: 'Segments', method: 'GET', path: '/segments/seg_01jmockprousers0001/contacts', summary: 'List segment contacts' },
  { id: 'create-contact-property', group: 'Contact Properties', method: 'POST', path: '/contact-properties', summary: 'Create contact property' },
  { id: 'list-contact-properties', group: 'Contact Properties', method: 'GET', path: '/contact-properties', summary: 'List contact properties' },
  { id: 'get-contact-property', group: 'Contact Properties', method: 'GET', path: '/contact-properties/prop_01jmockplan0000001', summary: 'Retrieve contact property' },
  { id: 'update-contact-property', group: 'Contact Properties', method: 'PATCH', path: '/contact-properties/prop_01jmockplan0000001', summary: 'Update contact property' },
  { id: 'delete-contact-property', group: 'Contact Properties', method: 'DELETE', path: '/contact-properties/prop_01jmockseats000002', summary: 'Delete contact property' },
  { id: 'create-topic', group: 'Topics', method: 'POST', path: '/topics', summary: 'Create topic' },
  { id: 'list-topics', group: 'Topics', method: 'GET', path: '/topics', summary: 'List topics' },
  { id: 'get-topic', group: 'Topics', method: 'GET', path: '/topics/top_01jmockchangelog001', summary: 'Retrieve topic' },
  { id: 'update-topic', group: 'Topics', method: 'PATCH', path: '/topics/top_01jmockchangelog001', summary: 'Update topic' },
  { id: 'delete-topic', group: 'Topics', method: 'DELETE', path: '/topics/top_01jmocksecurity0002', summary: 'Delete topic' },
  { id: 'create-template', group: 'Templates', method: 'POST', path: '/templates', summary: 'Create template' },
  { id: 'list-templates', group: 'Templates', method: 'GET', path: '/templates', summary: 'List templates' },
  { id: 'get-template', group: 'Templates', method: 'GET', path: '/templates/tpl_01jmockwelcome00001', summary: 'Retrieve template' },
  { id: 'update-template', group: 'Templates', method: 'PATCH', path: '/templates/tpl_01jmockwelcome00001', summary: 'Update template' },
  { id: 'publish-template', group: 'Templates', method: 'POST', path: '/templates/tpl_01jmockwelcome00001/publish', summary: 'Publish template' },
  { id: 'duplicate-template', group: 'Templates', method: 'POST', path: '/templates/tpl_01jmockwelcome00001/duplicate', summary: 'Duplicate template' },
  { id: 'delete-template', group: 'Templates', method: 'DELETE', path: '/templates/tpl_01jmockwelcome00001', summary: 'Delete template' },
  { id: 'create-broadcast', group: 'Broadcasts', method: 'POST', path: '/broadcasts', summary: 'Create broadcast' },
  { id: 'list-broadcasts', group: 'Broadcasts', method: 'GET', path: '/broadcasts', summary: 'List broadcasts' },
  { id: 'get-broadcast', group: 'Broadcasts', method: 'GET', path: '/broadcasts/brd_01jmockrelease00001', summary: 'Retrieve broadcast' },
  { id: 'update-broadcast', group: 'Broadcasts', method: 'PATCH', path: '/broadcasts/brd_01jmockrelease00001', summary: 'Update broadcast' },
  { id: 'send-broadcast', group: 'Broadcasts', method: 'POST', path: '/broadcasts/brd_01jmockrelease00001/send', summary: 'Send broadcast' },
  { id: 'duplicate-broadcast', group: 'Broadcasts', method: 'POST', path: '/broadcasts/brd_01jmockrelease00001/duplicate', summary: 'Duplicate broadcast' },
  { id: 'list-broadcast-recipients', group: 'Broadcasts', method: 'GET', path: '/broadcasts/brd_01jmockrelease00001/recipients', summary: 'List broadcast recipients' },
  { id: 'list-broadcast-clicks', group: 'Broadcasts', method: 'GET', path: '/broadcasts/brd_01jmockrelease00001/clicks', summary: 'List broadcast clicks' },
  { id: 'delete-broadcast', group: 'Broadcasts', method: 'DELETE', path: '/broadcasts/brd_01jmockrelease00001', summary: 'Delete broadcast' },
  { id: 'create-webhook', group: 'Webhooks', method: 'POST', path: '/webhooks', summary: 'Create webhook' },
  { id: 'list-webhooks', group: 'Webhooks', method: 'GET', path: '/webhooks', summary: 'List webhooks' },
  { id: 'get-webhook', group: 'Webhooks', method: 'GET', path: '/webhooks/wh_01jmockdefault00001', summary: 'Retrieve webhook' },
  { id: 'update-webhook', group: 'Webhooks', method: 'PATCH', path: '/webhooks/wh_01jmockdefault00001', summary: 'Update webhook' },
  { id: 'rotate-webhook-secret', group: 'Webhooks', method: 'POST', path: '/webhooks/wh_01jmockdefault00001/rotate-secret', summary: 'Rotate webhook secret' },
  { id: 'list-webhook-events', group: 'Webhooks', method: 'GET', path: '/webhooks/events', summary: 'List webhook events' },
  { id: 'get-webhook-event', group: 'Webhooks', method: 'GET', path: '/webhooks/events/evt_01jmockevent0000001', summary: 'Retrieve webhook event' },
  { id: 'replay-webhook-event', group: 'Webhooks', method: 'POST', path: '/webhooks/events/evt_01jmockevent0000001/replay', summary: 'Replay webhook event' },
  { id: 'list-webhook-attempts', group: 'Webhooks', method: 'GET', path: '/webhooks/events/evt_01jmockevent0000001/attempts', summary: 'List webhook delivery attempts' },
  { id: 'delete-webhook', group: 'Webhooks', method: 'DELETE', path: '/webhooks/wh_01jmockdefault00001', summary: 'Delete webhook' },
  { id: 'list-logs', group: 'Logs', method: 'GET', path: '/logs', summary: 'List API request logs' },
  { id: 'get-log', group: 'Logs', method: 'GET', path: '/logs/log_id', summary: 'Retrieve API log entry' },
];
