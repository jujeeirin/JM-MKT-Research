import { useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import type {
  BrandRecord,
  InventoryStatus,
  PriceHistoryRecord,
  ProductRecord,
  SupplierRecord,
} from '../types/pim.ts';
import {
  ALL_EXPORT_COLUMNS,
  autoMapColumns,
  exportPriceHistoryWorkbook,
  exportProductsWorkbook,
  parseUploadedPriceFile,
  type ColumnMapping,
  type ParsedTableResult,
} from '../utils/spreadsheet.ts';

type ExportMode =
  | 'all'
  | 'brand'
  | 'supplier'
  | 'category'
  | 'stock'
  | 'latest_prices'
  | 'comparison'
  | 'history'
  | 'selected';

interface ImportExportViewProps {
  products: ProductRecord[];
  brands: BrandRecord[];
  suppliers: SupplierRecord[];
  priceHistory: PriceHistoryRecord[];
  selectedProductIds: number[];
  onExportLogged: (fileName: string, details: string) => void;
  onJumpToPriceListUpload: () => void;
}

const DEFAULT_EXPORT_COLS = [
  'productCode',
  'brandName',
  'productName',
  'model',
  'orderCode',
  'category',
  'interfaceType',
  'spectrum',
  'priceEUR',
  'priceUSD',
  'priceCNY',
  'effectiveDate',
  'stockStatus',
  'availableQty',
];

export function ImportExportView({
  products,
  brands,
  suppliers,
  priceHistory,
  selectedProductIds,
  onExportLogged,
  onJumpToPriceListUpload,
}: ImportExportViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [exportMode, setExportMode] = useState<ExportMode>('all');
  const [brandFilter, setBrandFilter] = useState(brands[0]?.name ?? '');
  const [supplierFilter, setSupplierFilter] = useState(suppliers[0]?.name ?? '');
  const [categoryFilter, setCategoryFilter] = useState(products[0]?.category ?? '');
  const [stockFilter, setStockFilter] = useState<InventoryStatus>('In Stock');
  const [selectedCols, setSelectedCols] = useState<string[]>(DEFAULT_EXPORT_COLS);

  const [parsedPreview, setParsedPreview] = useState<ParsedTableResult | null>(null);
  const [colMap, setColMap] = useState<ColumnMapping | null>(null);
  const [importError, setImportError] = useState('');
  const [exportNotice, setExportNotice] = useState('');

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category))).sort(),
    [products],
  );

  const toggleColumn = (key: string) => {
    setSelectedCols((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleImportPreview = async (file: File | null) => {
    if (!file) return;
    setImportError('');
    try {
      const result = await parseUploadedPriceFile(file);
      setParsedPreview(result);
      setColMap(autoMapColumns(result.headers));
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not read file.');
    }
  };

  const handleExport = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const active = products.filter((p) => !p.isArchived);

    if (exportMode === 'comparison') {
      const fileName = `JM_Vistec_Price_Comparison_${stamp}.xlsx`;
      exportPriceHistoryWorkbook(fileName, priceHistory, 'Price Comparison');
      onExportLogged(fileName, `Exported ${priceHistory.length} comparison rows.`);
      setExportNotice(`Downloaded ${fileName}`);
      return;
    }
    if (exportMode === 'history') {
      const fileName = `JM_Vistec_Price_History_${stamp}.xlsx`;
      exportPriceHistoryWorkbook(fileName, priceHistory, 'Price History');
      onExportLogged(fileName, `Exported ${priceHistory.length} history rows.`);
      setExportNotice(`Downloaded ${fileName}`);
      return;
    }

    let target: ProductRecord[] = active;
    let label = 'All_Products';
    if (exportMode === 'brand') {
      target = active.filter((p) => p.brandName === brandFilter);
      label = `Brand_${brandFilter.replace(/\s+/g, '_')}`;
    } else if (exportMode === 'supplier') {
      target = active.filter((p) => p.supplierName === supplierFilter);
      label = `Supplier_${supplierFilter.replace(/\s+/g, '_')}`;
    } else if (exportMode === 'category') {
      target = active.filter((p) => p.category === categoryFilter);
      label = `Category_${categoryFilter.replace(/\s+/g, '_')}`;
    } else if (exportMode === 'stock') {
      target = active.filter((p) => p.inventory.status === stockFilter);
      label = `Stock_${stockFilter.replace(/\s+/g, '_')}`;
    } else if (exportMode === 'latest_prices') {
      target = active.filter(
        (p) =>
          p.prices.EUR?.price != null ||
          p.prices.USD?.price != null ||
          p.prices.CNY?.price != null,
      );
      label = 'Latest_Price_List';
    } else if (exportMode === 'selected') {
      target = products.filter((p) => selectedProductIds.includes(p.id));
      label = 'Selected_Products';
    }

    const fileName = `JM_Vistec_${label}_${stamp}.xlsx`;
    exportProductsWorkbook(fileName, target, selectedCols, exportMode === 'all' ? priceHistory : undefined);
    onExportLogged(fileName, `Exported ${target.length} products (${selectedCols.length} columns).`);
    setExportNotice(`Downloaded ${fileName} with ${target.length} product(s). Leading zeros preserved.`);
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {/* EXPORT CENTER */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <div className="border-b border-slate-100 pb-3.5">
          <h2 className="text-base font-semibold text-slate-900">Excel Export Center (.xlsx)</h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Generates structured Excel workbooks with filterable headers, currency formatting, and text-locked Order Codes so leading zeros are never stripped.
          </p>
        </div>

        <div className="space-y-3">
          <label htmlFor="export-mode" className="block text-xs font-medium text-slate-700">
            Export Option (9 Presets)
          </label>
          <select
            id="export-mode"
            value={exportMode}
            onChange={(e) => setExportMode(e.target.value as ExportMode)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="all">1. Export All Products (+ Price History sheet)</option>
            <option value="brand">2. Export by Brand</option>
            <option value="supplier">3. Export by Supplier</option>
            <option value="category">4. Export by Product Category</option>
            <option value="stock">5. Export by Stock Status</option>
            <option value="latest_prices">6. Export Latest Price List</option>
            <option value="comparison">7. Export Price Comparison</option>
            <option value="history">8. Export Price History</option>
            <option value="selected">
              9. Export Selected Products ({selectedProductIds.length} selected)
            </option>
          </select>

          {exportMode === 'brand' && (
            <select
              aria-label="Choose brand to export"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              {brands.map((b) => (
                <option key={b.id} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          {exportMode === 'supplier' && (
            <select
              aria-label="Choose supplier to export"
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          {exportMode === 'category' && (
            <select
              aria-label="Choose category to export"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          {exportMode === 'stock' && (
            <select
              aria-label="Choose stock status to export"
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value as InventoryStatus)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              {[
                'In Stock',
                'Low Stock',
                'Out of Stock',
                'On Order',
                'Supplier Stock',
                'Need to Check',
                'Discontinued',
              ].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          )}
        </div>

        {exportMode !== 'comparison' && exportMode !== 'history' && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-700">
                Select Columns ({selectedCols.length} / {ALL_EXPORT_COLUMNS.length})
              </span>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedCols(ALL_EXPORT_COLUMNS.map((c) => c.key))}
                  className="text-blue-700 hover:underline"
                >
                  Select All
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => setSelectedCols(DEFAULT_EXPORT_COLS)}
                  className="text-slate-600 hover:underline"
                >
                  Reset Default
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50/50 p-3 max-h-60 overflow-y-auto">
              {ALL_EXPORT_COLUMNS.map((col) => (
                <label
                  key={col.key}
                  className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedCols.includes(col.key)}
                    onChange={() => toggleColumn(col.key)}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  <span className="truncate">{col.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="text-xs text-emerald-700">{exportNotice}</div>
          <button
            type="button"
            disabled={exportMode === 'selected' && selectedProductIds.length === 0}
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>Download Excel (.xlsx)</span>
          </button>
        </div>
      </section>

      {/* IMPORT & COLUMN MAPPING CENTER */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <div className="border-b border-slate-100 pb-3.5">
          <h2 className="text-base font-semibold text-slate-900">
            Import &amp; Column Mapping Inspector
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Validate supplier Excel, CSV, or PDF price lists, verify column mappings, and check for duplicate order codes before committing updates.
          </p>
        </div>

        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-6 text-center">
          <FileSpreadsheet className="h-8 w-8 text-slate-600" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-slate-900">
            Inspect File Structure (.xlsx, .csv, .pdf)
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv,.pdf"
            className="hidden"
            onChange={(e) => handleImportPreview(e.target.files?.[0] ?? null)}
          />
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Choose File to Map</span>
            </button>
            <button
              type="button"
              onClick={onJumpToPriceListUpload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <span>Open Full Approval Workflow</span>
            </button>
          </div>
          {importError && (
            <p role="alert" className="mt-3 text-xs text-red-700">
              {importError}
            </p>
          )}
        </div>

        {parsedPreview && colMap && (
          <div className="space-y-4">
            <div className="text-xs text-slate-700">
              <span className="font-semibold">{parsedPreview.fileName}</span> —{' '}
              {parsedPreview.rawRows.length} row(s), {parsedPreview.headers.length} column(s)
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  ['orderCode', 'Order Code'],
                  ['productName', 'Product Name'],
                  ['category', 'Category'],
                  ['priceEUR', 'List Price EUR'],
                  ['priceUSD', 'List Price USD'],
                  ['priceCNY', 'List Price CNY'],
                ] as [keyof ColumnMapping, string][]
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {label}
                  </label>
                  <select
                    value={colMap[field]}
                    onChange={(e) => setColMap({ ...colMap, [field]: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="">Not Mapped</option>
                    {parsedPreview.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto table-scroll rounded-lg border border-slate-200 max-h-48">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                  <tr>
                    {parsedPreview.headers.slice(0, 5).map((h) => (
                      <th key={h} className="px-2.5 py-2 font-medium whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parsedPreview.rawRows.slice(0, 5).map((r, i) => (
                    <tr key={i}>
                      {parsedPreview.headers.slice(0, 5).map((h) => (
                        <td key={h} className="px-2.5 py-1.5 font-mono text-slate-700 whitespace-nowrap">
                          {r[h]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
