import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApp } from './server/app.ts';
import { serverConfig } from './server/config.ts';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

async function startServer() {
  const app = createApp();
  const isProduction = serverConfig.NODE_ENV === 'production';

  if (isProduction) {
    const distDir = path.resolve(currentDir, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });

    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      try {
        const indexPath = path.resolve(currentDir, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  }

  app.listen(serverConfig.PORT, '0.0.0.0', () => {
    console.log(
      `[BriefReady] Server listening on http://localhost:${serverConfig.PORT} (${serverConfig.NODE_ENV})`
    );
  });
}

startServer().catch((err) => {
  console.error('[BriefReady] Failed to start server:', err);
  process.exit(1);
});
