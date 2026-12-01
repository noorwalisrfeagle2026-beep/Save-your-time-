import JSZip from 'jszip';
import type {
  ExtensionFile,
  ManifestV3,
  ValidationCheck,
  WebAppWrapperConfig,
} from '../types/extension';

const TEXT_EXTENSIONS = new Set([
  'json',
  'html',
  'htm',
  'js',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'css',
  'svg',
  'txt',
  'md',
  'xml',
  'yml',
  'yaml',
]);

export function inferMimeType(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  switch (ext) {
    case 'json':
      return 'application/json';
    case 'html':
    case 'htm':
      return 'text/html';
    case 'js':
    case 'mjs':
      return 'application/javascript';
    case 'css':
      return 'text/css';
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'svg':
      return 'image/svg+xml';
    case 'webp':
      return 'image/webp';
    default:
      return 'application/octet-stream';
  }
}

export function isTextFile(filePath: string): boolean {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  return TEXT_EXTENSIONS.has(ext);
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${value >= 10 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`;
}

export async function generatePngIcon(
  size: number,
  label: string,
  accentHex: string
): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    return new Uint8Array();
  }

  const radius = Math.max(2, Math.round(size * 0.22));
  ctx.clearRect(0, 0, size, size);

  // Rounded square background
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(size - radius, 0);
  ctx.quadraticCurveTo(size, 0, size, radius);
  ctx.lineTo(size, size - radius);
  ctx.quadraticCurveTo(size, size, size - radius, size);
  ctx.lineTo(radius, size);
  ctx.quadraticCurveTo(0, size, 0, size - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();

  ctx.fillStyle = accentHex || '#2563EB';
  ctx.fill();

  // Subtle top sheen
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = grad;
  ctx.fill();

  // Initial monogram
  const ch = (label.trim().charAt(0) || 'C').toUpperCase();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${Math.round(size * 0.52)}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, size / 2, size / 2 + size * 0.03);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) {
    return new Uint8Array();
  }
  const buffer = await blob.arrayBuffer();
  return new Uint8Array(buffer);
}

export async function createWebAppWrapperExtension(
  config: WebAppWrapperConfig
): Promise<ExtensionFile[]> {
  const cleanName = config.name.trim() || 'Web App Launcher';
  const cleanVersion = /^\d+(\.\d+){0,3}$/.test(config.version.trim())
    ? config.version.trim()
    : '1.0.0';
  const cleanDesc =
    config.description.trim() ||
    `Quick Chrome ${config.displayMode === 'sidepanel' ? 'Side Panel' : 'extension'} launcher for ${cleanName}.`;
  const cleanUrl = config.targetUrl.trim() || 'https://example.com';

  const permissions = new Set<string>();
  if (config.displayMode === 'sidepanel') {
    permissions.add('sidePanel');
  }
  if (config.includeTabPermission) {
    permissions.add('tabs');
  }

  const manifest: ManifestV3 = {
    manifest_version: 3,
    name: cleanName.slice(0, 75),
    version: cleanVersion,
    description: cleanDesc.slice(0, 132),
    icons: {
      '16': 'icons/icon16.png',
      '48': 'icons/icon48.png',
      '128': 'icons/icon128.png',
    },
    background: {
      service_worker: 'background.js',
    },
  };

  if (permissions.size > 0) {
    manifest.permissions = Array.from(permissions);
  }

  const files: ExtensionFile[] = [];

  const viewHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(cleanName)}</title>
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: ${config.displayMode === 'popup' ? '420px' : '100%'}; height: ${config.displayMode === 'popup' ? '580px' : '100vh'}; font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; overflow: hidden; }
      .bar { height: 42px; display: flex; align-items: center; justify-content: space-between; padding: 0 12px; background: #ffffff; border-bottom: 1px solid #e2e8f0; }
      .title { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .actions { display: flex; gap: 6px; }
      button { font-size: 12px; font-weight: 500; padding: 4px 10px; border-radius: 6px; border: 1px solid #cbd5e1; background: #ffffff; color: #0f172a; cursor: pointer; }
      button.primary { background: ${config.accentColor}; border-color: ${config.accentColor}; color: #ffffff; }
      iframe { width: 100%; height: calc(100% - 42px); border: 0; background: #ffffff; }
    </style>
  </head>
  <body>
    <header class="bar">
      <span class="title">${escapeHtml(cleanName)}</span>
      <div class="actions">
        <button id="reload-btn" type="button">Reload</button>
        <button id="open-tab-btn" class="primary" type="button">Open Tab</button>
      </div>
    </header>
    <iframe id="app-frame" src="${escapeHtml(cleanUrl)}" allow="clipboard-read; clipboard-write"></iframe>
    <script src="view.js"></script>
  </body>
</html>
`;

  const viewJs = `const TARGET_URL = ${JSON.stringify(cleanUrl)};
const frame = document.getElementById('app-frame');
const reloadBtn = document.getElementById('reload-btn');
const openTabBtn = document.getElementById('open-tab-btn');

if (reloadBtn && frame) {
  reloadBtn.addEventListener('click', () => {
    frame.src = TARGET_URL;
  });
}

if (openTabBtn) {
  openTabBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: TARGET_URL });
  });
}
`;

  let backgroundJs = `chrome.runtime.onInstalled.addListener(() => {
  console.log('${cleanName.replace(/'/g, "\\'")} installed (v${cleanVersion})');
});
`;

  if (config.displayMode === 'popup') {
    manifest.action = {
      default_popup: 'view.html',
      default_title: cleanName,
      default_icon: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
      },
    };
  } else if (config.displayMode === 'sidepanel') {
    manifest.action = {
      default_title: `Open ${cleanName}`,
    };
    manifest.side_panel = {
      default_path: 'view.html',
    };
    backgroundJs = `chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error(error));
`;
  } else {
    manifest.chrome_url_overrides = {
      newtab: 'view.html',
    };
    manifest.action = {
      default_title: cleanName,
    };
    backgroundJs = `chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: ${JSON.stringify(cleanUrl)} });
});
`;
  }

  const manifestStr = JSON.stringify(manifest, null, 2) + '\n';
  files.push(makeTextFile('manifest.json', manifestStr));
  files.push(makeTextFile('view.html', viewHtml));
  files.push(makeTextFile('view.js', viewJs));
  files.push(makeTextFile('background.js', backgroundJs));

  const [icon16, icon48, icon128] = await Promise.all([
    generatePngIcon(16, cleanName, config.accentColor),
    generatePngIcon(48, cleanName, config.accentColor),
    generatePngIcon(128, cleanName, config.accentColor),
  ]);

  files.push(makeBinaryFile('icons/icon16.png', icon16, 'image/png'));
  files.push(makeBinaryFile('icons/icon48.png', icon48, 'image/png'));
  files.push(makeBinaryFile('icons/icon128.png', icon128, 'image/png'));

  return files;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function makeTextFile(filePath: string, content: string): ExtensionFile {
  const bytes = new TextEncoder().encode(content);
  return {
    path: filePath.replace(/^\/+/, ''),
    content,
    isBinary: false,
    size: bytes.byteLength,
    mimeType: inferMimeType(filePath),
  };
}

export function makeBinaryFile(
  filePath: string,
  content: Uint8Array,
  mimeType?: string
): ExtensionFile {
  return {
    path: filePath.replace(/^\/+/, ''),
    content,
    isBinary: true,
    size: content.byteLength,
    mimeType: mimeType ?? inferMimeType(filePath),
  };
}

function normalizeArchivePaths(rawPaths: string[]): Map<string, string> {
  const cleaned = rawPaths.map((p) => p.replace(/\\/g, '/').replace(/^\/+/, ''));
  const hasRootManifest = cleaned.some((p) => p === 'manifest.json');
  const map = new Map<string, string>();

  if (!hasRootManifest) {
    // Detect single top-level folder wrapping manifest.json
    const nestedManifest = cleaned.find((p) => p.split('/').length === 2 && p.endsWith('/manifest.json'));
    if (nestedManifest) {
      const prefix = nestedManifest.split('/')[0] + '/';
      for (let i = 0; i < rawPaths.length; i++) {
        const c = cleaned[i];
        map.set(rawPaths[i], c.startsWith(prefix) ? c.slice(prefix.length) : c);
      }
      return map;
    }
  }

  for (let i = 0; i < rawPaths.length; i++) {
    map.set(rawPaths[i], cleaned[i]);
  }
  return map;
}

export async function parseUploadedZip(file: File): Promise<ExtensionFile[]> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const rawEntries: Array<{ rawPath: string; entry: JSZip.JSZipObject }> = [];

  zip.forEach((relativePath, zipEntry) => {
    if (zipEntry.dir) return;
    if (relativePath.startsWith('__MACOSX/') || relativePath.endsWith('.DS_Store')) return;
    rawEntries.push({ rawPath: relativePath, entry: zipEntry });
  });

  const pathMap = normalizeArchivePaths(rawEntries.map((e) => e.rawPath));
  const result: ExtensionFile[] = [];

  for (const { rawPath, entry } of rawEntries) {
    const normalizedPath = pathMap.get(rawPath) ?? rawPath;
    if (!normalizedPath) continue;
    if (isTextFile(normalizedPath)) {
      const text = await entry.async('string');
      result.push(makeTextFile(normalizedPath, text));
    } else {
      const bytes = await entry.async('uint8array');
      result.push(makeBinaryFile(normalizedPath, bytes));
    }
  }

  return result.sort((a, b) => a.path.localeCompare(b.path));
}

