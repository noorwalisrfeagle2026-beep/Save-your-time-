import {
  Archive,
  Clock,
  Terminal,
  UploadCloud,
  PackageCheck,
} from 'lucide-react';
import type { WorkspaceTab } from '../types/extension';
import { formatBytes } from '../utils/extensionBuilder';

interface SidebarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  bundleName: string;
  bundleVersion: string;
  fileCount: number;
  totalBytes: number;
  errorCount: number;
  warningCount: number;
  releaseCount: number;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  bundleName,
  bundleVersion,
  fileCount,
  totalBytes,
  errorCount,
  warningCount,
  releaseCount,
}: SidebarProps) {
  const navItems: Array<{
    id: WorkspaceTab;
    label: string;
    icon: typeof Archive;
    meta?: string;
  }> = [
    { id: 'package', label: 'Package & Validate', icon: Archive },
    { id: 'publish', label: 'Auto-Upload to Chrome', icon: UploadCloud },
    { id: 'automation', label: 'CI/CD Automation', icon: Terminal },
    {
      id: 'releases',
      label: 'Release History',
      icon: Clock,
      meta: releaseCount > 0 ? String(releaseCount) : undefined,
    },
  ];

  const complianceText =
    fileCount === 0
      ? 'No package loaded'
      : errorCount > 0
        ? `${errorCount} error${errorCount === 1 ? '' : 's'}`
        : warningCount > 0
          ? `${warningCount} warning${warningCount === 1 ? '' : 's'}`
          : 'MV3 Ready';

  const complianceColor =
    fileCount === 0
      ? 'text-slate-500'
      : errorCount > 0
        ? 'text-red-600'
        : warningCount > 0
          ? 'text-amber-700'
          : 'text-emerald-700';

  return (
    <aside className="w-64 shrink-0 bg-white border-r border-slate-200 flex flex-col justify-between min-h-screen">
      <div>
        <div className="h-14 px-5 flex items-center border-b border-slate-200">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            ChromePush
          </span>
        </div>

        <nav className="p-3 space-y-1" aria-label="Workspace sections">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.meta ? (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      isActive ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {item.meta}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-200 bg-slate-50/70">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-2">
          <PackageCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>Active Workspace Bundle</span>
        </div>

        <div className="text-sm font-semibold text-slate-900 truncate">
          {bundleName || 'Untitled Extension'}
        </div>

        <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 font-mono tabular-nums">
          <span>{bundleVersion ? `v${bundleVersion}` : 'v0.0.0'}</span>
          <span aria-hidden="true">·</span>
          <span>{fileCount} files</span>
          <span aria-hidden="true">·</span>
          <span>{formatBytes(totalBytes)}</span>
        </div>

        <div className={`mt-2 text-xs font-medium ${complianceColor}`}>
          {complianceText}
        </div>
      </div>
    </aside>
  );
}
