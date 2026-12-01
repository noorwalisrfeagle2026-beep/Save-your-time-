import { useState } from 'react';
import { Check, Copy, Download, Terminal } from 'lucide-react';
import type { CwsCredentials, ExtensionFile } from '../types/extension';
import {
  generateGithubWorkflow,
  generateLocalChromeCommands,
  generateNodeUploadScript,
} from '../utils/automationTemplates';
import { getManifestFromFiles } from '../utils/extensionBuilder';

interface AutomationWorkspaceProps {
  files: ExtensionFile[];
  credentials: CwsCredentials;
}

export function AutomationWorkspace({
  files,
  credentials,
}: AutomationWorkspaceProps) {
  const [activeSnippet, setActiveSnippet] = useState<'github' | 'node' | 'chrome'>('github');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const { manifest } = getManifestFromFiles(files);
  const extName = manifest?.name || 'chrome-extension';

  const workflowYaml = generateGithubWorkflow(extName, credentials);
  const nodeScript = generateNodeUploadScript(credentials);
  const localCmds = generateLocalChromeCommands(extName);

  function handleCopy(key: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  }

  function handleDownload(filename: string, content: string) {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              01. Automated Chrome Upload Pipelines
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Generated directly from your current manifest ({extName}) and publish configuration.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveSnippet('github')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeSnippet === 'github'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              GitHub Actions
            </button>
            <button
              type="button"
              onClick={() => setActiveSnippet('node')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeSnippet === 'node'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Node.js Uploader
            </button>
            <button
              type="button"
              onClick={() => setActiveSnippet('chrome')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeSnippet === 'chrome'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Local Chrome CLI
            </button>
          </div>
        </div>

        {activeSnippet === 'github' ? (
          <div>
            <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
              <span className="text-xs font-mono text-slate-600">
                .github/workflows/chrome-webstore-upload.yml
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy('github', workflowYaml)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'github' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'github' ? 'Copied' : 'Copy YAML'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload('chrome-webstore-upload.yml', workflowYaml)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>
            <pre className="p-6 text-xs font-mono text-slate-800 bg-white overflow-x-auto leading-relaxed">
              {workflowYaml}
            </pre>
          </div>
        ) : null}

        {activeSnippet === 'node' ? (
          <div>
            <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
              <span className="text-xs font-mono text-slate-600">
                scripts/chrome-upload.mjs (Node 22+ zero-dependency)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy('node', nodeScript)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'node' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'node' ? 'Copied' : 'Copy Script'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload('chrome-upload.mjs', nodeScript)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>
            <pre className="p-6 text-xs font-mono text-slate-800 bg-white overflow-x-auto leading-relaxed">
              {nodeScript}
            </pre>
          </div>
        ) : null}

        {activeSnippet === 'chrome' ? (
          <div className="p-6 space-y-5">
            <p className="text-sm text-slate-600">
              Unzip your downloaded bundle and load it directly into Google Chrome without waiting for store review:
            </p>

            <div className="space-y-4">
              {(
                [
                  ['mac', 'macOS Terminal', localCmds.mac],
                  ['linux', 'Linux Shell', localCmds.linux],
                  ['windows', 'Windows Command Prompt', localCmds.windows],
                ] as const
              ).map(([key, label, cmd]) => (
                <div key={key} className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700 flex items-center gap-2">
                      <Terminal className="w-3.5 h-3.5 text-slate-500" />
                      <span>{label}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(key, cmd)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                    >
                      {copiedKey === key ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedKey === key ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <pre className="p-3.5 text-xs font-mono text-slate-800 bg-white overflow-x-auto">
                    {cmd}
                  </pre>
                </div>
              ))}
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 leading-relaxed">
              Or open <code className="font-mono text-slate-900">chrome://extensions</code> in Chrome, enable <strong>Developer mode</strong> in the top-right corner, and click <strong>Load unpacked</strong> to select the unzipped extension directory.
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