export async function parseUploadedFiles(fileList: FileList | File[]): Promise<ExtensionFile[]> {
  const files = Array.from(fileList).filter(
    (f) => !f.name.endsWith('.DS_Store') && !(f.webkitRelativePath || '').includes('/.git/')
  );

  const rawPaths = files.map((f) => f.webkitRelativePath || f.name);
  const pathMap = normalizeArchivePaths(rawPaths);
  const result: ExtensionFile[] = [];

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const normalizedPath = pathMap.get(rawPaths[i]) ?? f.name;
    if (!normalizedPath) continue;
    if (isTextFile(normalizedPath)) {
      const text = await f.text();
      result.push(makeTextFile(normalizedPath, text));
    } else {
      const bytes = new Uint8Array(await f.arrayBuffer());
      result.push(makeBinaryFile(normalizedPath, bytes));
    }
  }

  return result.sort((a, b) => a.path.localeCompare(b.path));
}

export function getManifestFromFiles(files: ExtensionFile[]): {
  manifest: ManifestV3 | null;
  parseError: string | null;
} {
  const manifestFile = files.find((f) => f.path === 'manifest.json');
  if (!manifestFile || typeof manifestFile.content !== 'string') {
    return { manifest: null, parseError: 'manifest.json is missing from the root directory.' };
  }
  try {
    const parsed = JSON.parse(manifestFile.content) as ManifestV3;
    return { manifest: parsed, parseError: null };
  } catch (err) {
    return {
      manifest: null,
      parseError: err instanceof Error ? err.message : 'Invalid JSON in manifest.json',
    };
  }
}

