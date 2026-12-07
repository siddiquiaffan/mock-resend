import { parseArgs } from 'node:util';
import type { Request, Response } from 'express';
import { createMockResendApp } from './index.js';
import { RESEND_API_ENDPOINTS } from './openapi.js';
import { renderStandaloneAnalyticsHtml } from './analyticsPage.js';

function printHelp() {
  console.log(`
mock-resend v1.0.0 — Local mock Resend HTTP server (modeled after stripe-mock)

Usage:
  npx mock-resend [options]

Options:
  -p, --port <port>       Port to listen on (default: 12111, or PORT env)
  -H, --host <host>       Host interface to bind (default: 127.0.0.1)
      --no-auth           Disable Authorization: Bearer re_... validation
      --strict-headers    Require User-Agent header on API requests
      --no-seed           Start with an empty store (no initial sample data)
      --no-webhooks       Do not dispatch outbound HTTP webhook requests
      --data-file <path>  Persist state to a JSON file across restarts
  -q, --quiet             Suppress startup banner
  -v, --version           Print version number
  -h, --help              Show this help message

Examples:
  npx mock-resend
  npx mock-resend --port 12111 --no-seed
  RESEND_BASE_URL=http://127.0.0.1:12111 node your-app.js
`);
}

async function main() {
  const { values } = parseArgs({
    options: {
      port: { type: 'string', short: 'p' },
      host: { type: 'string', short: 'H' },
      'no-auth': { type: 'boolean', default: false },
      'strict-headers': { type: 'boolean', default: false },
      'no-seed': { type: 'boolean', default: false },
      'no-webhooks': { type: 'boolean', default: false },
      'data-file': { type: 'string' },
      quiet: { type: 'boolean', short: 'q', default: false },
      version: { type: 'boolean', short: 'v', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.help) {
    printHelp();
    process.exit(0);
  }

  if (values.version) {
    console.log('1.0.0');
    process.exit(0);
  }

  const port = Number(values.port ?? process.env.PORT ?? 12111);
  const host = values.host ?? process.env.HOST ?? '127.0.0.1';
  const quiet = Boolean(values.quiet);

  const { app } = createMockResendApp({
    requireAuth: !values['no-auth'],
    strictHeaders: Boolean(values['strict-headers']),
    seed: !values['no-seed'],
    deliverWebhooks: !values['no-webhooks'],
    dataFile: values['data-file'],
    quiet,
  });

  const serveAnalytics = (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(renderStandaloneAnalyticsHtml());
  };
  app.get('/', serveAnalytics);
  app.get('/analytics', serveAnalytics);

  const server = app.listen(port, host, () => {
    if (!quiet) {
      console.log(`
mock-resend listening on http://${host}:${port}
  Endpoints covered : ${RESEND_API_ENDPOINTS.length} Resend REST operations
  SDK base URL      : RESEND_BASE_URL=http://${host}:${port}
  Analytics UI      : http://${host}:${port}/analytics
  Analytics JSON    : http://${host}:${port}/_mock/analytics
  Auth validation   : ${values['no-auth'] ? 'disabled' : 'Bearer re_...'}
  State seeding     : ${values['no-seed'] ? 'empty' : 'seeded'}
  Control API       : http://${host}:${port}/_mock/state
`);
    }
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('mock-resend failed to start:', err);
  process.exit(1);
});
