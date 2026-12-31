import { useMemo, useState } from 'react';
import type { AuditLogRecord } from '../types/pim.ts';

interface HistoryViewProps {
  logs: AuditLogRecord[];
}

export function HistoryView({ logs }: HistoryViewProps) {
  const [actionFilter, setActionFilter] = useState('');
  const [query, setQuery] = useState('');

  const actions = useMemo(
    () => Array.from(new Set(logs.map((l) => l.action))).sort(),
    [logs],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((l) => {
      if (actionFilter && l.action !== actionFilter) return false;
      if (!q) return true;
      return (
        l.userEmail.toLowerCase().includes(q) ||
        l.relatedProductCode.toLowerCase().includes(q) ||
        l.relatedProductName.toLowerCase().includes(q) ||
        l.sourceFile.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q)
      );
    });
  }, [logs, actionFilter, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Update History &amp; Audit Log ({visible.length})
          </h2>
          <p className="text-xs text-slate-500">
            Complete immutable trail of product edits, approved price lists, stock updates, and Excel exports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            aria-label="Search audit log"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search user, code, or file..."
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          <select
            aria-label="Filter by audit action"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            <option value="">All Actions</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-left text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-medium">Date &amp; Time</th>
                <th className="px-3 py-2.5 font-medium">User</th>
                <th className="px-3 py-2.5 font-medium">Action</th>
                <th className="px-3 py-2.5 font-medium">Related Product</th>
                <th className="px-3 py-2.5 font-medium">Previous Value</th>
                <th className="px-3 py-2.5 font-medium">New Value</th>
                <th className="px-4 py-2.5 font-medium">Source File</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {l.createdAt.replace('T', ' ').slice(0, 16)}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <span className="font-medium text-slate-800">{l.userEmail}</span>
                    <span className="block text-[11px] text-slate-400">{l.userRole}</span>
                  </td>
                  <td className="px-3 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                    {l.action}
                  </td>
                  <td className="px-3 py-2.5 max-w-[200px] truncate">
                    <span className="text-slate-800 block truncate">
                      {l.relatedProductName || '—'}
                    </span>
                    {l.relatedProductCode && (
                      <span className="font-mono text-[11px] text-slate-500">
                        {l.relatedProductCode}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-slate-500 max-w-[160px] truncate">
                    {l.previousValue || '—'}
                  </td>
                  <td className="px-3 py-2.5 text-slate-800 max-w-[180px] truncate">
                    {l.newValue || '—'}
                  </td>
                  <td className="px-4 py-2.5 text-slate-500 max-w-[180px] truncate">
                    {l.sourceFile || '—'}
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-slate-500">
                    No audit records match your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
