import type { CwsCredentials } from '../types/extension';

export function generateGithubWorkflow(
  extName: string,
  credentials: CwsCredentials
): string {
  const safeSlug = extName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'chrome-extension';

  const target = credentials.publishTarget === 'trustedTesters' ? 'trustedTesters' : 'default';
  const itemIdPlaceholder = credentials.itemId.trim() || '${{ secrets.CWS_EXTENSION_ID }}';

  return `name: Chrome Web Store Auto-Upload

on:
  push:
    branches:
      - main
    tags:
      - 'v*'
  workflow_dispatch:

jobs:
  package-and-upload:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '22'

      - name: Install dependencies & build (if applicable)
        run: |
          if [ -f package.json ]; then
            npm ci
            npm run build --if-present
          fi

      - name: Package Chrome Extension ZIP
        run: |
          mkdir -p artifacts
          if [ -d dist ] && [ -f dist/manifest.json ]; then
            cd dist && zip -r ../artifacts/${safeSlug}.zip .
          else
            zip -r artifacts/${safeSlug}.zip . -x "*.git*" "node_modules/*" "artifacts/*" "scripts/*"
          fi

      - name: Upload & Publish to Chrome Web Store
        env:
          CWS_CLIENT_ID: \${{ secrets.CWS_CLIENT_ID }}
          CWS_CLIENT_SECRET: \${{ secrets.CWS_CLIENT_SECRET }}
          CWS_REFRESH_TOKEN: \${{ secrets.CWS_REFRESH_TOKEN }}
          CWS_EXTENSION_ID: ${itemIdPlaceholder}
          CWS_PUBLISH_TARGET: ${target}
        run: node scripts/chrome-upload.mjs ./artifacts/${safeSlug}.zip
`;
}

export function generateNodeUploadScript(credentials: CwsCredentials): string {
  const deployPct =
    credentials.deployPercentage < 100
      ? `&deployPercentage=${Math.round(credentials.deployPercentage)}`
      : '';

  return `#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const zipPath = process.argv[2] || './extension.zip';
const {
  CWS_CLIENT_ID,
  CWS_CLIENT_SECRET,
  CWS_REFRESH_TOKEN,
  CWS_EXTENSION_ID,
  CWS_PUBLISH_TARGET = '${credentials.publishTarget}',
} = process.env;

if (!CWS_CLIENT_ID || !CWS_CLIENT_SECRET || !CWS_REFRESH_TOKEN) {
  console.error('Missing CWS_CLIENT_ID, CWS_CLIENT_SECRET, or CWS_REFRESH_TOKEN.');
  process.exit(1);
}

const absoluteZip = path.resolve(zipPath);
const zipBuffer = fs.readFileSync(absoluteZip);

async function main() {
  console.log('1. Exchanging OAuth2 refresh token...');
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: CWS_CLIENT_ID,
      client_secret: CWS_CLIENT_SECRET,
      refresh_token: CWS_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  });

  const tokenData = await tokenRes.json();
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(\`OAuth token exchange failed: \${JSON.stringify(tokenData)}\`);
  }

  const accessToken = tokenData.access_token;
  const isUpdate = Boolean(CWS_EXTENSION_ID && CWS_EXTENSION_ID.trim());
  const uploadUrl = isUpdate
    ? \`https://www.googleapis.com/upload/chromewebstore/v1.1/items/\${CWS_EXTENSION_ID}\`
    : 'https://www.googleapis.com/upload/chromewebstore/v1.1/items';

  console.log(\`2. Uploading \${path.basename(absoluteZip)} (\${zipBuffer.byteLength} bytes)...\`);
  const uploadRes = await fetch(uploadUrl, {
    method: isUpdate ? 'PUT' : 'POST',
    headers: {
      Authorization: \`Bearer \${accessToken}\`,
      'x-goog-api-version': '2',
      'Content-Type': 'application/zip',
    },
    body: zipBuffer,
  });

  const uploadData = await uploadRes.json();
  console.log('Upload response:', JSON.stringify(uploadData, null, 2));

  if (!uploadRes.ok || uploadData.uploadState === 'FAILURE') {
    process.exit(1);
  }

  const itemId = uploadData.id || CWS_EXTENSION_ID;
  ${
    credentials.autoPublish
      ? `console.log(\`3. Publishing item \${itemId} (target: \${CWS_PUBLISH_TARGET})...\`);
  const publishRes = await fetch(
    \`https://www.googleapis.com/chromewebstore/v1.1/items/\${itemId}/publish?publishTarget=\${CWS_PUBLISH_TARGET}${deployPct}\`,
    {
      method: 'POST',
      headers: {
        Authorization: \`Bearer \${accessToken}\`,
        'x-goog-api-version': '2',
        'Content-Length': '0',
      },
    }
  );
  const publishData = await publishRes.json();
  console.log('Publish response:', JSON.stringify(publishData, null, 2));`
      : `console.log(\`3. Draft uploaded for item \${itemId}. Auto-publish is disabled.\`);`
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
`;
}

export function generateLocalChromeCommands(extName: string): {
  mac: string;
  linux: string;
  windows: string;
} {
  const folderName =
    extName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'chrome-extension';

  return {
    mac: `/Applications/Google\\ Chrome.app/Contents/MacOS/Google\\ Chrome --load-extension="./${folderName}" --no-first-run`,
    linux: `google-chrome --load-extension="./${folderName}" --no-first-run`,
    windows: `"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --load-extension=".\\${folderName}" --no-first-run`,
  };
}
