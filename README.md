# mock-resend

A local mock Resend HTTP server and developer inspector covering **all Resend APIs**, modeled after [`stripe-mock`](https://github.com/stripe/stripe-mock).

Run it locally with `npx` to test transactional emails, batch sending, templates, domains, API keys, audiences, contacts, segments, contact properties, topics, broadcasts, inbound receiving, Svix-signed webhooks, and API logs without sending real emails or hitting production Resend quotas.

## Quick Start (CLI)

```bash
npx mock-resend
```

By default, `mock-resend` starts on `http://127.0.0.1:12111` (the same default port convention as `stripe-mock`).

### CLI Flags

| Flag | Description | Default |
| --- | --- | --- |
| `-p, --port <port>` | Port to listen on | `12111` (or `PORT` env) |
| `-H, --host <host>` | Host interface to bind | `127.0.0.1` |
| `--no-auth` | Disable `Authorization: Bearer re_...` check | Auth enabled |
| `--strict-headers` | Require `User-Agent` header | Disabled |
| `--no-seed` | Start with an empty store | Seeded sample data |
| `--no-ui` | Disable the Web Inspector UI on `GET /` | UI enabled if built |
| `--no-webhooks` | Skip outbound HTTP webhook POST requests | Enabled |
| `--data-file <path>` | Persist state to a JSON file | In-memory |
| `-q, --quiet` | Suppress startup banner | `false` |

## Using with the Official Resend SDK

The official `resend` Node/TypeScript SDK reads `RESEND_BASE_URL`:

```bash
RESEND_BASE_URL=http://127.0.0.1:12111 RESEND_API_KEY=re_mock_123 node your-app.js
```

## Programmatic Usage (Vitest / Jest)

```ts
import { startMockResendServer } from 'mock-resend';

const mock = await startMockResendServer({ port: 0, seed: false });
process.env.RESEND_BASE_URL = mock.url;

// Run tests, assert captured emails via mock.store.emails
// Reset between tests: mock.store.reset()

await mock.close();
```

## Covered Resend APIs

- **Emails**: `POST /emails`, `POST /emails/batch`, `GET /emails`, `GET /emails/:id`, `PATCH /emails/:id`, `POST /emails/:id/cancel`, `POST /emails/:id/share`, `GET /emails/:id/attachments`, `GET /emails/:id/attachments/:attachment_id`, `GET /emails/:id/metrics`
- **Receiving**: `GET /emails/receiving`, `GET /emails/receiving/:id`, `GET /emails/receiving/:id/attachments`, `GET /emails/receiving/:id/attachments/:attachment_id`
- **Domains**: `POST /domains`, `GET /domains`, `GET /domains/:id`, `PATCH /domains/:id`, `DELETE /domains/:id`, `POST /domains/:id/verify`, `POST /domains/claim`, `POST /domains/:id/forge`
- **API Keys**: `POST /api-keys`, `GET /api-keys`, `PATCH /api-keys/:id`, `DELETE /api-keys/:id`
- **Audiences**: `POST /audiences`, `GET /audiences`, `GET /audiences/:id`, `DELETE /audiences/:id`, and `/audiences/:id/contacts*`
- **Contacts**: `POST /contacts`, `GET /contacts`, `GET /contacts/:id`, `PATCH /contacts/:id`, `DELETE /contacts/:id`, `/contacts/:id/segments*`, `/contacts/:id/topics`
- **Segments**: `POST /segments`, `GET /segments`, `GET /segments/:id`, `PATCH /segments/:id`, `DELETE /segments/:id`, `GET /segments/:id/contacts`
- **Contact Properties**: `POST /contact-properties`, `GET /contact-properties`, `GET /contact-properties/:id`, `PATCH /contact-properties/:id`, `DELETE /contact-properties/:id`
- **Topics**: `POST /topics`, `GET /topics`, `GET /topics/:id`, `PATCH /topics/:id`, `DELETE /topics/:id`
- **Templates**: `POST /templates`, `GET /templates`, `GET /templates/:id`, `PATCH /templates/:id`, `DELETE /templates/:id`, `POST /templates/:id/publish`, `POST /templates/:id/duplicate`
- **Broadcasts**: `POST /broadcasts`, `GET /broadcasts`, `GET /broadcasts/:id`, `PATCH /broadcasts/:id`, `DELETE /broadcasts/:id`, `POST /broadcasts/:id/send`, `POST /broadcasts/:id/duplicate`, `GET /broadcasts/:id/recipients`, `GET /broadcasts/:id/clicks`
- **Webhooks**: `POST /webhooks`, `GET /webhooks`, `GET /webhooks/:id`, `PATCH /webhooks/:id`, `DELETE /webhooks/:id`, `POST /webhooks/:id/rotate-secret`, `GET /webhooks/events`, `GET /webhooks/events/:id`, `POST /webhooks/events/:id/replay`, `GET /webhooks/events/:id/attempts`
- **Logs**: `GET /logs`, `GET /logs/:id`
- **Mock Control**: `GET /_mock/state`, `POST /_mock/reset`, `POST /_mock/seed`, `POST /_mock/emails/:id/simulate-event`, `POST /_mock/inbound`, `GET /_mock/openapi`
