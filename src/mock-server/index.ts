import express, { type Express } from 'express';
import type { Server } from 'node:http';
import { createResendApiRouter } from './router.ts';
import { MockResendStore } from './store.ts';
import type { MockResendOptions } from './types.ts';

export { RESEND_API_ENDPOINTS, type EndpointSpec } from './openapi.ts';
export { computeAnalytics, type AnalyticsSnapshot } from './analytics.ts';
export { createResendApiRouter } from './router.ts';
export { MockResendStore, signSvixPayload } from './store.ts';
export type * from './types.ts';

export interface MockResendServerInstance {
  app: Express;
  store: MockResendStore;
  port: number;
  host: string;
  url: string;
  close: () => Promise<void>;
}

export function createMockResendApp(options: MockResendOptions = {}): {
  app: Express;
  store: MockResendStore;
} {
  const app = express();
  const store = new MockResendStore({
    dataFile: options.dataFile,
    deliverWebhooks: options.deliverWebhooks ?? true,
    seed: options.seed ?? true,
  });

  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Permissive CORS for local browser/SDK callers
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Authorization,Content-Type,Idempotency-Key,User-Agent,x-batch-validation',
    );
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });

  const apiRouter = createResendApiRouter(store, options);
  app.use('/v1', apiRouter);
  app.use('/', apiRouter);

  return { app, store };
}

export async function startMockResendServer(
  options: MockResendOptions & { port?: number; host?: string } = {},
): Promise<MockResendServerInstance> {
  const host = options.host ?? '127.0.0.1';
  const requestedPort = options.port ?? 12111;
  const { app, store } = createMockResendApp(options);

  return await new Promise((resolve, reject) => {
    const server: Server = app.listen(requestedPort, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : requestedPort;
      resolve({
        app,
        store,
        port: actualPort,
        host,
        url: `http://${host}:${actualPort}`,
        close: () =>
          new Promise<void>((resClose, rejClose) => {
            server.close((err) => (err ? rejClose(err) : resClose()));
          }),
      });
    });
    server.on('error', reject);
  });
}
