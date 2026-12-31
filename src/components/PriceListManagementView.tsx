import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import type {
  BrandRecord,
  ImportDiffStatus,
  MatchedImportItem,
  PriceListRecord,
  ProductRecord,
  SupplierRecord,
  UserRole,
} from '../types/pim.ts';
import { SAMPLE_ALLIED_VISION_CSV } from '../data/seedData.ts';
import {
  formatCurrency,
  formatPercentChange,
  matchImportedPriceRows,
} from '../utils/pimLogic.ts';
import {
  autoMapColumns,
  mapRowsToImportedPrices,
  parseCsvText,
  parseUploadedPriceFile,
  type ColumnMapping,
  type ParsedTableResult,
} from '../utils/spreadsheet.ts';
import { ImportStatusText } from './StatusText.tsx';

interface PriceListManagementViewProps {
  brands: BrandRecord[];
  suppliers: SupplierRecord[];
  products: ProductRecord[];
  priceLists: PriceListRecord[];
  userRole: UserRole;
  onApproveImport: (payload: {
    brandId: number;
    supplierId: number;
    fileName: string;
    fileType: 'xlsx' | 'csv' | 'pdf';
    fileSize: number;
    effectiveDate: string;
    notes: string;
    items: MatchedImportItem[];
    totalRows: number;
    flaggedCount: number;
  }) => Promise<void>;
}

