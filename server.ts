import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createResendApiRouter, MockResendStore } from './src/mock-server/index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  const store = new MockResendStore({
    deliverWebhooks: true,
    seed: true,
  });

  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true }));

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

  app.get('/_mock/download/mock-resend-1.0.0.zip', (_req, res) => {
    const zipPath = path.resolve(__dirname, 'mock-resend-1.0.0.zip');
    if (!fs.existsSync(zipPath)) {
      return res.status(404).json({ error: 'Zip archive not found.' });
    }
    const buf = fs.readFileSync(zipPath);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Content-Disposition', 'attachment; filename="mock-resend-1.0.0.zip"');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(buf);
  });

  app.get('/_mock/download/mock-resend-1.0.0.json', async (_req, res) => {
    const zipPath = path.resolve(__dirname, 'mock-resend-1.0.0.zip');
    if (!fs.existsSync(zipPath)) {
      return res.status(404).json({ error: 'Zip archive not found.' });
    }
    const { createHash } = await import('node:crypto');
    const buf = fs.readFileSync(zipPath);
    const sha256 = createHash('sha256').update(buf).digest('hex');
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      filename: 'mock-resend-1.0.0.zip',
      size: buf.length,
      sha256,
      base64: buf.toString('base64'),
    });
  });

  // Mount full Resend API surface on both /v1 and /
  const apiRouter = createResendApiRouter(store, {
    requireAuth: true,
    strictHeaders: false,
  });
  app.use('/v1', apiRouter);
  app.use('/', apiRouter);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        return res.sendFile(indexFile);
      }
      return res.status(404).send('Build not found. Run npm run build.');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`mock-resend server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start mock-resend server:', err);
  process.exit(1);
});
