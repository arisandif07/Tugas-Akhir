import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import authHandler from './api/auth.js';
import docsHandler from './api/docs.js';
import gasHandler from './api/gas.js';
import geminiHandler from './api/gemini.js';
import type { ApiRequest, ApiResponse } from './api/_lib/http.js';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));
  app.use(
    (
      err: { status?: number; type?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        res.status(413).json({
          ok: false,
          error: 'Ukuran berkas terlalu besar untuk diproses (maksimal 5 MB).',
        });
        return;
      }
      next(err);
    }
  );

  app.all('/api/auth', (req, res) => {
    void authHandler(req as unknown as ApiRequest, res as unknown as ApiResponse);
  });
  app.all('/api/gemini', (req, res) => {
    void geminiHandler(req as unknown as ApiRequest, res as unknown as ApiResponse);
  });
  app.all('/api/gas', (req, res) => {
    void gasHandler(req as unknown as ApiRequest, res as unknown as ApiResponse);
  });
  app.all('/api/docs', (req, res) => {
    void docsHandler(req as unknown as ApiRequest, res as unknown as ApiResponse);
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

void startServer();
