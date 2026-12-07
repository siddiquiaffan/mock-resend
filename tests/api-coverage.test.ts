import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { startMockResendServer, signSvixPayload } from '../src/mock-server/index.ts';

test('CLI --help and --version execute cleanly', () => {
  const version = execFileSync('node', ['./bin/mock-resend.mjs', '--version'], { encoding: 'utf8' }).trim();
  assert.equal(version, '1.0.0');

  const help = execFileSync('node', ['./bin/mock-resend.mjs', '--help'], { encoding: 'utf8' });
  assert.match(help, /mock-resend/);
  assert.match(help, /--port/);
});

test('Full Resend API coverage suite', async () => {
  const srv = await startMockResendServer({ port: 0, seed: false, deliverWebhooks: true });
  const headers = {
    Authorization: 'Bearer re_test_mock_12345',
    'Content-Type': 'application/json',
    'User-Agent': 'mock-resend-test/1.0',
  };

  async function req<T = any>(path: string, method = 'GET', body?: unknown, extraHeaders: Record<string, string> = {}) {
    const res = await fetch(`${srv.url}${path}`, {
      method,
      headers: { ...headers, ...extraHeaders },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json()) as T;
    return { status: res.status, data };
  }

  try {
    // 1. Auth errors
    const noAuth = await fetch(`${srv.url}/emails`);
    assert.equal(noAuth.status, 401);
    const badAuth = await fetch(`${srv.url}/emails`, { headers: { Authorization: 'Bearer sk_invalid' } });
    assert.equal(badAuth.status, 403);

    // 2. Templates + Template sending
    const tplCreate = await req('/templates', 'POST', {
      name: 'Welcome',
      alias: 'welcome-test',
      from: 'Acme <hi@acme.dev>',
      subject: 'Hi {{{USER}}}',
      html: '<p>Welcome {{{USER}}} to {{{PLAN}}}</p>',
      variables: [{ key: 'PLAN', type: 'string', fallbackValue: 'Pro' }],
    });
    assert.equal(tplCreate.status, 201);
    const tplId = tplCreate.data.id;
    await req(`/templates/${tplId}/publish`, 'POST');
    await req(`/templates/${tplId}/duplicate`, 'POST');

    const sendTpl = await req('/emails', 'POST', {
      to: ['delivered@resend.dev'],
      template: { id: 'welcome-test', variables: { USER: 'Ada' } },
    });
    assert.equal(sendTpl.status, 200);
    const emailCheck = await req(`/emails/${sendTpl.data.id}`);
    assert.equal(emailCheck.data.subject, 'Hi Ada');
    assert.match(emailCheck.data.html, /Welcome Ada to Pro/);
    assert.equal(emailCheck.data.last_event, 'delivered');

    // 3. Idempotency-Key & Magic addresses
    const idem1 = await req(
      '/emails',
      'POST',
      { from: 'Acme <hi@acme.dev>', to: ['bounced@resend.dev'], subject: 'Bounce Test', text: 'test' },
      { 'Idempotency-Key': 'idem-key-1' },
    );
    assert.equal(idem1.status, 200);
    const idemReplay = await req(
      '/emails',
      'POST',
      { from: 'Acme <hi@acme.dev>', to: ['bounced@resend.dev'], subject: 'Bounce Test', text: 'test' },
      { 'Idempotency-Key': 'idem-key-1' },
    );
    assert.equal(idemReplay.data.id, idem1.data.id);
    const idemConflict = await req(
      '/emails',
      'POST',
      { from: 'Acme <hi@acme.dev>', to: ['other@resend.dev'], subject: 'Different', text: 'test' },
      { 'Idempotency-Key': 'idem-key-1' },
    );
    assert.equal(idemConflict.status, 409);

    const bouncedGet = await req(`/emails/${idem1.data.id}`);
    assert.equal(bouncedGet.data.last_event, 'bounced');

    // 4. Batch, Schedule, Update, Cancel, Share, Attachments, Metrics
    const batch = await req('/emails/batch', 'POST', [
      {
        from: 'Acme <hi@acme.dev>',
        to: ['one@example.com'],
        subject: 'Scheduled',
        html: '<p>One</p>',
        scheduled_at: '2026-12-30T12:00:00Z',
        attachments: [{ filename: 'note.txt', content: Buffer.from('hello').toString('base64'), content_type: 'text/plain' }],
      },
      { from: 'Acme <hi@acme.dev>', to: ['two@example.com'], subject: 'Two', text: 'Two' },
    ]);
    assert.equal(batch.status, 200);
    assert.equal(batch.data.data.length, 2);
    const firstBatchId = batch.data.data[0].id;
    await req(`/emails/${firstBatchId}`, 'PATCH', { scheduled_at: '2026-12-31T12:00:00Z' });
    await req(`/emails/${firstBatchId}/share`, 'POST');
    const atts = await req(`/emails/${firstBatchId}/attachments`);
    assert.equal(atts.data.data.length, 1);
    const singleAtt = await req(`/emails/${firstBatchId}/attachments/${atts.data.data[0].id}`);
    assert.equal(singleAtt.data.filename, 'note.txt');
    const metrics = await req(`/emails/${firstBatchId}/metrics`);
    assert.equal(metrics.data.sent, 1);
    await req(`/emails/${firstBatchId}/cancel`, 'POST');
    const canceled = await req(`/emails/${firstBatchId}`);
    assert.equal(canceled.data.last_event, 'canceled');

    // 5. Receiving / Inbound
    const inboundCreate = await req('/_mock/inbound', 'POST', {
      from: 'user@external.com',
      to: ['inbox@acme.dev'],
      subject: 'Inbound Question',
      text: 'Hello',
    });
    assert.equal(inboundCreate.status, 201);
    const inboundList = await req('/emails/receiving?to=inbox@acme.dev');
    assert.equal(inboundList.data.data.length, 1);
    const inboundSingle = await req(`/emails/receiving/${inboundCreate.data.id}`);
    assert.equal(inboundSingle.data.subject, 'Inbound Question');

    // 6. Domains
    const dom = await req('/domains', 'POST', { name: 'verify.acme.dev' });
    assert.equal(dom.status, 201);
    await req(`/domains/${dom.data.id}`, 'PATCH', { open_tracking: true });
    await req(`/domains/${dom.data.id}/verify`, 'POST');
    await req(`/domains/${dom.data.id}/forge`, 'POST');
    const domVerified = await req(`/domains/${dom.data.id}`);
    assert.equal(domVerified.data.status, 'verified');
    assert.equal(domVerified.data.forge_enabled, true);
    const domClaim = await req('/domains/claim', 'POST', { name: 'claimed.acme.dev' });
    assert.equal(domClaim.status, 201);

    // 7. API Keys
    const keyRes = await req('/api-keys', 'POST', { name: 'CI', permission: 'sending_access' });
    assert.equal(keyRes.status, 201);
    assert.match(keyRes.data.token, /^re_mock_/);
    await req(`/api-keys/${keyRes.data.id}`, 'PATCH', { name: 'CI Updated' });
    const keysList = await req('/api-keys');
    assert.equal(keysList.data.data[0].name, 'CI Updated');

    // 8. Audiences, Contacts, Segments, Contact Properties, Topics
    const aud = await req('/audiences', 'POST', { name: 'Users' });
    assert.equal(aud.status, 201);
    const audContact = await req(`/audiences/${aud.data.id}/contacts`, 'POST', { email: 'aud@example.com' });
    assert.equal(audContact.status, 201);
    const audContacts = await req(`/audiences/${aud.data.id}/contacts`);
    assert.equal(audContacts.data.data.length, 1);

    const seg = await req('/segments', 'POST', { name: 'Beta' });
    assert.equal(seg.status, 201);
    const contact = await req('/contacts', 'POST', { email: 'c@example.com', first_name: 'C' });
    assert.equal(contact.status, 201);
    await req(`/contacts/${contact.data.id}/segments/${seg.data.id}`, 'POST');
    const segContacts = await req(`/segments/${seg.data.id}/contacts`);
    assert.equal(segContacts.data.data.length, 1);

    const prop = await req('/contact-properties', 'POST', { key: 'role', type: 'string', fallback_value: 'member' });
    assert.equal(prop.status, 201);
    const topic = await req('/topics', 'POST', { name: 'News', default_subscription: 'opt_in' });
    assert.equal(topic.status, 201);
    await req(`/contacts/${contact.data.id}/topics`, 'PATCH', {
      topics: [{ id: topic.data.id, subscription: 'opt_out' }],
    });
    const contactTopics = await req(`/contacts/${contact.data.id}/topics`);
    assert.equal(contactTopics.data.data[0].subscription, 'opt_out');

    // 9. Broadcasts
    const brd = await req('/broadcasts', 'POST', {
      audience_id: aud.data.id,
      from: 'Acme <news@acme.dev>',
      subject: 'Big Launch',
      html: '<p>Launched!</p>',
    });
    assert.equal(brd.status, 201);
    await req(`/broadcasts/${brd.data.id}/send`, 'POST', {});
    const recipients = await req(`/broadcasts/${brd.data.id}/recipients`);
    assert.equal(recipients.data.data.length, 1);

    // 10. Webhooks + Svix signature verification
    const wh = await req('/webhooks', 'POST', {
      endpoint: `${srv.url}/_mock/webhook-sink`,
      events: ['email.delivered', 'email.opened'],
    });
    assert.equal(wh.status, 201);
    assert.match(wh.data.signing_secret, /^whsec_/);
    const rotated = await req(`/webhooks/${wh.data.id}/rotate-secret`, 'POST');
    assert.notEqual(rotated.data.signing_secret, wh.data.signing_secret);

    const sig = signSvixPayload(rotated.data.signing_secret, 'msg_1', '1700000000', '{"ok":true}');
    assert.match(sig, /^v1,/);

    const eventsList = await req('/webhooks/events');
    assert.ok(eventsList.data.data.length >= 1);
    const evtId = eventsList.data.data[0].id;
    await req(`/webhooks/events/${evtId}/replay`, 'POST');
    const attempts = await req(`/webhooks/events/${evtId}/attempts`);
    assert.ok(Array.isArray(attempts.data.data));

    // 11. Logs
    const logs = await req('/logs');
    assert.ok(logs.data.data.length >= 10);
    const singleLog = await req(`/logs/${logs.data.data[0].id}`);
    assert.equal(singleLog.status, 200);
  } finally {
    await srv.close();
  }
});
