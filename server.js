import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, 'dist');

const app = express();
const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.disable('x-powered-by');

app.use('/assets', express.static(path.join(distDir, 'assets'), { maxAge: '1y', immutable: true }));
app.use('/images', express.static(path.join(distDir, 'images'), { maxAge: '7d' }));
app.use('/icons', express.static(path.join(distDir, 'icons'), { maxAge: '30d' }));
app.use(
  express.static(distDir, {
    maxAge: '1h',
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-store, max-age=0');
      }
    },
  })
);

app.get('/healthz', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'shaleta-yoga' });
});

app.get('/{*splat}', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(port, host, () => {
  console.log(`Shaleta server running on http://localhost:${port}`);
});
