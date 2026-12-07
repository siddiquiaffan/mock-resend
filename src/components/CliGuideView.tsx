import { useState } from 'react';
import { Copy, Check } from 'lucide-react';

interface CliGuideViewProps {
  baseUrl: string;
}

function CodeBlock({ title, code }: { title: string; code: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard?.writeText(code).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="border border-zinc-200 rounded-lg bg-white overflow-hidden">
      <div className="px-4 py-2.5 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
        <span className="text-xs font-semibold text-zinc-900">{title}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-600 hover:text-zinc-950 rounded transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="p-4 bg-zinc-950 text-zinc-100 text-xs font-mono overflow-x-auto leading-relaxed">
        {code}
      </pre>
    </div>
  );
}

export function CliGuideView({ baseUrl }: CliGuideViewProps) {
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-zinc-950">Run Locally with npm / npx</h2>
        <p className="text-sm text-zinc-600 mt-1">
          Point the official <code className="font-mono text-zinc-900">resend</code> SDK or any HTTP
          client to your local <code className="font-mono text-zinc-900">mock-resend</code> server
          via <code className="font-mono text-zinc-900">RESEND_BASE_URL</code>.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5">
        <CodeBlock
          title="1. Start mock-resend CLI (modeled after stripe-mock)"
          code={`# Default port 12111 (matches stripe-mock convention)
npx mock-resend

# Custom port, empty initial store, and JSON persistence
npx mock-resend --port 12111 --no-seed --data-file ./.mock-resend.json`}
        />

        <CodeBlock
          title="2. Official Resend Node / TypeScript SDK"
          code={`# Point the official Resend SDK to your running mock server
export RESEND_BASE_URL="${baseUrl}"
export RESEND_API_KEY="re_mock_local"

import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

const { data, error } = await resend.emails.send({
  from: 'Acme <onboarding@acme.dev>',
  to: ['delivered@resend.dev'],
  subject: 'Hello World',
  html: '<p>It works locally!</p>',
});`}
        />

        <CodeBlock
          title="3. Programmatic Test Server (Vitest / Jest)"
          code={`import { beforeAll, afterAll, beforeEach, describe, it, expect } from 'vitest';
import { startMockResendServer } from 'mock-resend';

let mock;

beforeAll(async () => {
  mock = await startMockResendServer({ port: 0, seed: false });
  process.env.RESEND_BASE_URL = mock.url;
});

beforeEach(() => mock.store.reset());
afterAll(async () => mock.close());

it('captures transactional email', async () => {
  // Call your app code, then assert against captured messages:
  expect(mock.store.emails).toHaveLength(1);
});`}
        />

        <CodeBlock
          title="4. Quick cURL & Magic Test Addresses"
          code={`# Standard delivery
curl -X POST ${baseUrl}/emails \\
  -H "Authorization: Bearer re_mock_local" \\
  -H "Content-Type: application/json" \\
  -d '{"from":"Acme <hi@acme.dev>","to":["delivered@resend.dev"],"subject":"Test","html":"<p>Hi</p>"}'

# Magic test addresses automatically set last_event & emit webhooks:
#   delivered@resend.dev  -> email.delivered
#   bounced@resend.dev    -> email.bounced
#   complained@resend.dev -> email.complained
#   suppressed@resend.dev -> suppressed

# Reset state between integration test suites:
curl -X POST ${baseUrl}/_mock/reset`}
        />
      </div>
    </div>
  );
}
