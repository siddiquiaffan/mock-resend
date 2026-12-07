import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMockResendServer, signSvixPayload } from '../dist/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');
const binPath = path.join(pkgRoot, 'bin', 'mock-resend.mjs');

test('CLI bin --version and --help run on plain Node', () => {
  const version = execFileSync('node', [binPath, '--version'], { encoding: 'utf8' }).trim();
  assert.equal(version, '1.0.0');
  const help = execFileSync('node', [binPath, '--help'], { encoding: 'utf8' });
  assert.match(help, /mock-resend/);
  assert.match(help, /--port/);
});

test('CLI spawns HTTP server on custom port and responds to health + /emails', async () => {
  const port = 12199;
  const child = spawn('node', [binPath, '--port', String(port), '--quiet'], {
    stdio: 'ignore',
  });

  try {
    let ready = false;
    for (let i = 0; i < 30; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/_mock/health`);
        if (res.ok) {
          ready = true;
          break;
        }
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    assert.equal(ready, true, 'CLI server should become ready');

    const sendRes = await fetch(`http://127.0.0.1:${port}/emails`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer re_cli_test',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Acme <hi@acme.dev>',
        to: ['delivered@resend.dev'],
        subject: 'CLI Test',
        html: '<p>Hello</p>',
      }),
    });
    assert.equal(sendRes.status, 200);
    const body = await sendRes.json();
    assert.match(body.id, /^em_/);

    const analyticsJsonRes = await fetch(`http://127.0.0.1:${port}/_mock/analytics`);
    assert.equal(analyticsJsonRes.status, 200);
    const analyticsData = await analyticsJsonRes.json();
    assert.ok(analyticsData.emails.total >= 1);
    assert.ok(analyticsData.api.total_requests >= 1);

    const analyticsHtmlRes = await fetch(`http://127.0.0.1:${port}/analytics`);
    assert.equal(analyticsHtmlRes.status, 200);
    const analyticsHtml = await analyticsHtmlRes.text();
    assert.match(analyticsHtml, /mock-resend Analytics/);
  } finally {
    child.kill('SIGTERM');
  }
});

test('Compiled dist/index.js exports work for programmatic tests', async () => {
  const mock = await startMockResendServer({ port: 0, seed: true, deliverWebhooks: false });
  try {
    const res = await fetch(`${mock.url}/domains`, {
      headers: { Authorization: 'Bearer re_pkg_test' },
    });
    assert.equal(res.status, 200);
    const domains = await res.json();
    assert.ok(domains.data.length >= 1);

    const sig = signSvixPayload('whsec_bW9ja19yZXNlbmRfc2lnbmluZ19zZWNyZXQ=', 'msg_1', '1700000000', '{}');
    assert.match(sig, /^v1,/);
  } finally {
    await mock.close();
  }
});
