import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Loader2,
  Play,
  RefreshCw,
  Rocket,
  ShieldCheck,
} from 'lucide-react';
import type {
  CwsCredentials,
  ExtensionFile,
  PipelineStep,
  ReleaseRecord,
  ValidationCheck,
} from '../types/extension';
import {
  buildExtensionZip,
  formatBytes,
  getManifestFromFiles,
} from '../utils/extensionBuilder';

interface PublishWorkspaceProps {
  files: ExtensionFile[];
  checks: ValidationCheck[];
  credentials: CwsCredentials;
  onUpdateCredentials: (next: CwsCredentials) => void;
  onAddReleaseRecord: (record: ReleaseRecord) => void;
}

const INITIAL_STEPS: PipelineStep[] = [
  { id: 'zip', label: 'Build compressed Manifest V3 .zip archive', status: 'idle' },
  { id: 'auth', label: 'Authenticate with Google OAuth2', status: 'idle' },
  { id: 'upload', label: 'Upload package to Chrome Web Store API v1.1', status: 'idle' },
  { id: 'publish', label: 'Submit item for publication', status: 'idle' },
];

export function PublishWorkspace({
  files,
  checks,
  credentials,
  onUpdateCredentials,
  onAddReleaseRecord,
}: PublishWorkspaceProps) {
  const [steps, setSteps] = useState<PipelineStep[]>(INITIAL_STEPS);
  const [isRunning, setIsRunning] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [apiOutput, setApiOutput] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  const { manifest } = getManifestFromFiles(files);
  const errorCount = checks.filter((c) => c.severity === 'error').length;
  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);

  const hasAuth =
    credentials.authMode === 'token'
      ? credentials.accessToken.trim().length > 0
      : credentials.clientId.trim().length > 0 &&
        credentials.clientSecret.trim().length > 0 &&
        credentials.refreshToken.trim().length > 0;

  const canRunUpload = files.length > 0 && errorCount === 0 && hasAuth && !isRunning;

  function updateStep(id: string, patch: Partial<PipelineStep>) {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  async function resolveAccessToken(): Promise<string> {
    if (credentials.authMode === 'token') {
      return credentials.accessToken.trim();
    }

    const res = await fetch('/api/cws/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: credentials.clientId.trim(),
        clientSecret: credentials.clientSecret.trim(),
        refreshToken: credentials.refreshToken.trim(),
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.access_token) {
      throw new Error(
        data.error_description || data.error || 'OAuth2 token exchange failed.'
      );
    }
    return String(data.access_token);
  }

  async function runAutoUploadPipeline() {
    setIsRunning(true);
    setErrorMessage(null);
    setApiOutput('');
    setSteps(INITIAL_STEPS.map((s) => ({ ...s, status: 'idle', detail: undefined })));

    const extName = manifest?.name ?? 'Untitled Extension';
    const extVersion = manifest?.version ?? '0.0.0';
    let zipSizeBytes = 0;

    try {
      // 1. Build ZIP
      updateStep('zip', { status: 'running' });
      const { base64, sizeBytes } = await buildExtensionZip(files);
      zipSizeBytes = sizeBytes;
      updateStep('zip', {
        status: 'success',
        detail: `Archive ready (${formatBytes(sizeBytes)})`,
      });

      // 2. OAuth2 Token
      updateStep('auth', { status: 'running' });
      const token = await resolveAccessToken();
      updateStep('auth', {
        status: 'success',
        detail:
          credentials.authMode === 'oauth2'
            ? 'Access token obtained from refresh token'
            : 'Using provided OAuth2 bearer token',
      });

      // 3. Upload ZIP to Chrome Web Store
      updateStep('upload', { status: 'running' });
      const uploadRes = await fetch('/api/cws/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessToken: token,
          itemId: credentials.itemId.trim(),
          zipBase64: base64,
        }),
      });
      const uploadData = await uploadRes.json();

      if (!uploadRes.ok || uploadData.uploadState === 'FAILURE') {
        const errText = JSON.stringify(uploadData, null, 2);
        setApiOutput(errText);
        updateStep('upload', {
          status: 'error',
          detail: uploadData.error?.message || uploadData.uploadState || `HTTP ${uploadRes.status}`,
        });
        throw new Error(
          uploadData.error?.message ||
            uploadData.itemError?.[0]?.error_detail ||
            `Chrome Web Store upload failed (HTTP ${uploadRes.status})`
        );
      }

      const resolvedItemId = String(uploadData.id || credentials.itemId.trim());
      if (resolvedItemId && resolvedItemId !== credentials.itemId.trim()) {
        onUpdateCredentials({ ...credentials, itemId: resolvedItemId });
      }

      updateStep('upload', {
        status: 'success',
        detail: `Uploaded draft (${uploadData.uploadState ?? 'SUCCESS'}) · ID ${resolvedItemId}`,
      });

      // 4. Optional Auto-Publish
      let finalAction: ReleaseRecord['action'] = 'uploaded';
      let combinedOutput: Record<string, unknown> = { upload: uploadData };

      if (credentials.autoPublish) {
        updateStep('publish', { status: 'running' });
        const pubRes = await fetch('/api/cws/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            accessToken: token,
            itemId: resolvedItemId,
            publishTarget: credentials.publishTarget,
            deployPercentage: credentials.deployPercentage,
          }),
        });
        const pubData = await pubRes.json();
        combinedOutput = { upload: uploadData, publish: pubData };

        if (!pubRes.ok) {
          setApiOutput(JSON.stringify(combinedOutput, null, 2));
          updateStep('publish', {
            status: 'error',
            detail: pubData.error?.message || `HTTP ${pubRes.status}`,
          });
          throw new Error(
            pubData.error?.message || `Chrome Web Store publish failed (HTTP ${pubRes.status})`
          );
        }

        finalAction = 'published';
        updateStep('publish', {
          status: 'success',
          detail: `Published to ${credentials.publishTarget} (${credentials.deployPercentage}% rollout)`,
        });
      } else {
        updateStep('publish', {
          status: 'success',
          detail: 'Skipped (Draft upload only)',
        });
      }

      const formattedJson = JSON.stringify(combinedOutput, null, 2);
      setApiOutput(formattedJson);

      onAddReleaseRecord({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        name: extName,
        version: extVersion,
        itemId: resolvedItemId || 'new-item',
        action: finalAction,
        zipSizeBytes,
        summary:
          finalAction === 'published'
            ? `Uploaded and published to ${credentials.publishTarget}`
            : 'Uploaded draft package to Chrome Web Store',
        responseJson: formattedJson,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Auto-upload pipeline failed';
      setErrorMessage(msg);
      onAddReleaseRecord({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        name: extName,
        version: extVersion,
        itemId: credentials.itemId.trim() || 'unassigned',
        action: 'failed',
        zipSizeBytes,
        summary: msg,
        responseJson: apiOutput || undefined,
      });
    } finally {
      setIsRunning(false);
    }
  }

  async function handleCheckStoreStatus() {
    if (!credentials.itemId.trim() || !hasAuth) return;
    setIsCheckingStatus(true);
    setErrorMessage(null);
    try {
      const token = await resolveAccessToken();
      const res = await fetch('/api/cws/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessToken: token,
          itemId: credentials.itemId.trim(),
        }),
      });
      const data = await res.json();
      setApiOutput(JSON.stringify(data, null, 2));
      if (!res.ok) {
        setErrorMessage(data.error?.message || `Status request returned HTTP ${res.status}`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to fetch item status');
    } finally {
      setIsCheckingStatus(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Preflight Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              01. Chrome Web Store Preflight Gate
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Connect your Chrome Web Store API v1.1 credentials to upload and publish automatically.
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-600">
            <span>{manifest?.name ?? 'No bundle'}</span>
            <span aria-hidden="true">·</span>
            <span>v{manifest?.version ?? '0.0.0'}</span>
            <span aria-hidden="true">·</span>
            <span>{formatBytes(totalBytes)} raw</span>
            <span aria-hidden="true">·</span>
            <span className={errorCount > 0 ? 'text-red-600 font-semibold' : 'text-emerald-700 font-semibold'}>
              {errorCount > 0 ? `${errorCount} blocking error(s)` : 'Manifest V3 verified'}
            </span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Credentials Form */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-slate-600" />
              <h2 className="text-base font-semibold text-slate-900">
                02. Google OAuth2 & Store Target
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() =>
                  onUpdateCredentials({ ...credentials, authMode: 'oauth2' })
                }
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  credentials.authMode === 'oauth2'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                OAuth2 Refresh Flow
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateCredentials({ ...credentials, authMode: 'token' })
                }
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  credentials.authMode === 'token'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Bearer Access Token
              </button>
            </div>
          </div>

          <div className="p-6 space-y-5">
            {credentials.authMode === 'oauth2' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    OAuth2 Client ID
                  </label>
                  <input
                    type="text"
                    value={credentials.clientId}
                    onChange={(e) =>
                      onUpdateCredentials({ ...credentials, clientId: e.target.value })
                    }
                    placeholder="1234567890-abcdef.apps.googleusercontent.com"
                    className="w-full h-10 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    OAuth2 Client Secret
                  </label>
                  <input
                    type="password"
                    value={credentials.clientSecret}
                    onChange={(e) =>
                      onUpdateCredentials({ ...credentials, clientSecret: e.target.value })
                    }
                    placeholder="GOCSPX-..."
                    className="w-full h-10 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    OAuth2 Refresh Token
                  </label>
                  <input
                    type="password"
                    value={credentials.refreshToken}
                    onChange={(e) =>
                      onUpdateCredentials({ ...credentials, refreshToken: e.target.value })
                    }
                    placeholder="1//04..."
                    className="w-full h-10 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  OAuth2 Access Token (scope: https://www.googleapis.com/auth/chromewebstore)
                </label>
                <input
                  type="password"
                  value={credentials.accessToken}
                  onChange={(e) =>
                    onUpdateCredentials({ ...credentials, accessToken: e.target.value })
                  }
                  placeholder="ya29.a0..."
                  className="w-full h-10 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Extension Item ID (leave blank to create a new draft item)
                </label>
                <input
                  type="text"
                  value={credentials.itemId}
                  onChange={(e) =>
                    onUpdateCredentials({ ...credentials, itemId: e.target.value })
                  }
                  placeholder="32-char ID e.g. abcdefghijklmnopqrstuvwxyzabcdef"
                  className="w-full h-10 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Publish Target
                </label>
                <select
                  value={credentials.publishTarget}
                  onChange={(e) =>
                    onUpdateCredentials({
                      ...credentials,
                      publishTarget: e.target.value as 'default' | 'trustedTesters',
                    })
                  }
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="default">Public Store</option>
                  <option value="trustedTesters">Trusted Testers</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <span>Staged Rollout Percentage</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {credentials.deployPercentage}%
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={credentials.deployPercentage}
                  onChange={(e) =>
                    onUpdateCredentials({
                      ...credentials,
                      deployPercentage: Number(e.target.value),
                    })
                  }
                  className="w-full accent-blue-600"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer pt-2 md:pt-4">
                <input
                  type="checkbox"
                  checked={credentials.autoPublish}
                  onChange={(e) =>
                    onUpdateCredentials({
                      ...credentials,
                      autoPublish: e.target.checked,
                    })
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>Auto-publish immediately after upload</span>
              </label>
            </div>

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowGuide((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {showGuide ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
                <span>How to get Chrome Web Store API credentials</span>
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={!credentials.itemId.trim() || !hasAuth || isCheckingStatus}
                  onClick={handleCheckStoreStatus}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingStatus ? 'animate-spin' : ''}`} />
                  <span>Check Store Status</span>
                </button>

                <button
                  type="button"
                  disabled={!canRunUpload}
                  onClick={runAutoUploadPipeline}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isRunning ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Rocket className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isRunning
                      ? 'Uploading to Chrome...'
                      : credentials.autoPublish
                        ? 'Upload & Publish Automatically'
                        : 'Upload Draft Automatically'}
                  </span>
                </button>
              </div>
            </div>

            {showGuide ? (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 space-y-2 leading-relaxed">
                <p className="font-semibold text-slate-900">
                  One-time Google Cloud & Chrome Web Store API setup:
                </p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>
                    Enable the <strong>Chrome Web Store API</strong> in Google Cloud Console and create an OAuth 2.0 Web Application client.
                  </li>
                  <li>
                    Authorize the scope <code className="font-mono text-slate-800">https://www.googleapis.com/auth/chromewebstore</code> using your Chrome Web Store Developer publisher Google account to obtain a refresh token or bearer access token.
                  </li>
                  <li>
                    Leave Extension Item ID empty to create a brand-new item, or paste your existing 32-character ID from the Chrome Web Store Developer Dashboard to push an automated update.
                  </li>
                </ol>
                <p className="text-slate-500">
                  Credentials stay in your active browser session only and are sent directly to Google OAuth2 / Chrome Web Store endpoints via this server proxy.
                </p>
              </div>
            ) : null}
          </div>
        </section>

        {/* Execution Pipeline & Live Response */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Play className="w-4 h-4 text-slate-600" />
              <h2 className="text-base font-semibold text-slate-900">
                03. Upload Execution Pipeline
              </h2>
            </div>
            <span className="text-xs font-medium text-slate-500 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>API v1.1</span>
            </span>
          </div>

          <ul className="divide-y divide-slate-200">
            {steps.map((step, idx) => {
              return (
                <li key={step.id} className="px-5 py-3.5 flex items-start gap-3">
                  <div className="mt-0.5 shrink-0">
                    {step.status === 'running' ? (
                      <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                    ) : step.status === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : step.status === 'error' ? (
                      <AlertCircle className="w-4 h-4 text-red-600" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-slate-300 text-[10px] font-mono tabular-nums flex items-center justify-center text-slate-500">
                        {idx + 1}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900">
                      {step.label}
                    </div>
                    {step.detail ? (
                      <p
                        className={`text-xs mt-0.5 ${
                          step.status === 'error' ? 'text-red-600' : 'text-slate-500'
                        }`}
                      >
                        {step.detail}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>

          {errorMessage ? (
            <div className="mx-5 my-4 p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <div className="px-5 py-4 bg-slate-50 border-t border-slate-200">
            <div className="text-xs font-medium text-slate-700 mb-2">
              Chrome Web Store API Response
            </div>
            <pre className="p-3 bg-white border border-slate-200 rounded-lg text-[11px] font-mono text-slate-700 overflow-x-auto max-h-56">
              {apiOutput || 'No API request executed yet. Supply credentials and run the pipeline to inspect live Chrome Web Store responses.'}
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
}
