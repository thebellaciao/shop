import 'dotenv/config';
import cookieParser from 'cookie-parser';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { runMigrations, seedInitialData } from './server/db';
import { adminRouter, authRouter } from './server/routes/admin';
import { publicRouter } from './server/routes/public';

async function startServer() {
  runMigrations();
  seedInitialData();

  const app = express();
  app.set('trust proxy', 1);

  // Security headers (allow iframe embedding in AI Studio preview while keeping XSS/MIME protections)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  // Serve public assets (favicons, robots.txt, uploaded logos/banners)
  app.use(express.static(path.resolve(process.cwd(), 'public')));

  // API routes
  app.use('/api', publicRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);

  // Friendly robots.txt allowing Googlebot & Googlebot-Image to crawl favicons
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Disallow: /admin',
        'Disallow: /api/admin',
        'Allow: /favicon.ico',
        'Allow: /favicon-48x48.png',
        'Allow: /favicon-96x96.png',
        'Allow: /apple-touch-icon.png',
        'Allow: /uploads/',
      ].join('\n'),
    );
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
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
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bella Ciao Pizza Point server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
