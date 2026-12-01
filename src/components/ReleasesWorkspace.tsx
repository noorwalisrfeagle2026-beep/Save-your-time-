import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Package,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { ReleaseRecord } from '../types/extension';
import { formatBytes } from '../utils/extensionBuilder';

interface ReleasesWorkspaceProps {
  records: ReleaseRecord[];
  onClearHistory: () => void;
  onGoToPackage: () => void;
}

export function ReleasesWorkspace({
  records,
  onClearHistory,
  onGoToPackage,
}: ReleasesWorkspaceProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReleaseRecord['action']>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return records.filter((rec) => {
      if (statusFilter !== 'all' && rec.action !== statusFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        rec.name.toLowerCase().includes(q) ||
        rec.version.toLowerCase().includes(q) ||
        rec.itemId.toLowerCase().includes(q) ||
        rec.summary.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, statusFilter]);

  const selectedRecord = useMemo(
    () => records.find((r) => r.id === selectedId) ?? null,
    [records, selectedId]
  );

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Release & Upload Log
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Every package build and Chrome Web Store API upload executed from this browser.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search releases..."
                className="h-9 pl-8 pr-3 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white w-48"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'packaged', 'uploaded', 'published', 'failed'] as const).map(
                (tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      statusFilter === tab
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab}
                  </button>
                )
              )}
            </div>

            {records.length > 0 ? (
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 border border-slate-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Log</span>
              </button>
            ) : null}
          </div>
        </div>

        {records.length === 0 ? (
          <div className="p-12 text-center">
            <UploadCloud className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-900">
              No packages or uploads recorded yet
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Download a Manifest V3 .zip package or execute a Chrome Web Store upload to start tracking release builds here.
            </p>
            <button
              type="button"
              onClick={onGoToPackage}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
            >
              <Package className="w-3.5 h-3.5" />
              <span>Go to Package & Validate</span>
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No release records match the active filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Extension</th>
                  <th className="py-2.5 px-4">Version</th>
                  <th className="py-2.5 px-4">Item ID</th>
                  <th className="py-2.5 px-4">Outcome</th>
                  <th className="py-2.5 px-4 text-right">Archive Size</th>
                  <th className="py-2.5 px-5 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filtered.map((rec) => {
                  const isSelected = selectedId === rec.id;
                  const OutcomeIcon =
                    rec.action === 'failed' ? AlertCircle : CheckCircle2;
                  const outcomeColor =
                    rec.action === 'failed'
                      ? 'text-red-600'
                      : rec.action === 'published'
                        ? 'text-emerald-700'
                        : 'text-blue-700';

                  return (
                    <tr
                      key={rec.id}
                      onClick={() => setSelectedId(isSelected ? null : rec.id)}
                      className={`h-11 transition-colors cursor-pointer ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-5 font-medium text-slate-900">
                        <div>{rec.name}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-xs">
                          {rec.summary}
                        </div>
                      </td>
                      <td className="px-4 font-mono tabular-nums text-slate-700">
                        v{rec.version}
                      </td>
                      <td className="px-4 font-mono text-slate-500">
                        {rec.itemId || 'local-zip'}
                      </td>
                      <td className={`px-4 font-medium capitalize ${outcomeColor}`}>
                        <span className="inline-flex items-center gap-1.5">
                          <OutcomeIcon className="w-3.5 h-3.5" />
                          <span>{rec.action}</span>
                        </span>
                      </td>
                      <td className="px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatBytes(rec.zipSizeBytes)}
                      </td>
                      <td className="px-5 text-right font-mono tabular-nums text-slate-500">
                        {new Date(rec.timestamp).toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedRecord?.responseJson ? (
        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-slate-900">
              API Payload · {selectedRecord.name} v{selectedRecord.version}
            </h3>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Close
            </button>
          </div>
          <pre className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 overflow-x-auto max-h-64">
            {selectedRecord.responseJson}
          </pre>
        </section>
      ) : null}
    </div>
  );
}
