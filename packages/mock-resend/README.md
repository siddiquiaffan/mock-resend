# mock-resend

A lightweight local mock Resend HTTP server covering **all Resend APIs**, modeled after [`stripe-mock`](https://github.com/stripe/stripe-mock).

Run it locally via `npx mock-resend` or import it programmatically in Vitest/Jest/Node test suites without sending real emails or touching production Resend quotas.

## Installation & CLI Usage

```bash
npx mock-resend
```

Or install as a dev dependency:

```bash
npm install -D mock-resend
npx mock-resend --port 12111
```

### CLI Options

| Flag | Description | Default |
| --- | --- | --- |
| `-p, --port <port>` | Port to listen on | `12111` (or `PORT` env) |
| `-H, --host <host>` | Host interface to bind | `127.0.0.1` |
| `--no-auth` | Disable `Authorization: Bearer re_...` validation | Auth enabled |
| `--strict-headers` | Require `User-Agent` header on requests | Disabled |
| `--no-seed` | Start with an empty store | Seeded sample data |
| `--no-webhooks` | Skip outbound HTTP webhook POST requests | Enabled |
| `--data-file <path>` | Persist state to a JSON file across restarts | In-memory |
| `-q, --quiet` | Suppress startup banner | `false` |
| `-v, --version` | Print version | — |
| `-h, --help` | Print help | — |

## Using with the Official Resend SDK

```bash
RESEND_BASE_URL=http://127.0.0.1:12111 RESEND_API_KEY=re_mock_123 node your-app.js
```

## Programmatic Usage (Vitest / Jest / Node)

```ts
import { startMockResendServer } from 'mock-resend';

const mock = await startMockResendServer({ port: 0, seed: false });
process.env.RESEND_BASE_URL = mock.url;

// Run your application code, then inspect captured state:
console.log(mock.store.emails);

// Reset state between tests:
mock.store.reset();

await mock.close();
```

## Magic Test Addresses

Sending to Resend's test addresses automatically sets `last_event` and emits corresponding Svix-signed webhook events:

- `delivered@resend.dev` -> `delivered` (`email.delivered`)
- `bounced@resend.dev` -> `bounced` (`email.bounced`)
- `complained@resend.dev` -> `complained` (`email.complained`)
- `suppressed@resend.dev` -> `suppressed`

## Covered Resend APIs

- **Emails**: `POST /emails`, `POST /emails/batch`, `GET /emails`, `GET /emails/:email_id`, `PATCH /emails/:email_id`, `POST /emails/:email_id/cancel`, `POST /emails/:email_id/share`, `GET /emails/:email_id/attachments`, `GET /emails/:email_id/attachments/:attachment_id`, `GET /emails/:email_id/metrics`
- **Receiving**: `GET /emails/receiving`, `GET /emails/receiving/:email_id`, `GET /emails/receiving/:email_id/attachments`, `GET /emails/receiving/:email_id/attachments/:attachment_id`
- **Domains**: `POST /domains`, `GET /domains`, `GET /domains/:domain_id`, `PATCH /domains/:domain_id`, `DELETE /domains/:domain_id`, `POST /domains/:domain_id/verify`, `POST /domains/claim`, `POST /domains/:domain_id/forge`
- **API Keys**: `POST /api-keys`, `GET /api-keys`, `PATCH /api-keys/:api_key_id`, `DELETE /api-keys/:api_key_id`
- **Audiences**: `POST /audiences`, `GET /audiences`, `GET /audiences/:audience_id`, `DELETE /audiences/:audience_id`, `/audiences/:audience_id/contacts*`
- **Contacts**: `POST /contacts`, `GET /contacts`, `GET /contacts/:contact_id`, `PATCH /contacts/:contact_id`, `DELETE /contacts/:contact_id`, `/contacts/:contact_id/segments*`, `/contacts/:contact_id/topics`
- **Segments**: `POST /segments`, `GET /segments`, `GET /segments/:segment_id`, `PATCH /segments/:segment_id`, `DELETE /segments/:segment_id`, `GET /segments/:segment_id/contacts`
- **Contact Properties**: `POST /contact-properties`, `GET /contact-properties`, `GET /contact-properties/:id`, `PATCH /contact-properties/:id`, `DELETE /contact-properties/:id`
- **Topics**: `POST /topics`, `GET /topics`, `GET /topics/:topic_id`, `PATCH /topics/:topic_id`, `DELETE /topics/:topic_id`
- **Templates**: `POST /templates`, `GET /templates`, `GET /templates/:id`, `PATCH /templates/:id`, `DELETE /templates/:id`, `POST /templates/:id/publish`, `POST /templates/:id/duplicate`
- **Broadcasts**: `POST /broadcasts`, `GET /broadcasts`, `GET /broadcasts/:broadcast_id`, `PATCH /broadcasts/:broadcast_id`, `DELETE /broadcasts/:broadcast_id`, `POST /broadcasts/:broadcast_id/send`, `POST /broadcasts/:broadcast_id/duplicate`, `GET /broadcasts/:broadcast_id/recipients`, `GET /broadcasts/:broadcast_id/clicks`
- **Webhooks**: `POST /webhooks`, `GET /webhooks`, `GET /webhooks/:webhook_id`, `PATCH /webhooks/:webhook_id`, `DELETE /webhooks/:webhook_id`, `POST /webhooks/:webhook_id/rotate-secret`, `GET /webhooks/events`, `GET /webhooks/events/:event_id`, `POST /webhooks/events/:event_id/replay`, `GET /webhooks/events/:event_id/attempts`
- **Logs**: `GET /logs`, `GET /logs/:log_id`
- **Mock Control**: `GET /_mock/health`, `GET /_mock/state`, `POST /_mock/reset`, `POST /_mock/seed`, `POST /_mock/emails/:email_id/simulate-event`, `POST /_mock/inbound`, `GET /_mock/openapi`