export function validateManifestV3(files: ExtensionFile[]): ValidationCheck[] {
  const checks: ValidationCheck[] = [];
  const { manifest, parseError } = getManifestFromFiles(files);

  if (!manifest) {
    checks.push({
      id: 'manifest-present',
      label: 'Root manifest.json',
      severity: 'error',
      detail: parseError ?? 'manifest.json not found at archive root.',
      autoFixable: true,
    });
    return checks;
  }

  checks.push({
    id: 'manifest-present',
    label: 'Root manifest.json',
    severity: 'pass',
    detail: 'Valid JSON located at archive root.',
  });

  if (manifest.manifest_version === 3) {
    checks.push({
      id: 'mv3-version',
      label: 'Manifest V3 Standard',
      severity: 'pass',
      detail: 'manifest_version is set to 3 (required by Chrome Web Store).',
    });
  } else {
    checks.push({
      id: 'mv3-version',
      label: 'Manifest V3 Standard',
      severity: 'error',
      detail: `Found manifest_version ${String(manifest.manifest_version ?? 'undefined')}. Chrome Web Store requires Manifest V3.`,
      autoFixable: true,
    });
  }

  const name = typeof manifest.name === 'string' ? manifest.name.trim() : '';
  if (!name) {
    checks.push({
      id: 'ext-name',
      label: 'Extension Name',
      severity: 'error',
      detail: 'manifest.name is required.',
      autoFixable: true,
    });
  } else if (name.length > 75) {
    checks.push({
      id: 'ext-name',
      label: 'Extension Name',
      severity: 'warning',
      detail: `Name is ${name.length} characters (Chrome Web Store max is 75 characters).`,
      autoFixable: true,
    });
  } else {
    checks.push({
      id: 'ext-name',
      label: 'Extension Name',
      severity: 'pass',
      detail: `"${name}" (${name.length}/75 chars).`,
    });
  }

  const version = typeof manifest.version === 'string' ? manifest.version.trim() : '';
  const validSemver = /^\d{1,5}(\.\d{1,5}){0,3}$/.test(version);
  if (!validSemver) {
    checks.push({
      id: 'ext-version',
      label: 'Version Format',
      severity: 'error',
      detail: `Invalid version "${version || 'missing'}". Must be 1–4 dot-separated integers (e.g. 1.0.0).`,
      autoFixable: true,
    });
  } else {
    checks.push({
      id: 'ext-version',
      label: 'Version Format',
      severity: 'pass',
      detail: `v${version} matches Chrome version rules.`,
    });
  }

  const description = typeof manifest.description === 'string' ? manifest.description.trim() : '';
  if (!description) {
    checks.push({
      id: 'ext-desc',
      label: 'Store Description',
      severity: 'warning',
      detail: 'manifest.description is empty. Recommended for Chrome Web Store listing.',
      autoFixable: true,
    });
  } else if (description.length > 132) {
    checks.push({
      id: 'ext-desc',
      label: 'Store Description',
      severity: 'warning',
      detail: `Description is ${description.length} chars (CWS manifest limit is 132 chars).`,
      autoFixable: true,
    });
  } else {
    checks.push({
      id: 'ext-desc',
      label: 'Store Description',
      severity: 'pass',
      detail: `${description.length}/132 characters.`,
    });
  }

  // Check icons
  const iconPaths = Object.values(manifest.icons ?? {}).filter(Boolean);
  const fileSet = new Set(files.map((f) => f.path));
  const missingIcons = iconPaths.filter((p) => !fileSet.has(p.replace(/^\//, '')));
  if (iconPaths.length === 0 || !manifest.icons?.['128']) {
    checks.push({
      id: 'ext-icons',
      label: '128x128 Store Icon',
      severity: 'warning',
      detail: 'A 128x128 PNG icon in manifest.icons is required for Chrome Web Store publishing.',
      autoFixable: true,
    });
  } else if (missingIcons.length > 0) {
    checks.push({
      id: 'ext-icons',
      label: 'Icon Asset Integrity',
      severity: 'error',
      detail: `Referenced icon file(s) missing from package: ${missingIcons.join(', ')}`,
      autoFixable: true,
    });
  } else {
    checks.push({
      id: 'ext-icons',
      label: 'Extension Icons',
      severity: 'pass',
      detail: `${iconPaths.length} icon asset(s) verified in bundle.`,
    });
  }

  // Deprecated MV2 keys
  const hasLegacyKeys = Boolean(
    manifest.browser_action ||
      manifest.page_action ||
      manifest.background?.scripts ||
      manifest.background?.persistent !== undefined
  );
  if (hasLegacyKeys) {
    checks.push({
      id: 'legacy-keys',
      label: 'MV2 Legacy Keys',
      severity: 'error',
      detail: 'Found deprecated MV2 keys (browser_action, page_action, or background.scripts).',
      autoFixable: true,
    });
  } else {
    checks.push({
      id: 'legacy-keys',
      label: 'Service Worker & Action API',
      severity: 'pass',
      detail: 'No deprecated Manifest V2 keys detected.',
    });
  }

  return checks;
}

export async function autoMigrateToMv3(files: ExtensionFile[]): Promise<ExtensionFile[]> {
  const nextFiles = [...files];
  const { manifest } = getManifestFromFiles(nextFiles);

  const updated: ManifestV3 = manifest
    ? { ...manifest }
    : {
        manifest_version: 3,
        name: 'Chrome Extension',
        version: '1.0.0',
        description: 'Packaged with ChromePush.',
      };

  updated.manifest_version = 3;
  if (!updated.name || typeof updated.name !== 'string') {
    updated.name = 'Chrome Extension';
  }
  updated.name = updated.name.trim().slice(0, 75);

  if (!updated.version || !/^\d{1,5}(\.\d{1,5}){0,3}$/.test(updated.version.trim())) {
    updated.version = '1.0.0';
  }

  if (!updated.description || typeof updated.description !== 'string') {
    updated.description = `${updated.name} Chrome extension.`;
  }
  updated.description = updated.description.trim().slice(0, 132);

  if (updated.browser_action) {
    updated.action = updated.action ?? (updated.browser_action as ManifestV3['action']);
    delete updated.browser_action;
  }
  if (updated.page_action) {
    updated.action = updated.action ?? (updated.page_action as ManifestV3['action']);
    delete updated.page_action;
  }

  if (updated.background) {
    const bg = { ...updated.background };
    if (bg.scripts && bg.scripts.length > 0 && !bg.service_worker) {
      bg.service_worker = bg.scripts[0];
    }
    delete bg.scripts;
    delete bg.persistent;
    updated.background = bg;
  }

  // Ensure icons exist
  const fileMap = new Map(nextFiles.map((f) => [f.path, f]));
  const desiredIcons: Record<string, string> = {
    '16': 'icons/icon16.png',
    '48': 'icons/icon48.png',
    '128': 'icons/icon128.png',
  };

  const currentIcons = updated.icons ?? {};
  const needsIcons =
    !currentIcons['128'] ||
    Object.values(currentIcons).some((p) => !fileMap.has(p.replace(/^\//, '')));

  if (needsIcons) {
    updated.icons = { ...desiredIcons, ...currentIcons };
    for (const [sizeStr, iconPath] of Object.entries(updated.icons)) {
      const cleanPath = iconPath.replace(/^\//, '');
      if (!fileMap.has(cleanPath)) {
        const px = Number(sizeStr) || 128;
        const bytes = await generatePngIcon(px, updated.name, '#2563EB');
        fileMap.set(cleanPath, makeBinaryFile(cleanPath, bytes, 'image/png'));
      }
    }
  }

  fileMap.set('manifest.json', makeTextFile('manifest.json', JSON.stringify(updated, null, 2) + '\n'));

  return Array.from(fileMap.values()).sort((a, b) => a.path.localeCompare(b.path));
}

export async function buildExtensionZip(files: ExtensionFile[]): Promise<{
  blob: Blob;
  base64: string;
  sizeBytes: number;
}> {
  const zip = new JSZip();
  for (const file of files) {
    zip.file(file.path, file.content);
  }
  const uint8 = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  const blob = new Blob([uint8.slice()], { type: 'application/zip' });
  const base64 = uint8ToBase64(uint8);
  return {
    blob,
    base64,
    sizeBytes: uint8.byteLength,
  };
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}
