import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Menu, UploadCloud, X } from 'lucide-react';
import { AutomationWorkspace } from './components/AutomationWorkspace';
import { PackageWorkspace } from './components/PackageWorkspace';
import { PublishWorkspace } from './components/PublishWorkspace';
import { ReleasesWorkspace } from './components/ReleasesWorkspace';
import { Sidebar } from './components/Sidebar';
import type {
  CwsCredentials,
  ExtensionFile,
  ReleaseRecord,
  WebAppWrapperConfig,
  WorkspaceTab,
} from './types/extension';
import {
  autoMigrateToMv3,
  buildExtensionZip,
  createWebAppWrapperExtension,
  formatBytes,
  getManifestFromFiles,
  makeTextFile,
  parseUploadedFiles,
  parseUploadedZip,
  validateManifestV3,
} from './utils/extensionBuilder';

const RELEASES_STORAGE_KEY = 'chromepush_release_records_v1';

const TAB_TITLES: Record<WorkspaceTab, string> = {
  package: 'Package & Validate',
  publish: 'Auto-Upload to Chrome',
  automation: 'CI/CD Automation',
  releases: 'Release History',
};

function loadInitialReleases(): ReleaseRecord[] {
  try {
    const raw = localStorage.getItem(RELEASES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('package');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [wrapperConfig, setWrapperConfig] = useState<WebAppWrapperConfig>(() => ({
    name: 'My Chrome Web App',
    version: '1.0.0',
    description: 'Launch and use this web workspace directly from Chrome.',
    targetUrl:
      typeof window !== 'undefined' && window.location.origin.startsWith('http')
        ? window.location.origin
        : 'https://example.com',
    displayMode: 'sidepanel',
    accentColor: '#2563EB',
    includeTabPermission: true,
  }));

  const [files, setFiles] = useState<ExtensionFile[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [notice, setNotice] = useState<{ type: 'info' | 'error'; text: string } | null>(
    null
  );

  const [credentials, setCredentials] = useState<CwsCredentials>({
    authMode: 'oauth2',
    clientId: '',
    clientSecret: '',
    refreshToken: '',
    accessToken: '',
    itemId: '',
    publishTarget: 'default',
    deployPercentage: 100,
    autoPublish: true,
  });

  const [releases, setReleases] = useState<ReleaseRecord[]>(loadInitialReleases);

  const showNotice = useCallback((type: 'info' | 'error', text: string) => {
    setNotice({ type, text });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(RELEASES_STORAGE_KEY, JSON.stringify(releases));
    } catch {
      // Ignore storage quota errors
    }
  }, [releases]);

  const handleGenerateWrapper = useCallback(async () => {
    setIsGenerating(true);
    try {
      const built = await createWebAppWrapperExtension(wrapperConfig);
      setFiles(built);
      showNotice('info', `Generated Manifest V3 extension bundle (${built.length} files).`);
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Failed to build extension bundle.'
      );
    } finally {
      setIsGenerating(false);
    }
  }, [wrapperConfig, showNotice]);

  useEffect(() => {
    void (async () => {
      const initial = await createWebAppWrapperExtension(wrapperConfig);
      setFiles(initial);
    })();
    // Only build initial workspace bundle on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checks = useMemo(() => validateManifestV3(files), [files]);
  const { manifest } = useMemo(() => getManifestFromFiles(files), [files]);

  const errorCount = checks.filter((c) => c.severity === 'error').length;
  const warningCount = checks.filter((c) => c.severity === 'warning').length;
  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);

  async function handleUploadZip(file: File) {
    try {
      const extracted = await parseUploadedZip(file);
      if (extracted.length === 0) {
        showNotice('error', 'The selected .zip archive contained no files.');
        return;
      }
      setFiles(extracted);
      showNotice('info', `Imported ${extracted.length} files from ${file.name}.`);
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Could not read .zip archive.'
      );
    }
  }

  async function handleUploadFolder(fileList: FileList) {
    try {
      const imported = await parseUploadedFiles(fileList);
      if (imported.length === 0) {
        showNotice('error', 'No readable files found in the selection.');
        return;
      }
      setFiles(imported);
      showNotice('info', `Imported ${imported.length} files from folder.`);
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Failed to import files.'
      );
    }
  }

  function handleUpdateFileContent(path: string, content: string) {
    setFiles((prev) =>
      prev.map((f) => (f.path === path ? makeTextFile(path, content) : f))
    );
  }

  async function handleAutoFixMv3() {
    const migrated = await autoMigrateToMv3(files);
    setFiles(migrated);
    showNotice('info', 'Applied Manifest V3 fixes and verified extension icons.');
  }

  async function handleDownloadZip() {
    if (files.length === 0) return;
    const { blob, sizeBytes } = await buildExtensionZip(files);
    const slug = (manifest?.name || 'chrome-extension')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const version = manifest?.version || '1.0.0';
    const filename = `${slug || 'extension'}-v${version}.zip`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);

    setReleases((prev) => [
      {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        name: manifest?.name || 'Untitled Extension',
        version,
        itemId: credentials.itemId.trim() || 'local-zip',
        action: 'packaged',
        zipSizeBytes: sizeBytes,
        summary: `Downloaded ${filename} (${formatBytes(sizeBytes)})`,
      },
      ...prev,
    ]);

    showNotice('info', `Downloaded ${filename} (${formatBytes(sizeBytes)}).`);
  }

  function handleAddReleaseRecord(record: ReleaseRecord) {
    setReleases((prev) => [record, ...prev]);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <div className="hidden lg:block">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          bundleName={manifest?.name || wrapperConfig.name}
          bundleVersion={manifest?.version || wrapperConfig.version}
          fileCount={files.length}
          totalBytes={totalBytes}
          errorCount={errorCount}
          warningCount={warningCount}
          releaseCount={releases.length}
        />
      </div>

      {/* Mobile Drawer */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 bg-white">
            <Sidebar
              activeTab={activeTab}
              onSelectTab={(tab) => {
                setActiveTab(tab);
                setMobileNavOpen(false);
              }}
              bundleName={manifest?.name || wrapperConfig.name}
              bundleVersion={manifest?.version || wrapperConfig.version}
              fileCount={files.length}
              totalBytes={totalBytes}
              errorCount={errorCount}
              warningCount={warningCount}
              releaseCount={releases.length}
            />
          </div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 hidden sm:inline">ChromePush</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">
                {TAB_TITLES[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={files.length === 0}
              onClick={handleDownloadZip}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .zip</span>
            </button>

            {activeTab !== 'publish' ? (
              <button
                type="button"
                onClick={() => setActiveTab('publish')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Auto-Upload to Chrome</span>
              </button>
            ) : null}
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          {notice ? (
            <div
              className={`mb-6 px-4 py-3 rounded-lg border text-xs flex items-center justify-between gap-3 ${
                notice.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-white border-slate-200 text-slate-700'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss notice"
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : null}

          {activeTab === 'package' ? (
            <PackageWorkspace
              files={files}
              checks={checks}
              wrapperConfig={wrapperConfig}
              isGenerating={isGenerating}
              onUpdateWrapperConfig={setWrapperConfig}
              onGenerateWrapper={handleGenerateWrapper}
              onUploadZip={handleUploadZip}
              onUploadFolder={handleUploadFolder}
              onUpdateFileContent={handleUpdateFileContent}
              onAutoFixMv3={handleAutoFixMv3}
              onDownloadZip={handleDownloadZip}
              onGoToPublish={() => setActiveTab('publish')}
            />
          ) : null}

          {activeTab === 'publish' ? (
            <PublishWorkspace
              files={files}
              checks={checks}
              credentials={credentials}
              onUpdateCredentials={setCredentials}
              onAddReleaseRecord={handleAddReleaseRecord}
            />
          ) : null}

          {activeTab === 'automation' ? (
            <AutomationWorkspace files={files} credentials={credentials} />
          ) : null}

          {activeTab === 'releases' ? (
            <ReleasesWorkspace
              records={releases}
              onClearHistory={() => setReleases([])}
              onGoToPackage={() => setActiveTab('package')}
            />
          ) : null}
        </main>
      </div>
    </div>
  );
}
