import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Exchange Google OAuth2 refresh token for a Chrome Web Store access token
  app.post('/api/cws/token', async (req, res) => {
    try {
      const { clientId, clientSecret, refreshToken } = req.body ?? {};
      if (!clientId || !clientSecret || !refreshToken) {
        res.status(400).json({
          error: 'Missing required OAuth2 fields: clientId, clientSecret, and refreshToken are required.',
        });
        return;
      }

      const params = new URLSearchParams({
        client_id: String(clientId).trim(),
        client_secret: String(clientSecret).trim(),
        refresh_token: String(refreshToken).trim(),
        grant_type: 'refresh_token',
      });

      const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      const data = await response.json();
      res.status(response.status).json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to exchange OAuth2 token';
      res.status(500).json({ error: message });
    }
  });

  // Upload a Chrome Extension .zip bundle to the Chrome Web Store API v1.1
  app.post('/api/cws/upload', async (req, res) => {
    try {
      const { accessToken, itemId, zipBase64 } = req.body ?? {};
      if (!accessToken || !zipBase64) {
        res.status(400).json({
          error: 'Missing required fields: accessToken and zipBase64 are required.',
        });
        return;
      }

      const zipBuffer = Buffer.from(String(zipBase64), 'base64');
      if (zipBuffer.length === 0) {
        res.status(400).json({ error: 'ZIP payload is empty.' });
        return;
      }

      const cleanItemId = typeof itemId === 'string' ? itemId.trim() : '';
      const isUpdate = cleanItemId.length > 0;
      const endpoint = isUpdate
        ? `https://www.googleapis.com/upload/chromewebstore/v1.1/items/${encodeURIComponent(cleanItemId)}`
        : 'https://www.googleapis.com/upload/chromewebstore/v1.1/items';

      const response = await fetch(endpoint, {
        method: isUpdate ? 'PUT' : 'POST',
        headers: {
          Authorization: `Bearer ${String(accessToken).trim()}`,
          'x-goog-api-version': '2',
          'Content-Type': 'application/zip',
        },
        body: zipBuffer,
      });

      const text = await response.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { raw: text };
      }

      res.status(response.status).json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Chrome Web Store upload failed';
      res.status(500).json({ error: message });
    }
  });

  // Publish an uploaded draft item on Chrome Web Store
  app.post('/api/cws/publish', async (req, res) => {
    try {
      const { accessToken, itemId, publishTarget = 'default', deployPercentage } = req.body ?? {};
      if (!accessToken || !itemId) {
        res.status(400).json({
          error: 'Missing required fields: accessToken and itemId are required.',
        });
        return;
      }

      const url = new URL(
        `https://www.googleapis.com/chromewebstore/v1.1/items/${encodeURIComponent(String(itemId).trim())}/publish`
      );
      url.searchParams.set('publishTarget', publishTarget === 'trustedTesters' ? 'trustedTesters' : 'default');

      if (typeof deployPercentage === 'number' && deployPercentage >= 1 && deployPercentage < 100) {
        url.searchParams.set('deployPercentage', String(Math.round(deployPercentage)));
      }

      const response = await fetch(url.toString(), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${String(accessToken).trim()}`,
          'x-goog-api-version': '2',
          'Content-Length': '0',
        },
      });

      const text = await response.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { raw: text };
      }

      res.status(response.status).json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Chrome Web Store publish failed';
      res.status(500).json({ error: message });
    }
  });

  // Fetch draft/published item status from Chrome Web Store
  app.post('/api/cws/status', async (req, res) => {
    try {
      const { accessToken, itemId } = req.body ?? {};
      if (!accessToken || !itemId) {
        res.status(400).json({
          error: 'Missing required fields: accessToken and itemId are required.',
        });
        return;
      }

      const endpoint = `https://www.googleapis.com/chromewebstore/v1.1/items/${encodeURIComponent(
        String(itemId).trim()
      )}?projection=DRAFT`;

      const response = await fetch(endpoint, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${String(accessToken).trim()}`,
          'x-goog-api-version': '2',
        },
      });

      const text = await response.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { raw: text };
      }

      res.status(response.status).json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Status check failed';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ChromePush server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
