import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCode2,
  FolderUp,
  Globe,
  Image as ImageIcon,
  RefreshCw,
  Upload,
  Wrench,
} from 'lucide-react';
import type {
  ExtensionFile,
  ValidationCheck,
  WebAppWrapperConfig,
} from '../types/extension';
import {
  formatBytes,
  getManifestFromFiles,
} from '../utils/extensionBuilder';

interface PackageWorkspaceProps {
  files: ExtensionFile[];
  checks: ValidationCheck[];
  wrapperConfig: WebAppWrapperConfig;
  isGenerating: boolean;
  onUpdateWrapperConfig: (next: WebAppWrapperConfig) => void;
  onGenerateWrapper: () => Promise<void>;
  onUploadZip: (file: File) => Promise<void>;
  onUploadFolder: (files: FileList) => Promise<void>;
  onUpdateFileContent: (path: string, content: string) => void;
  onAutoFixMv3: () => Promise<void>;
  onDownloadZip: () => Promise<void>;
  onGoToPublish: () => void;
}

export function PackageWorkspace({
  files,
  checks,
  wrapperConfig,
  isGenerating,
  onUpdateWrapperConfig,
  onGenerateWrapper,
  onUploadZip,
  onUploadFolder,
  onUpdateFileContent,
  onAutoFixMv3,
  onDownloadZip,
  onGoToPublish,
}: PackageWorkspaceProps) {
  const [sourceMode, setSourceMode] = useState<'url' | 'upload'>('url');
  const [selectedPath, setSelectedPath] = useState<string>('manifest.json');
  const [fileFilter, setFileFilter] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);

  const zipInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const { manifest } = useMemo(() => getManifestFromFiles(files), [files]);

  const filteredFiles = useMemo(() => {
    const q = fileFilter.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.path.toLowerCase().includes(q));
  }, [files, fileFilter]);

  const activeFile = useMemo(() => {
    return files.find((f) => f.path === selectedPath) ?? files[0] ?? null;
  }, [files, selectedPath]);

  const activePreviewUrl = useMemo(() => {
    if (!activeFile || !activeFile.isBinary || !activeFile.mimeType.startsWith('image/')) {
      return null;
    }
    if (activeFile.content instanceof Uint8Array) {
      const blob = new Blob([activeFile.content.slice()], { type: activeFile.mimeType });
      return URL.createObjectURL(blob);
    }
    return null;
  }, [activeFile]);

  const hasAutoFixable = checks.some((c) => c.severity !== 'pass' && c.autoFixable);
  const errorCount = checks.filter((c) => c.severity === 'error').length;

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files;
    if (!dropped || dropped.length === 0) return;

    if (dropped.length === 1 && dropped[0].name.toLowerCase().endsWith('.zip')) {
      await onUploadZip(dropped[0]);
      setSelectedPath('manifest.json');
      return;
    }

    await onUploadFolder(dropped);
    setSelectedPath('manifest.json');
  }

  return (
    <div className="space-y-8">
      {/* Source Selection & Builder Section */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              01. Source Package Configuration
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Convert any live web application URL into a Manifest V3 Chrome extension or import an existing folder or .zip archive.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setSourceMode('url')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                sourceMode === 'url'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Web App to Extension
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('upload')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                sourceMode === 'upload'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Import Folder / .zip
            </button>
          </div>
        </div>

        {sourceMode === 'url' ? (
          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Extension Name
                </label>
                <input
                  type="text"
                  maxLength={75}
                  value={wrapperConfig.name}
                  onChange={(e) =>
                    onUpdateWrapperConfig({ ...wrapperConfig, name: e.target.value })
                  }
                  placeholder="My Web App"
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Version (Semver)
                </label>
                <input
                  type="text"
                  value={wrapperConfig.version}
                  onChange={(e) =>
                    onUpdateWrapperConfig({ ...wrapperConfig, version: e.target.value })
                  }
                  placeholder="1.0.0"
                  className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Chrome Surface Mode
                </label>
                <select
                  value={wrapperConfig.displayMode}
                  onChange={(e) =>
                    onUpdateWrapperConfig({
                      ...wrapperConfig,
                      displayMode: e.target.value as WebAppWrapperConfig['displayMode'],
                    })
                  }
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                >
                  <option value="sidepanel">Chrome Side Panel</option>
                  <option value="popup">Toolbar Popup (420x580)</option>
                  <option value="newtab">New Tab Override</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Web App URL
                </label>
                <div className="relative">
                  <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="url"
                    value={wrapperConfig.targetUrl}
                    onChange={(e) =>
                      onUpdateWrapperConfig({ ...wrapperConfig, targetUrl: e.target.value })
                    }
                    placeholder="https://your-app.run.app"
                    className="w-full h-10 pl-9 pr-3 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Generated Icon Accent
                </label>
                <div className="flex items-center gap-2.5 h-10">
                  <input
                    type="color"
                    value={wrapperConfig.accentColor}
                    onChange={(e) =>
                      onUpdateWrapperConfig({ ...wrapperConfig, accentColor: e.target.value })
                    }
                    className="w-10 h-10 p-1 bg-white border border-slate-300 rounded-lg cursor-pointer"
                  />
                  <span className="font-mono text-xs text-slate-600 uppercase">
                    {wrapperConfig.accentColor}
                  </span>
                </div>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Short Description (max 132 chars)
                </label>
                <input
                  type="text"
                  maxLength={132}
                  value={wrapperConfig.description}
                  onChange={(e) =>
                    onUpdateWrapperConfig({ ...wrapperConfig, description: e.target.value })
                  }
                  placeholder="Instant access to your web workspace directly inside Google Chrome."
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>
            </div>

            <div className="mt-5 pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wrapperConfig.includeTabPermission}
                  onChange={(e) =>
                    onUpdateWrapperConfig({
                      ...wrapperConfig,
                      includeTabPermission: e.target.checked,
                    })
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>Include "tabs" permission for one-click Open in Full Tab button</span>
              </label>

              <button
                type="button"
                disabled={isGenerating}
                onClick={onGenerateWrapper}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} />
                <span>{isGenerating ? 'Building Bundle...' : 'Build Manifest V3 Bundle'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
                isDragging
                  ? 'border-blue-600 bg-blue-50/50'
                  : 'border-slate-300 bg-slate-50/50 hover:border-slate-400'
              }`}
            >
              <Upload className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-900">
                Drop an extension .zip archive or project files here
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Nested root folders are automatically flattened so manifest.json sits at the archive root.
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <input
                  ref={zipInputRef}
                  type="file"
                  accept=".zip,application/zip"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      await onUploadZip(file);
                      setSelectedPath('manifest.json');
                    }
                    e.target.value = '';
                  }}
                />
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  webkitdirectory=""
                  className="hidden"
                  onChange={async (e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      await onUploadFolder(e.target.files);
                      setSelectedPath('manifest.json');
                    }
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => zipInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="w-4 h-4 text-slate-600" />
                  <span>Select .zip Archive</span>
                </button>
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FolderUp className="w-4 h-4 text-slate-600" />
                  <span>Select Extension Folder</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Validation & File Inspector Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Manifest V3 Compliance Checks */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                02. Manifest V3 Validation
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {manifest
                  ? `${manifest.name ?? 'Extension'} · v${manifest.version ?? '0.0.0'}`
                  : 'No manifest loaded'}
              </p>
            </div>

            {hasAutoFixable ? (
              <button
                type="button"
                onClick={onAutoFixMv3}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Auto-Fix MV3</span>
              </button>
            ) : null}
          </div>

          {checks.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">
              Build or import a Chrome extension bundle to inspect Manifest V3 readiness.
            </div>
          ) : (
            <ul className="divide-y divide-slate-200">
              {checks.map((check) => {
                const Icon =
                  check.severity === 'pass'
                    ? CheckCircle2
                    : check.severity === 'warning'
                      ? AlertTriangle
                      : AlertCircle;
                const iconColor =
                  check.severity === 'pass'
                    ? 'text-emerald-600'
                    : check.severity === 'warning'
                      ? 'text-amber-600'
                      : 'text-red-600';
                const statusLabel =
                  check.severity === 'pass'
                    ? 'Passed'
                    : check.severity === 'warning'
                      ? 'Warning'
                      : 'Error';

                return (
                  <li key={check.id} className="px-5 py-3.5 flex items-start gap-3">
                    <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900">
                          {check.label}
                        </span>
                        <span className={`text-xs font-medium ${iconColor}`}>
                          {statusLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        {check.detail}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={files.length === 0}
              onClick={onDownloadZip}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .zip</span>
            </button>

            <button
              type="button"
              disabled={files.length === 0 || errorCount > 0}
              onClick={onGoToPublish}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Continue to Auto-Upload</span>
            </button>
          </div>
        </section>

        {/* Right: Bundle Contents & Live File Editor */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                03. Bundle Contents & Manifest Editor
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                {files.length} files · {formatBytes(files.reduce((sum, f) => sum + f.size, 0))} uncompressed
              </p>
            </div>

            <input
              type="search"
              value={fileFilter}
              onChange={(e) => setFileFilter(e.target.value)}
              placeholder="Filter files..."
              className="h-9 px-3 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white w-48"
            />
          </div>

          {files.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No files in workspace yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-slate-200">
              <div className="md:col-span-5 max-h-[420px] overflow-y-auto divide-y divide-slate-100">
                {filteredFiles.map((file) => {
                  const isSelected = activeFile?.path === file.path;
                  const Icon = file.isBinary ? ImageIcon : FileCode2;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedPath(file.path)}
                      className={`w-full h-10 px-4 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50 text-blue-900 font-medium'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                        <span className="text-xs font-mono truncate">{file.path}</span>
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                        {formatBytes(file.size)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="md:col-span-7 bg-slate-50/50 flex flex-col min-h-[340px]">
                {activeFile ? (
                  <>
                    <div className="px-4 py-2.5 border-b border-slate-200 bg-white flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-medium text-slate-800 truncate">
                        {activeFile.path}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                        {activeFile.mimeType} · {formatBytes(activeFile.size)}
                      </span>
                    </div>

                    {activeFile.isBinary ? (
                      <div className="flex-1 flex flex-col items-center justify-center p-6">
                        {activePreviewUrl ? (
                          <img
                            src={activePreviewUrl}
                            alt={activeFile.path}
                            referrerPolicy="no-referrer"
                            className="max-w-[160px] max-h-[160px] border border-slate-200 rounded-lg bg-white p-2 object-contain"
                          />
                        ) : (
                          <p className="text-xs text-slate-500">
                            Binary file ({formatBytes(activeFile.size)})
                          </p>
                        )}
                      </div>
                    ) : (
                      <textarea
                        value={typeof activeFile.content === 'string' ? activeFile.content : ''}
                        onChange={(e) => onUpdateFileContent(activeFile.path, e.target.value)}
                        spellCheck={false}
                        className="flex-1 w-full p-4 text-xs font-mono leading-relaxed text-slate-800 bg-transparent focus:outline-none resize-none min-h-[360px]"
                      />
                    )}
                  </>
                ) : null}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