export function PriceListManagementView({
  brands,
  suppliers,
  products,
  priceLists,
  userRole,
  onApproveImport,
}: PriceListManagementViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const canManage = userRole === 'ADMIN' || userRole === 'MARKETING';

  const [step, setStep] = useState<'upload' | 'preview' | 'done'>('upload');
  const [brandId, setBrandId] = useState<number>(
    brands.find((b) => b.name === 'Chromasens')?.id ?? brands[0]?.id ?? 1,
  );
  const [supplierId, setSupplierId] = useState<number>(
    brands.find((b) => b.name === 'Chromasens')?.supplierId ?? suppliers[0]?.id ?? 1,
  );
  const [effectiveDate, setEffectiveDate] = useState('2026-04-01');
  const [notes, setNotes] = useState('');
  const [parsed, setParsed] = useState<ParsedTableResult | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [matchedItems, setMatchedItems] = useState<MatchedImportItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | ImportDiffStatus>('ALL');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastSummary, setLastSummary] = useState('');

  const runMatch = (result: ParsedTableResult, colMap: ColumnMapping, scopeBrandId: number) => {
    const incoming = mapRowsToImportedPrices(result, colMap);
    const matched = matchImportedPriceRows(incoming, products, scopeBrandId);
    setParsed(result);
    setMapping(colMap);
    setMatchedItems(matched);
    setStep('preview');
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const result = await parseUploadedPriceFile(file);
      const colMap = autoMapColumns(result.headers);
      runMatch(result, colMap, brandId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse uploaded price list.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadSample = () => {
    setError('');
    const chromasens = brands.find((b) => b.name === 'Chromasens') ?? brands[0];
    const targetBrandId = chromasens?.id ?? brandId;
    if (chromasens) {
      setBrandId(chromasens.id);
      if (chromasens.supplierId) setSupplierId(chromasens.supplierId);
    }
    const result = parseCsvText(
      SAMPLE_ALLIED_VISION_CSV,
      'Allied_Vision_Chromasens_Q2_2026_Sample.csv',
    );
    const colMap = autoMapColumns(result.headers);
    setNotes('Sample Q2 2026 price list preview comparing allPIXA neo variations by Order Code.');
    runMatch(result, colMap, targetBrandId);
  };

  const counts = matchedItems.reduce(
    (acc, item) => {
      acc[item.status] = (acc[item.status] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  const visibleItems = matchedItems.filter((i) =>
    statusFilter === 'ALL' ? true : i.status === statusFilter,
  );

  const selectedCount = matchedItems.filter((i) => i.selected).length;

  const toggleItem = (rowId: string) => {
    setMatchedItems((prev) =>
      prev.map((i) => (i.rowId === rowId ? { ...i, selected: !i.selected } : i)),
    );
  };

  const setBulkSelection = (predicate: (i: MatchedImportItem) => boolean, value: boolean) => {
    setMatchedItems((prev) =>
      prev.map((i) => (predicate(i) ? { ...i, selected: value } : i)),
    );
  };

  const handleApprove = async () => {
    if (!parsed) return;
    setError('');
    if (selectedCount === 0) {
      setError('Select at least one row to approve before updating the database.');
      return;
    }
    setBusy(true);
    try {
      const flaggedCount = (counts.Flagged ?? 0) + (counts['Missing Info'] ?? 0) + (counts.Duplicate ?? 0);
      await onApproveImport({
        brandId,
        supplierId,
        fileName: parsed.fileName,
        fileType: parsed.fileType,
        fileSize: parsed.fileSize,
        effectiveDate,
        notes,
        items: matchedItems,
        totalRows: parsed.rawRows.length,
        flaggedCount,
      });
      setLastSummary(
        `Committed ${selectedCount} approved record(s) from ${parsed.fileName} effective ${effectiveDate}. Inventory was left unchanged.`,
      );
      setStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to commit approved changes.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Workflow Header */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Supplier Price List Upload &amp; Approval Workflow
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Files are parsed, matched by Order Code (preserving leading zeros), and held for manual review. Existing prices are never overwritten automatically.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 shrink-0">
            <span className={step === 'upload' ? 'font-semibold text-blue-700' : ''}>
              1. Upload
            </span>
            <span aria-hidden="true">→</span>
            <span className={step === 'preview' ? 'font-semibold text-blue-700' : ''}>
              2. Review &amp; Compare
            </span>
            <span aria-hidden="true">→</span>
            <span className={step === 'done' ? 'font-semibold text-emerald-700' : ''}>
              3. Database Updated
            </span>
          </div>
        </div>

        {!canManage && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
            Your role ({userRole}) has read-only access to price list uploads. Marketing or Admin permissions are required to approve price updates.
          </div>
        )}

        {step === 'upload' && (
          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.15fr]">
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pl-brand" className="block text-xs font-medium text-slate-700 mb-1">
                    Brand
                  </label>
                  <select
                    id="pl-brand"
                    value={brandId}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      setBrandId(id);
                      const br = brands.find((b) => b.id === id);
                      if (br?.supplierId) setSupplierId(br.supplierId);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="pl-supplier" className="block text-xs font-medium text-slate-700 mb-1">
                    Supplier
                  </label>
                  <select
                    id="pl-supplier"
                    value={supplierId}
                    onChange={(e) => setSupplierId(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="pl-date" className="block text-xs font-medium text-slate-700 mb-1">
                  Price List Effective Date
                </label>
                <input
                  id="pl-date"
                  type="date"
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="pl-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Audit Notes
                </label>
                <textarea
                  id="pl-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Reference supplier email, revision number, or validity period..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-6 text-center">
              <FileSpreadsheet className="h-8 w-8 text-blue-700" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-medium text-slate-900">
                Upload Supplier Price List (.xlsx, .csv, or .pdf)
              </p>
              <p className="mt-1 text-xs text-slate-500 max-w-sm">
                Supports multi-column Excel/CSV price sheets aligned to the Allied Vision 2026 structure and text-layer PDFs (flagged for manual review).
              </p>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv,.pdf"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              />
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{busy ? 'Extracting...' : 'Select File'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleLoadSample}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <span>Load Sample 2026 Price List</span>
                </button>
              </div>
              {error && (
                <p role="alert" className="mt-3 text-xs text-red-700">
                  {error}
                </p>
              )}
            </div>
          </div>
        )}

        {step === 'preview' && parsed && mapping && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                <span className="font-semibold text-slate-900">{parsed.fileName}</span>
                <span className="mx-1.5">·</span>
                <span>{parsed.rawRows.length} extracted rows</span>
                <span className="mx-1.5">·</span>
                <span>Effective {effectiveDate}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('upload');
                  setParsed(null);
                  setMatchedItems([]);
                  setError('');
                }}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
              >
                Upload a different file
              </button>
            </div>

            {parsed.warnings.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 space-y-1">
                {parsed.warnings.map((w) => (
                  <div key={w} className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Status Filter Buttons */}
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
              {(
                ['ALL', 'Changed', 'New', 'Unchanged', 'Missing Info', 'Duplicate', 'Flagged', 'Removed'] as const
              ).map((st) => {
                const count = st === 'ALL' ? matchedItems.length : counts[st] ?? 0;
                if (st !== 'ALL' && count === 0) return null;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      statusFilter === st
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st === 'ALL' ? 'All' : st} ({count})
                  </button>
                );
              })}
            </div>

            {/* Bulk Approval Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setBulkSelection((i) => i.status === 'New' || i.status === 'Changed', true)
                  }
                  className="text-blue-700 hover:underline font-medium"
                >
                  Select New &amp; Changed
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => setBulkSelection(() => true, false)}
                  className="text-slate-600 hover:underline"
                >
                  Clear All
                </button>
              </div>
              <span className="text-slate-600">
                <span className="font-mono font-semibold text-slate-900">{selectedCount}</span>{' '}
                row(s) approved for commit
              </span>
            </div>

            {/* Side-by-Side Comparison Preview Table */}
            <div className="overflow-x-auto table-scroll rounded-lg border border-slate-200">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-left text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="w-10 px-3 py-2.5">Apply</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 font-medium">Order Code</th>
                    <th className="px-3 py-2.5 font-medium">Product Name</th>
                    <th className="px-3 py-2.5 font-medium text-right">Prev EUR</th>
                    <th className="px-3 py-2.5 font-medium text-right">New EUR</th>
                    <th className="px-3 py-2.5 font-medium text-right">EUR %</th>
                    <th className="px-3 py-2.5 font-medium text-right">New USD</th>
                    <th className="px-3 py-2.5 font-medium text-right">New CNY</th>
                    <th className="px-3 py-2.5 font-medium">Review Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleItems.map((item) => (
                    <tr
                      key={item.rowId}
                      className={
                        item.status === 'Changed'
                          ? 'bg-amber-50/35'
                          : item.status === 'New'
                            ? 'bg-blue-50/35'
                            : item.status === 'Flagged' || item.status === 'Duplicate'
                              ? 'bg-red-50/35'
                              : ''
                      }
                    >
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label={`Approve ${item.orderCode || item.productName}`}
                          checked={item.selected}
                          disabled={!canManage}
                          onChange={() => toggleItem(item.rowId)}
                          className="rounded border-slate-300 text-blue-700"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <ImportStatusText status={item.status} />
                      </td>
                      <td className="px-3 py-2 font-mono font-medium text-slate-900 whitespace-nowrap">
                        {item.orderCode || '—'}
                      </td>
                      <td className="px-3 py-2 max-w-[220px] truncate text-slate-900 font-medium">
                        {item.productName || '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatCurrency(item.prevEUR, 'EUR')}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {formatCurrency(item.newEUR, 'EUR')}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatPercentChange(item.diffPercentEUR)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {formatCurrency(item.newUSD, 'USD')}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {formatCurrency(item.newCNY, 'CNY')}
                      </td>
                      <td className="px-3 py-2 text-slate-500 max-w-[220px]">
                        {item.issues.length > 0 ? item.issues.join('; ') : item.note || 'OK'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {error && (
              <p role="alert" className="text-xs text-red-700">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStep('upload')}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canManage || busy || selectedCount === 0}
                onClick={handleApprove}
                className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {busy
                  ? 'Updating Database...'
                  : `Approve & Apply (${selectedCount} Records)`}
              </button>
            </div>
          </div>
        )}

        {step === 'done' && (
          <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-5 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-700" aria-hidden="true" />
            <h3 className="mt-2 text-sm font-semibold text-emerald-900">
              Price List Approved &amp; Committed
            </h3>
            <p className="mt-1 text-xs text-emerald-800">{lastSummary}</p>
            <button
              type="button"
              onClick={() => {
                setStep('upload');
                setParsed(null);
                setMatchedItems([]);
              }}
              className="mt-4 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
            >
              Upload Another Price List
            </button>
          </div>
        )}
      </section>

      {/* Retained Audit Archive of Uploaded Price Lists */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Uploaded Price List Archive
          </h3>
          <p className="text-xs text-slate-500">
            Every source file, effective date, and review outcome is retained for audit traceability.
          </p>
        </div>
        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-left text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-medium">Source File</th>
                <th className="px-3 py-2.5 font-medium">Brand / Supplier</th>
                <th className="px-3 py-2.5 font-medium">Effective Date</th>
                <th className="px-3 py-2.5 font-medium text-right">Total Rows</th>
                <th className="px-3 py-2.5 font-medium text-right">New</th>
                <th className="px-3 py-2.5 font-medium text-right">Changed</th>
                <th className="px-3 py-2.5 font-medium text-right">Flagged</th>
                <th className="px-3 py-2.5 font-medium">Uploaded By</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {priceLists.map((pl) => (
                <tr key={pl.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                    {pl.fileName}
                    <span className="ml-2 text-[11px] font-mono text-slate-400">
                      {pl.fileType.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <span className="font-medium text-slate-800">{pl.brandName}</span>
                    <span className="block text-[11px] text-slate-500">{pl.supplierName}</span>
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {pl.effectiveDate}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{pl.totalRows}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-blue-700">
                    {pl.newCount}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-700">
                    {pl.changedCount}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-red-700">
                    {pl.flaggedCount}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                    {pl.uploadedByEmail}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span
                      className={`font-medium ${
                        pl.status === 'Approved'
                          ? 'text-emerald-700'
                          : pl.status === 'Pending Review'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                      }`}
                    >
                      {pl.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
