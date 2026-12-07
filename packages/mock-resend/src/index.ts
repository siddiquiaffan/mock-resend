import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import type { Server } from 'node:http';
import { createResendApiRouter } from './router.js';
import { MockResendStore } from './store.js';
import type { MockResendOptions } from './types.js';

export { RESEND_API_ENDPOINTS, type EndpointSpec } from './openapi.js';
export { computeAnalytics, type AnalyticsSnapshot } from './analytics.js';
export { createResendApiRouter } from './router.js';
export { MockResendStore, signSvixPayload } from './store.js';
export type * from './types.js';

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

  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Authorization,Content-Type,Idempotency-Key,User-Agent,x-batch-validation',
    );
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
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
