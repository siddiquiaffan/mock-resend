import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import { randomUUID } from 'node:crypto';
import { RESEND_API_ENDPOINTS } from './openapi.ts';
import { computeAnalytics } from './analytics.ts';
import {
  buildDomainDnsRecords,
  hashPayload,
  MockResendStore,
  normalizeArray,
  paginate,
} from './store.ts';
import type {
  ApiKeyRecord,
  AudienceRecord,
  BroadcastRecord,
  ContactPropertyRecord,
  ContactRecord,
  DomainRecord,
  MockResendOptions,
  SegmentRecord,
  TemplateRecord,
  TopicRecord,
  WebhookEventType,
  WebhookRecord,
} from './types.ts';

function sendResendError(res: Response, statusCode: number, name: string, message: string) {
  return res.status(statusCode).json({ statusCode, name, message });
}

function newId(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 20)}`;
}

export function createResendApiRouter(store: MockResendStore, options: MockResendOptions = {}): Router {
  const router = express.Router();
  const requireAuth = options.requireAuth ?? true;
  const strictHeaders = options.strictHeaders ?? false;

  const RESEND_RESOURCE_PREFIXES = [
    '/emails',
    '/domains',
    '/api-keys',
    '/audiences',
    '/contacts',
    '/segments',
    '/contact-properties',
    '/topics',
    '/templates',
    '/broadcasts',
    '/webhooks',
    '/logs',
  ];

  const isResendApiPath = (reqPath: string) =>
    RESEND_RESOURCE_PREFIXES.some((prefix) => reqPath === prefix || reqPath.startsWith(`${prefix}/`));

  // Request Logger & Response Capture Middleware for Resend API routes
  router.use((req: Request, res: Response, next: NextFunction) => {
    if (!isResendApiPath(req.path)) return next();

    const start = Date.now();
    const origJson = res.json.bind(res);
    let capturedResponse: unknown;

    res.json = ((body: unknown) => {
      capturedResponse = body;
      return origJson(body);
    }) as typeof res.json;

    res.on('finish', () => {
      // Avoid infinite self-recording when querying GET /logs
      if (req.method === 'GET' && (req.path === '/logs' || req.path.startsWith('/logs/'))) return;

      const safeHeaders: Record<string, string> = {};
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === 'string') {
          safeHeaders[k] = k.toLowerCase() === 'authorization' ? 'Bearer re_***' : v;
        }
      }

      store.recordLog({
        endpoint: req.originalUrl || req.path,
        method: req.method,
        status_code: res.statusCode,
        user_agent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
        created_at: new Date().toISOString(),
        duration_ms: Math.max(1, Date.now() - start),
        request_headers: safeHeaders,
        request_body: req.body ?? null,
        response_body: capturedResponse ?? null,
      });
    });

    next();
  });

  // Auth & Header Validation Middleware
  router.use((req: Request, res: Response, next: NextFunction) => {
    if (!isResendApiPath(req.path)) {
      return next();
    }

    if (strictHeaders && !req.headers['user-agent']) {
      return sendResendError(res, 400, 'validation_error', 'Missing User-Agent header.');
    }

    if (!requireAuth) {
      return next();
    }

    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return sendResendError(
        res,
        401,
        'missing_api_key',
        'Missing API key in the authorization header. Expected: Authorization: Bearer re_xxxxxxxxx',
      );
    }

    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!match || !match[1].trim()) {
      return sendResendError(res, 401, 'invalid_api_key', 'Invalid authorization header format.');
    }

    const token = match[1].trim();
    if (!token.startsWith('re_')) {
      return sendResendError(res, 403, 'invalid_api_key', 'API key is invalid. Resend API keys start with "re_".');
    }

    // Update last_used_at if matching a stored API key
    const matchedKey = store.apiKeys.find((k) => k.token === token || token.startsWith(k.token_prefix));
    if (matchedKey) {
      matchedKey.last_used_at = new Date().toISOString();
    }

    return next();
  });

  // =========================================================================
  // 1. EMAILS & RECEIVING
  // =========================================================================

  // Receiving (must come before /emails/:email_id)
  router.get('/emails/receiving', (req, res) => {
    let items = [...store.receivingEmails];
    if (typeof req.query.to === 'string' && req.query.to.trim()) {
      const target = req.query.to.trim().toLowerCase();
      items = items.filter((e) => e.to.some((addr) => addr.toLowerCase().includes(target)));
    }
    if (typeof req.query.from === 'string' && req.query.from.trim()) {
      const target = req.query.from.trim().toLowerCase();
      items = items.filter((e) => e.from.toLowerCase().includes(target));
    }
    res.json(paginate(items, req.query));
  });

  router.get('/emails/receiving/:email_id', (req, res) => {
    const email = store.receivingEmails.find((e) => e.id === req.params.email_id);
    if (!email) {
      return sendResendError(res, 404, 'not_found', `Inbound email "${req.params.email_id}" not found.`);
    }
    res.json(email);
  });

  router.get('/emails/receiving/:email_id/attachments', (req, res) => {
    const email = store.receivingEmails.find((e) => e.id === req.params.email_id);
    if (!email) {
      return sendResendError(res, 404, 'not_found', `Inbound email "${req.params.email_id}" not found.`);
    }
    res.json(paginate(email.attachments, req.query));
  });

  router.get('/emails/receiving/:email_id/attachments/:attachment_id', (req, res) => {
    const email = store.receivingEmails.find((e) => e.id === req.params.email_id);
    if (!email) {
      return sendResendError(res, 404, 'not_found', `Inbound email "${req.params.email_id}" not found.`);
    }
    const att = email.attachments.find((a) => a.id === req.params.attachment_id);
    if (!att) {
      return sendResendError(res, 404, 'not_found', `Attachment "${req.params.attachment_id}" not found.`);
    }
    res.json({ object: 'attachment', ...att });
  });

  // Batch Emails (must come before /emails/:email_id)
  router.post('/emails/batch', (req, res) => {
    const idemKey = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'] : undefined;
    const reqHash = hashPayload(req.body);
    const idem = store.checkIdempotency(idemKey, reqHash);
    if ('conflict' in idem) {
      return sendResendError(res, 409, 'idempotency_conflict', 'Idempotency-Key reused with a different request payload.');
    }
    if (idem.hit) {
      return res.status(idem.statusCode).json(idem.body);
    }

    if (!Array.isArray(req.body)) {
      return sendResendError(res, 422, 'validation_error', 'Request body for /emails/batch must be an array of email objects.');
    }
    if (req.body.length === 0 || req.body.length > 100) {
      return sendResendError(res, 422, 'validation_error', 'Batch size must be between 1 and 100 emails.');
    }

    const permissive = req.headers['x-batch-validation'] === 'permissive';
    const data: Array<{ id: string }> = [];
    const errors: Array<{ index: number; message: string }> = [];

    for (let i = 0; i < req.body.length; i++) {
      const result = store.createEmail((req.body[i] ?? {}) as Record<string, unknown>);
      if (result.error) {
        if (!permissive) {
          return sendResendError(res, result.error.statusCode, result.error.name, `Item ${i}: ${result.error.message}`);
        }
        errors.push({ index: i, message: result.error.message });
      } else if (result.email) {
        data.push({ id: result.email.id });
      }
    }

    const responseBody = permissive && errors.length > 0 ? { data, errors } : { data };
    store.storeIdempotency(idemKey, reqHash, 200, responseBody);
    res.status(200).json(responseBody);
  });

  // Send single email
  router.post('/emails', (req, res) => {
    const idemKey = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'] : undefined;
    const reqHash = hashPayload(req.body);
    const idem = store.checkIdempotency(idemKey, reqHash);
    if ('conflict' in idem) {
      return sendResendError(res, 409, 'idempotency_conflict', 'Idempotency-Key reused with a different request payload.');
    }
    if (idem.hit) {
      return res.status(idem.statusCode).json(idem.body);
    }

    const result = store.createEmail((req.body ?? {}) as Record<string, unknown>);
    if (result.error) {
      return sendResendError(res, result.error.statusCode, result.error.name, result.error.message);
    }

    const responseBody = { id: result.email!.id };
    store.storeIdempotency(idemKey, reqHash, 200, responseBody);
    res.status(200).json(responseBody);
  });

  router.get('/emails', (req, res) => {
    res.json(paginate(store.emails, req.query));
  });

  router.get('/emails/:email_id', (req, res) => {
    const email = store.emails.find((e) => e.id === req.params.email_id);
    if (!email) {
      return sendResendError(res, 404, 'not_found', `Email "${req.params.email_id}" not found.`);
    }
    res.json(email);
  });

  router.patch('/emails/:email_id', (req, res) => {
    const email = store.emails.find((e) => e.id === req.params.email_id);
    if (!email) {
      return sendResendError(res, 404, 'not_found', `Email "${req.params.email_id}" not found.`);
    }
    if (req.body?.scheduled_at || req.body?.scheduledAt) {
      email.scheduled_at = String(req.body.scheduled_at ?? req.body.scheduledAt);
      email.last_event = 'scheduled';
    }
    res.json({ object: 'email', id: email.id });
  });

  router.post('/emails/:email_id/cancel', (req, res) => {
    const email = store.emails.find((e) => e.id === req.params.email_id);
    if (!email) {
      return sendResendError(res, 404, 'not_found', `Email "${req.params.email_id}" not found.`);
    }
    email.last_event = 'canceled';
    email.scheduled_at = null;
    void store.emitEvent('email.canceled', {
      email_id: email.id,
      from: email.from,
      to: email.to,
      subject: email.subject,
      created_at: new Date().toISOString(),
    });
    res.json({ object: 'email', id: email.id });
  });

  router.post('/emails/:email_id/share', (req, res) => {
    const email = store.emails.find((e) => e.id === req.params.email_id);
    if (!email) {
      return sendResendError(res, 404, 'not_found', `Email "${req.params.email_id}" not found.`);
    }
    const shareUrl = `http://localhost:3000/#inbox?email=${email.id}`;
    email.share_url = shareUrl;
    res.json({ object: 'email', id: email.id, url: shareUrl });
  });

  router.get('/emails/:email_id/attachments', (req, res) => {
    const email = store.emails.find((e) => e.id === req.params.email_id);
    if (!email) {
      return sendResendError(res, 404, 'not_found', `Email "${req.params.email_id}" not found.`);
    }
    res.json(paginate(email.attachments, req.query));
  });

  router.get('/emails/:email_id/attachments/:attachment_id', (req, res) => {
    const email = store.emails.find((e) => e.id === req.params.email_id);
    if (!email) {
      return sendResendError(res, 404, 'not_found', `Email "${req.params.email_id}" not found.`);
    }
    const att = email.attachments.find((a) => a.id === req.params.attachment_id);
    if (!att) {
      return sendResendError(res, 404, 'not_found', `Attachment "${req.params.attachment_id}" not found.`);
    }
    res.json({ object: 'attachment', ...att });
  });

  router.get('/emails/:email_id/metrics', (req, res) => {
    const email = store.emails.find((e) => e.id === req.params.email_id);
    if (!email) {
      return sendResendError(res, 404, 'not_found', `Email "${req.params.email_id}" not found.`);
    }
    res.json({
      object: 'email_metrics',
      email_id: email.id,
      last_event: email.last_event,
      ...email.metrics,
    });
  });

  // =========================================================================
  // 2. DOMAINS
  // =========================================================================

  router.post('/domains/claim', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return sendResendError(res, 422, 'validation_error', 'Missing `name` field.');
    }
    let existing = store.domains.find((d) => d.name.toLowerCase() === name.toLowerCase());
    if (!existing) {
      existing = {
        object: 'domain',
        id: newId('dom'),
        name,
        status: 'pending',
        created_at: new Date().toISOString(),
        region: 'us-east-1',
        open_tracking: false,
        click_tracking: false,
        tls: 'opportunistic',
        capabilities: { sending: 'enabled', receiving: 'disabled' },
        records: buildDomainDnsRecords(name, false),
      };
      store.domains.unshift(existing);
    }
    res.status(201).json(existing);
  });

  router.post('/domains', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return sendResendError(res, 422, 'validation_error', 'Missing `name` field.');
    }
    if (store.domains.some((d) => d.name.toLowerCase() === name.toLowerCase())) {
      return sendResendError(res, 409, 'validation_error', `Domain "${name}" already exists.`);
    }
    const domain: DomainRecord = {
      object: 'domain',
      id: newId('dom'),
      name,
      status: 'not_started',
      created_at: new Date().toISOString(),
      region: req.body?.region ?? 'us-east-1',
      open_tracking: Boolean(req.body?.open_tracking ?? false),
      click_tracking: Boolean(req.body?.click_tracking ?? false),
      tls: req.body?.tls ?? 'opportunistic',
      custom_return_path: req.body?.custom_return_path ?? 'send',
      capabilities: {
        sending: req.body?.capabilities?.sending ?? 'enabled',
        receiving: req.body?.capabilities?.receiving ?? 'disabled',
      },
      forge_enabled: false,
      records: buildDomainDnsRecords(name, false),
    };
    store.domains.unshift(domain);
    void store.emitEvent('domain.created', { ...domain });
    res.status(201).json(domain);
  });

  router.get('/domains', (req, res) => {
    res.json(paginate(store.domains, req.query));
  });

  router.get('/domains/:domain_id', (req, res) => {
    const domain = store.domains.find((d) => d.id === req.params.domain_id);
    if (!domain) {
      return sendResendError(res, 404, 'not_found', `Domain "${req.params.domain_id}" not found.`);
    }
    res.json(domain);
  });

  router.patch('/domains/:domain_id', (req, res) => {
    const domain = store.domains.find((d) => d.id === req.params.domain_id);
    if (!domain) {
      return sendResendError(res, 404, 'not_found', `Domain "${req.params.domain_id}" not found.`);
    }
    if (typeof req.body?.open_tracking === 'boolean') domain.open_tracking = req.body.open_tracking;
    if (typeof req.body?.click_tracking === 'boolean') domain.click_tracking = req.body.click_tracking;
    if (req.body?.tls === 'enforced' || req.body?.tls === 'opportunistic') domain.tls = req.body.tls;
    if (req.body?.capabilities && typeof req.body.capabilities === 'object') {
      domain.capabilities = {
        sending: req.body.capabilities.sending ?? domain.capabilities.sending,
        receiving: req.body.capabilities.receiving ?? domain.capabilities.receiving,
      };
    }
    void store.emitEvent('domain.updated', { ...domain });
    res.json({ object: 'domain', id: domain.id });
  });

  router.post('/domains/:domain_id/verify', (req, res) => {
    const domain = store.domains.find((d) => d.id === req.params.domain_id);
    if (!domain) {
      return sendResendError(res, 404, 'not_found', `Domain "${req.params.domain_id}" not found.`);
    }
    domain.status = 'verified';
    domain.records = domain.records.map((r) => ({ ...r, status: 'verified' }));
    void store.emitEvent('domain.updated', { ...domain });
    res.json({ object: 'domain', id: domain.id });
  });

  router.post('/domains/:domain_id/forge', (req, res) => {
    const domain = store.domains.find((d) => d.id === req.params.domain_id);
    if (!domain) {
      return sendResendError(res, 404, 'not_found', `Domain "${req.params.domain_id}" not found.`);
    }
    domain.forge_enabled = true;
    res.json({ object: 'domain', id: domain.id, forge_enabled: true });
  });

  router.delete('/domains/:domain_id', (req, res) => {
    const idx = store.domains.findIndex((d) => d.id === req.params.domain_id);
    if (idx === -1) {
      return sendResendError(res, 404, 'not_found', `Domain "${req.params.domain_id}" not found.`);
    }
    const [removed] = store.domains.splice(idx, 1);
    void store.emitEvent('domain.deleted', { ...removed });
    res.json({ object: 'domain', id: removed.id, deleted: true });
  });

  // =========================================================================
  // 3. API KEYS
  // =========================================================================

  router.post('/api-keys', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return sendResendError(res, 422, 'validation_error', 'Missing `name` field.');
    }
    const token = MockResendStore.generateToken();
    const record: ApiKeyRecord = {
      id: newId('key'),
      name,
      token_prefix: token.slice(0, 12),
      token,
      permission: req.body?.permission === 'sending_access' ? 'sending_access' : 'full_access',
      domain_id: req.body?.domain_id ?? null,
      created_at: new Date().toISOString(),
      last_used_at: null,
    };
    store.apiKeys.unshift(record);
    res.status(201).json({ id: record.id, token: record.token });
  });

  router.get('/api-keys', (req, res) => {
    const sanitized = store.apiKeys.map(({ token: _omit, ...rest }) => rest);
    res.json(paginate(sanitized, req.query));
  });

  router.patch('/api-keys/:api_key_id', (req, res) => {
    const key = store.apiKeys.find((k) => k.id === req.params.api_key_id);
    if (!key) {
      return sendResendError(res, 404, 'not_found', `API key "${req.params.api_key_id}" not found.`);
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      key.name = req.body.name.trim();
    }
    res.json({ object: 'api_key', id: key.id, name: key.name });
  });

  router.delete('/api-keys/:api_key_id', (req, res) => {
    const idx = store.apiKeys.findIndex((k) => k.id === req.params.api_key_id);
    if (idx === -1) {
      return sendResendError(res, 404, 'not_found', `API key "${req.params.api_key_id}" not found.`);
    }
    store.apiKeys.splice(idx, 1);
    res.status(200).json({ object: 'api_key', id: req.params.api_key_id, deleted: true });
  });

  // =========================================================================
  // 4. AUDIENCES & AUDIENCE CONTACTS
  // =========================================================================

  router.post('/audiences', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return sendResendError(res, 422, 'validation_error', 'Missing `name` field.');
    }
    const audience: AudienceRecord = {
      object: 'audience',
      id: newId('aud'),
      name,
      created_at: new Date().toISOString(),
    };
    store.audiences.unshift(audience);
    res.status(201).json(audience);
  });

  router.get('/audiences', (req, res) => {
    res.json(paginate(store.audiences, req.query));
  });

  router.get('/audiences/:audience_id', (req, res) => {
    const audience = store.audiences.find((a) => a.id === req.params.audience_id);
    if (!audience) {
      return sendResendError(res, 404, 'not_found', `Audience "${req.params.audience_id}" not found.`);
    }
    res.json(audience);
  });

  router.delete('/audiences/:audience_id', (req, res) => {
    const idx = store.audiences.findIndex((a) => a.id === req.params.audience_id);
    if (idx === -1) {
      return sendResendError(res, 404, 'not_found', `Audience "${req.params.audience_id}" not found.`);
    }
    const [removed] = store.audiences.splice(idx, 1);
    res.json({ object: 'audience', id: removed.id, deleted: true });
  });

  router.post('/audiences/:audience_id/contacts', (req, res) => {
    const audience = store.audiences.find((a) => a.id === req.params.audience_id);
    if (!audience) {
      return sendResendError(res, 404, 'not_found', `Audience "${req.params.audience_id}" not found.`);
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (!email) {
      return sendResendError(res, 422, 'validation_error', 'Missing `email` field.');
    }
    const contact: ContactRecord = {
      object: 'contact',
      id: newId('con'),
      email,
      first_name: req.body?.first_name ?? req.body?.firstName ?? null,
      last_name: req.body?.last_name ?? req.body?.lastName ?? null,
      created_at: new Date().toISOString(),
      unsubscribed: Boolean(req.body?.unsubscribed ?? false),
      audience_id: audience.id,
      segment_ids: [],
      topic_subscriptions: {},
      properties: req.body?.properties ?? {},
    };
    store.contacts.unshift(contact);
    void store.emitEvent('contact.created', { ...contact });
    res.status(201).json({ object: 'contact', id: contact.id });
  });

  router.get('/audiences/:audience_id/contacts', (req, res) => {
    const audience = store.audiences.find((a) => a.id === req.params.audience_id);
    if (!audience) {
      return sendResendError(res, 404, 'not_found', `Audience "${req.params.audience_id}" not found.`);
    }
    const items = store.contacts.filter((c) => c.audience_id === audience.id);
    res.json(paginate(items, req.query));
  });

  router.get('/audiences/:audience_id/contacts/:contact_id', (req, res) => {
    const contact = store.contacts.find(
      (c) =>
        c.audience_id === req.params.audience_id &&
        (c.id === req.params.contact_id || c.email.toLowerCase() === req.params.contact_id.toLowerCase()),
    );
    if (!contact) {
      return sendResendError(res, 404, 'not_found', `Contact "${req.params.contact_id}" not found in audience.`);
    }
    res.json(contact);
  });

  router.patch('/audiences/:audience_id/contacts/:contact_id', (req, res) => {
    const contact = store.contacts.find(
      (c) =>
        c.audience_id === req.params.audience_id &&
        (c.id === req.params.contact_id || c.email.toLowerCase() === req.params.contact_id.toLowerCase()),
    );
    if (!contact) {
      return sendResendError(res, 404, 'not_found', `Contact "${req.params.contact_id}" not found in audience.`);
    }
    if (req.body?.first_name !== undefined || req.body?.firstName !== undefined) {
      contact.first_name = req.body.first_name ?? req.body.firstName;
    }
    if (req.body?.last_name !== undefined || req.body?.lastName !== undefined) {
      contact.last_name = req.body.last_name ?? req.body.lastName;
    }
    if (typeof req.body?.unsubscribed === 'boolean') contact.unsubscribed = req.body.unsubscribed;
    if (req.body?.properties && typeof req.body.properties === 'object') {
      contact.properties = { ...contact.properties, ...req.body.properties };
    }
    void store.emitEvent('contact.updated', { ...contact });
    res.json({ object: 'contact', id: contact.id });
  });

  router.delete('/audiences/:audience_id/contacts/:contact_id', (req, res) => {
    const idx = store.contacts.findIndex(
      (c) =>
        c.audience_id === req.params.audience_id &&
        (c.id === req.params.contact_id || c.email.toLowerCase() === req.params.contact_id.toLowerCase()),
    );
    if (idx === -1) {
      return sendResendError(res, 404, 'not_found', `Contact "${req.params.contact_id}" not found in audience.`);
    }
    const [removed] = store.contacts.splice(idx, 1);
    void store.emitEvent('contact.deleted', { ...removed });
    res.json({ object: 'contact', contact: removed.id, deleted: true });
  });

  // =========================================================================
  // 5. CONTACTS, SEGMENTS, CONTACT PROPERTIES, TOPICS
  // =========================================================================

  router.post('/contacts', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (!email) {
      return sendResendError(res, 422, 'validation_error', 'Missing `email` field.');
    }
    const contact: ContactRecord = {
      object: 'contact',
      id: newId('con'),
      email,
      first_name: req.body?.first_name ?? req.body?.firstName ?? null,
      last_name: req.body?.last_name ?? req.body?.lastName ?? null,
      created_at: new Date().toISOString(),
      unsubscribed: Boolean(req.body?.unsubscribed ?? false),
      audience_id: req.body?.audience_id ?? null,
      segment_ids: Array.isArray(req.body?.segments) ? req.body.segments : [],
      topic_subscriptions: {},
      properties: req.body?.properties ?? {},
    };
    store.contacts.unshift(contact);
    void store.emitEvent('contact.created', { ...contact });
    res.status(201).json({ object: 'contact', id: contact.id });
  });

  router.get('/contacts', (req, res) => {
    let items = [...store.contacts];
    if (typeof req.query.audience_id === 'string') {
      items = items.filter((c) => c.audience_id === req.query.audience_id);
    }
    if (typeof req.query.segment_id === 'string') {
      items = items.filter((c) => c.segment_ids.includes(String(req.query.segment_id)));
    }
    res.json(paginate(items, req.query));
  });

  router.get('/contacts/:contact_id', (req, res) => {
    const contact = store.contacts.find(
      (c) => c.id === req.params.contact_id || c.email.toLowerCase() === req.params.contact_id.toLowerCase(),
    );
    if (!contact) {
      return sendResendError(res, 404, 'not_found', `Contact "${req.params.contact_id}" not found.`);
    }
    res.json(contact);
  });

  router.patch('/contacts/:contact_id', (req, res) => {
    const contact = store.contacts.find(
      (c) => c.id === req.params.contact_id || c.email.toLowerCase() === req.params.contact_id.toLowerCase(),
    );
    if (!contact) {
      return sendResendError(res, 404, 'not_found', `Contact "${req.params.contact_id}" not found.`);
    }
    if (req.body?.first_name !== undefined || req.body?.firstName !== undefined) {
      contact.first_name = req.body.first_name ?? req.body.firstName;
    }
    if (req.body?.last_name !== undefined || req.body?.lastName !== undefined) {
      contact.last_name = req.body.last_name ?? req.body.lastName;
    }
    if (typeof req.body?.unsubscribed === 'boolean') contact.unsubscribed = req.body.unsubscribed;
    if (req.body?.properties && typeof req.body.properties === 'object') {
      contact.properties = { ...contact.properties, ...req.body.properties };
    }
    void store.emitEvent('contact.updated', { ...contact });
    res.json({ object: 'contact', id: contact.id });
  });

  router.delete('/contacts/:contact_id', (req, res) => {
    const idx = store.contacts.findIndex(
      (c) => c.id === req.params.contact_id || c.email.toLowerCase() === req.params.contact_id.toLowerCase(),
    );
    if (idx === -1) {
      return sendResendError(res, 404, 'not_found', `Contact "${req.params.contact_id}" not found.`);
    }
    const [removed] = store.contacts.splice(idx, 1);
    void store.emitEvent('contact.deleted', { ...removed });
    res.json({ object: 'contact', contact: removed.id, deleted: true });
  });

  // Contact-Segment links
  router.post('/contacts/:contact_id/segments/:segment_id', (req, res) => {
    const contact = store.contacts.find((c) => c.id === req.params.contact_id);
    const segment = store.segments.find((s) => s.id === req.params.segment_id);
    if (!contact || !segment) {
      return sendResendError(res, 404, 'not_found', 'Contact or segment not found.');
    }
    if (!contact.segment_ids.includes(segment.id)) {
      contact.segment_ids.push(segment.id);
    }
    res.json({ id: segment.id });
  });

  router.get('/contacts/:contact_id/segments', (req, res) => {
    const contact = store.contacts.find((c) => c.id === req.params.contact_id);
    if (!contact) {
      return sendResendError(res, 404, 'not_found', `Contact "${req.params.contact_id}" not found.`);
    }
    const segs = store.segments.filter((s) => contact.segment_ids.includes(s.id));
    res.json(paginate(segs, req.query));
  });

  router.delete('/contacts/:contact_id/segments/:segment_id', (req, res) => {
    const contact = store.contacts.find((c) => c.id === req.params.contact_id);
    if (!contact) {
      return sendResendError(res, 404, 'not_found', `Contact "${req.params.contact_id}" not found.`);
    }
    contact.segment_ids = contact.segment_ids.filter((id) => id !== req.params.segment_id);
    res.json({ id: req.params.segment_id, deleted: true });
  });

  // Contact Topics
  router.get('/contacts/:contact_id/topics', (req, res) => {
    const contact = store.contacts.find((c) => c.id === req.params.contact_id);
    if (!contact) {
      return sendResendError(res, 404, 'not_found', `Contact "${req.params.contact_id}" not found.`);
    }
    const data = store.topics.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      subscription: contact.topic_subscriptions[t.id] ?? t.default_subscription,
    }));
    res.json({ object: 'list', has_more: false, data });
  });

  router.patch('/contacts/:contact_id/topics', (req, res) => {
    const contact = store.contacts.find((c) => c.id === req.params.contact_id);
    if (!contact) {
      return sendResendError(res, 404, 'not_found', `Contact "${req.params.contact_id}" not found.`);
    }
    const updates = Array.isArray(req.body?.topics) ? req.body.topics : Array.isArray(req.body) ? req.body : [];
    for (const item of updates) {
      if (item?.id && (item.subscription === 'opt_in' || item.subscription === 'opt_out')) {
        contact.topic_subscriptions[item.id] = item.subscription;
      }
    }
    res.json({ id: contact.id });
  });

  // Segments
  router.post('/segments', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return sendResendError(res, 422, 'validation_error', 'Missing `name` field.');
    }
    const segment: SegmentRecord = {
      object: 'segment',
      id: newId('seg'),
      name,
      created_at: new Date().toISOString(),
    };
    store.segments.unshift(segment);
    res.status(201).json(segment);
  });

  router.get('/segments', (req, res) => {
    res.json(paginate(store.segments, req.query));
  });

  router.get('/segments/:segment_id', (req, res) => {
    const seg = store.segments.find((s) => s.id === req.params.segment_id);
    if (!seg) {
      return sendResendError(res, 404, 'not_found', `Segment "${req.params.segment_id}" not found.`);
    }
    res.json(seg);
  });

  router.patch('/segments/:segment_id', (req, res) => {
    const seg = store.segments.find((s) => s.id === req.params.segment_id);
    if (!seg) {
      return sendResendError(res, 404, 'not_found', `Segment "${req.params.segment_id}" not found.`);
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      seg.name = req.body.name.trim();
    }
    res.json(seg);
  });

  router.delete('/segments/:segment_id', (req, res) => {
    const idx = store.segments.findIndex((s) => s.id === req.params.segment_id);
    if (idx === -1) {
      return sendResendError(res, 404, 'not_found', `Segment "${req.params.segment_id}" not found.`);
    }
    const [removed] = store.segments.splice(idx, 1);
    res.json({ object: 'segment', id: removed.id, deleted: true });
  });

  router.get('/segments/:segment_id/contacts', (req, res) => {
    const seg = store.segments.find((s) => s.id === req.params.segment_id);
    if (!seg) {
      return sendResendError(res, 404, 'not_found', `Segment "${req.params.segment_id}" not found.`);
    }
    const contacts = store.contacts.filter((c) => c.segment_ids.includes(seg.id));
    res.json(paginate(contacts, req.query));
  });

  // Contact Properties
  router.post('/contact-properties', (req, res) => {
    const key = typeof req.body?.key === 'string' ? req.body.key.trim() : '';
    if (!key) {
      return sendResendError(res, 422, 'validation_error', 'Missing `key` field.');
    }
    const prop: ContactPropertyRecord = {
      object: 'contact_property',
      id: newId('prop'),
      key,
      type: req.body?.type === 'number' ? 'number' : 'string',
      fallback_value: req.body?.fallback_value ?? req.body?.fallbackValue ?? null,
      created_at: new Date().toISOString(),
    };
    store.contactProperties.unshift(prop);
    res.status(201).json({ object: 'contact_property', id: prop.id });
  });

  router.get('/contact-properties', (req, res) => {
    res.json(paginate(store.contactProperties, req.query));
  });

  router.get('/contact-properties/:id', (req, res) => {
    const prop = store.contactProperties.find((p) => p.id === req.params.id);
    if (!prop) {
      return sendResendError(res, 404, 'not_found', `Contact property "${req.params.id}" not found.`);
    }
    res.json(prop);
  });

  router.patch('/contact-properties/:id', (req, res) => {
    const prop = store.contactProperties.find((p) => p.id === req.params.id);
    if (!prop) {
      return sendResendError(res, 404, 'not_found', `Contact property "${req.params.id}" not found.`);
    }
    if (req.body?.fallback_value !== undefined || req.body?.fallbackValue !== undefined) {
      prop.fallback_value = req.body.fallback_value ?? req.body.fallbackValue;
    }
    res.json({ object: 'contact_property', id: prop.id });
  });

  router.delete('/contact-properties/:id', (req, res) => {
    const idx = store.contactProperties.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      return sendResendError(res, 404, 'not_found', `Contact property "${req.params.id}" not found.`);
    }
    const [removed] = store.contactProperties.splice(idx, 1);
    res.json({ object: 'contact_property', id: removed.id, deleted: true });
  });

  // Topics
  router.post('/topics', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return sendResendError(res, 422, 'validation_error', 'Missing `name` field.');
    }
    const topic: TopicRecord = {
      object: 'topic',
      id: newId('top'),
      name,
      description: req.body?.description ?? null,
      default_subscription: req.body?.default_subscription === 'opt_out' ? 'opt_out' : 'opt_in',
      visibility: req.body?.visibility === 'private' ? 'private' : 'public',
      created_at: new Date().toISOString(),
    };
    store.topics.unshift(topic);
    res.status(201).json({ id: topic.id });
  });

  router.get('/topics', (req, res) => {
    res.json(paginate(store.topics, req.query));
  });

  router.get('/topics/:topic_id', (req, res) => {
    const topic = store.topics.find((t) => t.id === req.params.topic_id);
    if (!topic) {
      return sendResendError(res, 404, 'not_found', `Topic "${req.params.topic_id}" not found.`);
    }
    res.json(topic);
  });

  router.patch('/topics/:topic_id', (req, res) => {
    const topic = store.topics.find((t) => t.id === req.params.topic_id);
    if (!topic) {
      return sendResendError(res, 404, 'not_found', `Topic "${req.params.topic_id}" not found.`);
    }
    if (typeof req.body?.name === 'string') topic.name = req.body.name;
    if (req.body?.description !== undefined) topic.description = req.body.description;
    if (req.body?.visibility === 'public' || req.body?.visibility === 'private') topic.visibility = req.body.visibility;
    res.json({ id: topic.id });
  });

  router.delete('/topics/:topic_id', (req, res) => {
    const idx = store.topics.findIndex((t) => t.id === req.params.topic_id);
    if (idx === -1) {
      return sendResendError(res, 404, 'not_found', `Topic "${req.params.topic_id}" not found.`);
    }
    const [removed] = store.topics.splice(idx, 1);
    res.json({ object: 'topic', id: removed.id, deleted: true });
  });

  // =========================================================================
  // 6. TEMPLATES
  // =========================================================================

  router.post('/templates', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return sendResendError(res, 422, 'validation_error', 'Missing `name` field.');
    }
    const nowIso = new Date().toISOString();
    const template: TemplateRecord = {
      object: 'template',
      id: newId('tpl'),
      name,
      alias: req.body?.alias ?? null,
      from: req.body?.from ?? null,
      subject: req.body?.subject ?? null,
      reply_to: req.body?.reply_to ? normalizeArray(req.body.reply_to) : null,
      html: req.body?.html ?? null,
      text: req.body?.text ?? null,
      status: 'draft',
      variables: Array.isArray(req.body?.variables) ? req.body.variables : [],
      created_at: nowIso,
      updated_at: nowIso,
      published_at: null,
    };
    store.templates.unshift(template);
    res.status(201).json({ id: template.id, object: 'template' });
  });

  router.get('/templates', (req, res) => {
    res.json(paginate(store.templates, req.query));
  });

  router.get('/templates/:id', (req, res) => {
    const tpl = store.templates.find((t) => t.id === req.params.id || t.alias === req.params.id);
    if (!tpl) {
      return sendResendError(res, 404, 'not_found', `Template "${req.params.id}" not found.`);
    }
    res.json(tpl);
  });

  router.patch('/templates/:id', (req, res) => {
    const tpl = store.templates.find((t) => t.id === req.params.id || t.alias === req.params.id);
    if (!tpl) {
      return sendResendError(res, 404, 'not_found', `Template "${req.params.id}" not found.`);
    }
    if (typeof req.body?.name === 'string') tpl.name = req.body.name;
    if (req.body?.alias !== undefined) tpl.alias = req.body.alias;
    if (req.body?.from !== undefined) tpl.from = req.body.from;
    if (req.body?.subject !== undefined) tpl.subject = req.body.subject;
    if (req.body?.html !== undefined) tpl.html = req.body.html;
    if (req.body?.text !== undefined) tpl.text = req.body.text;
    if (Array.isArray(req.body?.variables)) tpl.variables = req.body.variables;
    tpl.updated_at = new Date().toISOString();
    res.json({ id: tpl.id, object: 'template' });
  });

  router.post('/templates/:id/publish', (req, res) => {
    const tpl = store.templates.find((t) => t.id === req.params.id || t.alias === req.params.id);
    if (!tpl) {
      return sendResendError(res, 404, 'not_found', `Template "${req.params.id}" not found.`);
    }
    tpl.status = 'published';
    tpl.published_at = new Date().toISOString();
    tpl.updated_at = tpl.published_at;
    res.json({ id: tpl.id, object: 'template' });
  });

  router.post('/templates/:id/duplicate', (req, res) => {
    const tpl = store.templates.find((t) => t.id === req.params.id || t.alias === req.params.id);
    if (!tpl) {
      return sendResendError(res, 404, 'not_found', `Template "${req.params.id}" not found.`);
    }
    const nowIso = new Date().toISOString();
    const copy: TemplateRecord = {
      ...tpl,
      id: newId('tpl'),
      name: `${tpl.name} (Copy)`,
      alias: tpl.alias ? `${tpl.alias}-copy` : null,
      status: 'draft',
      created_at: nowIso,
      updated_at: nowIso,
      published_at: null,
    };
    store.templates.unshift(copy);
    res.status(201).json({ id: copy.id, object: 'template' });
  });

  router.delete('/templates/:id', (req, res) => {
    const idx = store.templates.findIndex((t) => t.id === req.params.id || t.alias === req.params.id);
    if (idx === -1) {
      return sendResendError(res, 404, 'not_found', `Template "${req.params.id}" not found.`);
    }
    const [removed] = store.templates.splice(idx, 1);
    res.json({ object: 'template', id: removed.id, deleted: true });
  });

  // =========================================================================
  // 7. BROADCASTS
  // =========================================================================

  router.post('/broadcasts', (req, res) => {
    const from = typeof req.body?.from === 'string' ? req.body.from : '';
    const subject = typeof req.body?.subject === 'string' ? req.body.subject : '';
    if (!from || !subject) {
      return sendResendError(res, 422, 'validation_error', 'Broadcast requires `from` and `subject`.');
    }
    const shouldSendNow = Boolean(req.body?.send);
    const scheduledAt = req.body?.scheduled_at ?? req.body?.scheduledAt ?? null;
    const nowIso = new Date().toISOString();
    const broadcast: BroadcastRecord = {
      object: 'broadcast',
      id: newId('brd'),
      name: req.body?.name ?? null,
      audience_id: req.body?.audience_id ?? req.body?.audienceId ?? null,
      segment_id: req.body?.segment_id ?? req.body?.segmentId ?? null,
      topic_id: req.body?.topic_id ?? req.body?.topicId ?? null,
      from,
      subject,
      reply_to: req.body?.reply_to ? normalizeArray(req.body.reply_to) : null,
      preview_text: req.body?.preview_text ?? null,
      html: req.body?.html ?? null,
      text: req.body?.text ?? null,
      status: shouldSendNow ? 'sent' : scheduledAt ? 'scheduled' : 'draft',
      created_at: nowIso,
      scheduled_at: scheduledAt,
      sent_at: shouldSendNow ? nowIso : null,
      recipients: [],
      clicks: [],
    };
    store.broadcasts.unshift(broadcast);
    res.status(201).json({ id: broadcast.id });
  });

  router.get('/broadcasts', (req, res) => {
    res.json(paginate(store.broadcasts, req.query));
  });

  router.get('/broadcasts/:broadcast_id', (req, res) => {
    const broadcast = store.broadcasts.find((b) => b.id === req.params.broadcast_id);
    if (!broadcast) {
      return sendResendError(res, 404, 'not_found', `Broadcast "${req.params.broadcast_id}" not found.`);
    }
    res.json(broadcast);
  });

  router.patch('/broadcasts/:broadcast_id', (req, res) => {
    const broadcast = store.broadcasts.find((b) => b.id === req.params.broadcast_id);
    if (!broadcast) {
      return sendResendError(res, 404, 'not_found', `Broadcast "${req.params.broadcast_id}" not found.`);
    }
    if (req.body?.name !== undefined) broadcast.name = req.body.name;
    if (req.body?.from !== undefined) broadcast.from = req.body.from;
    if (req.body?.subject !== undefined) broadcast.subject = req.body.subject;
    if (req.body?.html !== undefined) broadcast.html = req.body.html;
    if (req.body?.text !== undefined) broadcast.text = req.body.text;
    res.json({ id: broadcast.id });
  });

  router.post('/broadcasts/:broadcast_id/send', (req, res) => {
    const broadcast = store.broadcasts.find((b) => b.id === req.params.broadcast_id);
    if (!broadcast) {
      return sendResendError(res, 404, 'not_found', `Broadcast "${req.params.broadcast_id}" not found.`);
    }
    const scheduledAt = req.body?.scheduled_at ?? req.body?.scheduledAt ?? null;
    if (scheduledAt) {
      broadcast.status = 'scheduled';
      broadcast.scheduled_at = String(scheduledAt);
      return res.json({ id: broadcast.id });
    }

    const nowIso = new Date().toISOString();
    broadcast.status = 'sent';
    broadcast.sent_at = nowIso;

    // Fan out to matching subscribed contacts
    const targets = store.contacts.filter((c) => {
      if (c.unsubscribed) return false;
      if (broadcast.segment_id) return c.segment_ids.includes(broadcast.segment_id);
      if (broadcast.audience_id) return c.audience_id === broadcast.audience_id;
      return true;
    });

    broadcast.recipients = targets.map((c) => {
      store.createEmail({
        from: broadcast.from,
        to: [c.email],
        subject: broadcast.subject,
        html: broadcast.html ?? undefined,
        text: broadcast.text ?? undefined,
        tags: [{ name: 'broadcast_id', value: broadcast.id }],
      });
      return {
        email: c.email,
        contact_id: c.id,
        status: 'delivered',
        sent_at: nowIso,
      };
    });

    res.json({ id: broadcast.id });
  });

  router.post('/broadcasts/:broadcast_id/duplicate', (req, res) => {
    const broadcast = store.broadcasts.find((b) => b.id === req.params.broadcast_id);
    if (!broadcast) {
      return sendResendError(res, 404, 'not_found', `Broadcast "${req.params.broadcast_id}" not found.`);
    }
    const copy: BroadcastRecord = {
      ...broadcast,
      id: newId('brd'),
      name: broadcast.name ? `${broadcast.name} (Copy)` : 'Broadcast Copy',
      status: 'draft',
      created_at: new Date().toISOString(),
      scheduled_at: null,
      sent_at: null,
      recipients: [],
      clicks: [],
    };
    store.broadcasts.unshift(copy);
    res.status(201).json({ id: copy.id });
  });

  router.get('/broadcasts/:broadcast_id/recipients', (req, res) => {
    const broadcast = store.broadcasts.find((b) => b.id === req.params.broadcast_id);
    if (!broadcast) {
      return sendResendError(res, 404, 'not_found', `Broadcast "${req.params.broadcast_id}" not found.`);
    }
    res.json({ object: 'list', has_more: false, data: broadcast.recipients });
  });

  router.get('/broadcasts/:broadcast_id/clicks', (req, res) => {
    const broadcast = store.broadcasts.find((b) => b.id === req.params.broadcast_id);
    if (!broadcast) {
      return sendResendError(res, 404, 'not_found', `Broadcast "${req.params.broadcast_id}" not found.`);
    }
    res.json({ object: 'list', has_more: false, data: broadcast.clicks });
  });

  router.delete('/broadcasts/:broadcast_id', (req, res) => {
    const idx = store.broadcasts.findIndex((b) => b.id === req.params.broadcast_id);
    if (idx === -1) {
      return sendResendError(res, 404, 'not_found', `Broadcast "${req.params.broadcast_id}" not found.`);
    }
    const [removed] = store.broadcasts.splice(idx, 1);
    res.json({ object: 'broadcast', id: removed.id, deleted: true });
  });

  // =========================================================================
  // 8. WEBHOOKS & EVENTS
  // =========================================================================

  router.get('/webhooks/events', (req, res) => {
    res.json(paginate(store.webhookEvents, req.query));
  });

  router.get('/webhooks/events/:event_id', (req, res) => {
    const evt = store.webhookEvents.find((e) => e.id === req.params.event_id);
    if (!evt) {
      return sendResendError(res, 404, 'not_found', `Webhook event "${req.params.event_id}" not found.`);
    }
    res.json(evt);
  });

  router.post('/webhooks/events/:event_id/replay', async (req, res) => {
    const evt = store.webhookEvents.find((e) => e.id === req.params.event_id);
    if (!evt) {
      return sendResendError(res, 404, 'not_found', `Webhook event "${req.params.event_id}" not found.`);
    }
    const targets = store.webhooks.filter((w) => w.status === 'enabled' && w.events.includes(evt.type));
    const attempts = [];
    for (const wh of targets) {
      attempts.push(await store.deliverWebhookToTarget(wh, evt));
    }
    res.json({ object: 'event', id: evt.id, replayed: true, attempts_count: attempts.length });
  });

  router.get('/webhooks/events/:event_id/attempts', (req, res) => {
    const evt = store.webhookEvents.find((e) => e.id === req.params.event_id);
    if (!evt) {
      return sendResendError(res, 404, 'not_found', `Webhook event "${req.params.event_id}" not found.`);
    }
    const attempts = store.webhookAttempts.filter((a) => a.event_id === evt.id);
    res.json({ object: 'list', has_more: false, data: attempts });
  });

  router.post('/webhooks', (req, res) => {
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    const events = Array.isArray(req.body?.events) ? (req.body.events as WebhookEventType[]) : [];
    if (!endpoint) {
      return sendResendError(res, 422, 'validation_error', 'Missing `endpoint` URL.');
    }
    const webhook: WebhookRecord = {
      object: 'webhook',
      id: newId('wh'),
      endpoint,
      events: events.length > 0 ? events : ['email.sent', 'email.delivered', 'email.bounced'],
      status: 'enabled',
      signing_secret: MockResendStore.generateSigningSecret(),
      created_at: new Date().toISOString(),
    };
    store.webhooks.unshift(webhook);
    res.status(201).json({ object: 'webhook', id: webhook.id, signing_secret: webhook.signing_secret });
  });

  router.get('/webhooks', (req, res) => {
    res.json(paginate(store.webhooks, req.query));
  });

  router.get('/webhooks/:webhook_id', (req, res) => {
    const wh = store.webhooks.find((w) => w.id === req.params.webhook_id);
    if (!wh) {
      return sendResendError(res, 404, 'not_found', `Webhook "${req.params.webhook_id}" not found.`);
    }
    res.json(wh);
  });

  router.patch('/webhooks/:webhook_id', (req, res) => {
    const wh = store.webhooks.find((w) => w.id === req.params.webhook_id);
    if (!wh) {
      return sendResendError(res, 404, 'not_found', `Webhook "${req.params.webhook_id}" not found.`);
    }
    if (typeof req.body?.endpoint === 'string') wh.endpoint = req.body.endpoint;
    if (Array.isArray(req.body?.events)) wh.events = req.body.events;
    if (req.body?.status === 'enabled' || req.body?.status === 'disabled') wh.status = req.body.status;
    res.json({ object: 'webhook', id: wh.id });
  });

  router.post('/webhooks/:webhook_id/rotate-secret', (req, res) => {
    const wh = store.webhooks.find((w) => w.id === req.params.webhook_id);
    if (!wh) {
      return sendResendError(res, 404, 'not_found', `Webhook "${req.params.webhook_id}" not found.`);
    }
    wh.signing_secret = MockResendStore.generateSigningSecret();
    res.json({ object: 'webhook', id: wh.id, signing_secret: wh.signing_secret });
  });

  router.delete('/webhooks/:webhook_id', (req, res) => {
    const idx = store.webhooks.findIndex((w) => w.id === req.params.webhook_id);
    if (idx === -1) {
      return sendResendError(res, 404, 'not_found', `Webhook "${req.params.webhook_id}" not found.`);
    }
    const [removed] = store.webhooks.splice(idx, 1);
    res.json({ object: 'webhook', id: removed.id, deleted: true });
  });

  // =========================================================================
  // 9. LOGS
  // =========================================================================

  router.get('/logs', (req, res) => {
    res.json(paginate(store.logs, req.query));
  });

  router.get('/logs/:log_id', (req, res) => {
    const log = store.logs.find((l) => l.id === req.params.log_id);
    if (!log) {
      return sendResendError(res, 404, 'not_found', `Log "${req.params.log_id}" not found.`);
    }
    res.json(log);
  });

  // =========================================================================
  // 10. MOCK CONTROL & INSPECTOR ENDPOINTS (/_mock/*)
  // =========================================================================

  router.get('/_mock/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'mock-resend',
      version: '1.0.0',
      endpoints_count: RESEND_API_ENDPOINTS.length,
    });
  });

  router.get('/_mock/openapi', (_req, res) => {
    res.json({
      service: 'mock-resend',
      base_url_env: 'RESEND_BASE_URL',
      endpoints: RESEND_API_ENDPOINTS,
    });
  });

  router.get('/_mock/state', (_req, res) => {
    res.json(store.snapshot());
  });

  router.get('/_mock/analytics', (_req, res) => {
    res.json(computeAnalytics(store));
  });

  router.post('/_mock/reset', (req, res) => {
    const seed = Boolean(req.body?.seed ?? false);
    store.reset({ seed });
    res.json({ ok: true, seeded: seed });
  });

  router.post('/_mock/seed', (_req, res) => {
    store.reset({ seed: true });
    res.json({ ok: true, seeded: true });
  });

  router.post('/_mock/emails/:email_id/simulate-event', async (req, res) => {
    const eventType = req.body?.event as WebhookEventType;
    if (!eventType) {
      return sendResendError(res, 422, 'validation_error', 'Missing `event` field.');
    }
    const updated = await store.simulateEmailEvent(req.params.email_id, eventType);
    if (!updated) {
      return sendResendError(res, 404, 'not_found', `Email "${req.params.email_id}" not found.`);
    }
    res.json({ ok: true, email: updated });
  });

  router.post('/_mock/inbound', async (req, res) => {
    const from = typeof req.body?.from === 'string' ? req.body.from : 'sender@external.org';
    const to = normalizeArray(req.body?.to ?? ['support@acme.dev']);
    const subject = typeof req.body?.subject === 'string' ? req.body.subject : 'Inbound test message';
    const html = typeof req.body?.html === 'string' ? req.body.html : `<p>${req.body?.text ?? 'Hello from inbound simulator'}</p>`;
    const text = typeof req.body?.text === 'string' ? req.body.text : 'Hello from inbound simulator';

    const inbound = {
      object: 'email' as const,
      id: newId('inb'),
      to,
      from,
      created_at: new Date().toISOString(),
      subject,
      html,
      text,
      headers: {
        'message-id': `<${randomUUID()}@mock-resend.local>`,
        'return-path': from,
      },
      message_id: `<${randomUUID()}@mock-resend.local>`,
      cc: [],
      bcc: [],
      reply_to: [from],
      attachments: [],
    };
    store.receivingEmails.unshift(inbound);
    await store.emitEvent('email.received', {
      email_id: inbound.id,
      from: inbound.from,
      to: inbound.to,
      subject: inbound.subject,
      created_at: inbound.created_at,
    });
    res.status(201).json(inbound);
  });

  router.post('/_mock/webhook-sink', (req, res) => {
    res.status(200).json({ received: true, type: req.body?.type ?? 'unknown' });
  });

  return router;
}
