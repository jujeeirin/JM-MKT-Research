import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import type {
  BrandRecord,
  CurrencyCode,
  PriceChangeType,
  PriceHistoryRecord,
  SupplierRecord,
} from '../types/pim.ts';
import { formatCurrency, formatPercentChange } from '../utils/pimLogic.ts';
import { ChangeTypeText } from './StatusText.tsx';

interface PriceComparisonViewProps {
  history: PriceHistoryRecord[];
  brands: BrandRecord[];
  suppliers: SupplierRecord[];
  onExportComparison: (rows: PriceHistoryRecord[]) => void;
}

export function PriceComparisonView({
  history,
  brands,
  suppliers,
  onExportComparison,
}: PriceComparisonViewProps) {
  const [brandFilter, setBrandFilter] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState<'' | CurrencyCode>('');
  const [typeFilter, setTypeFilter] = useState<'' | PriceChangeType>('');
  const [dateAfter, setDateAfter] = useState('');

  const filtered = useMemo(() => {
    return history.filter((h) => {
      if (brandFilter && h.brandName !== brandFilter) return false;
      if (supplierFilter && h.supplierName !== supplierFilter) return false;
      if (currencyFilter && h.currency !== currencyFilter) return false;
      if (typeFilter && h.changeType !== typeFilter) return false;
      if (dateAfter && h.newEffectiveDate < dateAfter) return false;
      return true;
    });
  }, [history, brandFilter, supplierFilter, currencyFilter, typeFilter, dateAfter]);

  const increases = filtered.filter((h) => h.changeType === 'Increase').length;
  const decreases = filtered.filter((h) => h.changeType === 'Decrease').length;
  const newItems = filtered.filter((h) => h.changeType === 'New Product').length;

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-4">
        <div className="bg-white px-4 py-3.5">
          <span className="text-xs text-slate-500">Records Shown</span>
          <span className="mt-1 block font-mono text-xl font-semibold tabular-nums text-slate-900">
            {filtered.length}
          </span>
        </div>
        <div className="bg-white px-4 py-3.5">
          <span className="text-xs text-slate-500">Price Increases</span>
          <span className="mt-1 block font-mono text-xl font-semibold tabular-nums text-red-700">
            {increases}
          </span>
        </div>
        <div className="bg-white px-4 py-3.5">
          <span className="text-xs text-slate-500">Price Decreases</span>
          <span className="mt-1 block font-mono text-xl font-semibold tabular-nums text-emerald-700">
            {decreases}
          </span>
        </div>
        <div className="bg-white px-4 py-3.5">
          <span className="text-xs text-slate-500">New Products</span>
          <span className="mt-1 block font-mono text-xl font-semibold tabular-nums text-blue-700">
            {newItems}
          </span>
        </div>
      </div>

      {/* Filters */}
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 flex-1">
          <div>
            <label htmlFor="pc-brand" className="block text-xs font-medium text-slate-600 mb-1">
              Brand
            </label>
            <select
              id="pc-brand"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">All Brands</option>
              {brands.map((b) => (
                <option key={b.id} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pc-sup" className="block text-xs font-medium text-slate-600 mb-1">
              Supplier
            </label>
            <select
              id="pc-sup"
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">All Suppliers</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pc-curr" className="block text-xs font-medium text-slate-600 mb-1">
              Currency
            </label>
            <select
              id="pc-curr"
              value={currencyFilter}
              onChange={(e) => setCurrencyFilter(e.target.value as '' | CurrencyCode)}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">All Currencies</option>
              <option value="EUR">EUR (€)</option>
              <option value="USD">USD ($)</option>
              <option value="CNY">CNY (¥)</option>
            </select>
          </div>
          <div>
            <label htmlFor="pc-type" className="block text-xs font-medium text-slate-600 mb-1">
              Change Status
            </label>
            <select
              id="pc-type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as '' | PriceChangeType)}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">All Changes</option>
              <option value="Increase">Increase</option>
              <option value="Decrease">Decrease</option>
              <option value="No Change">No Change</option>
              <option value="New Product">New Product</option>
              <option value="Discontinued">Discontinued</option>
            </select>
          </div>
          <div>
            <label htmlFor="pc-date" className="block text-xs font-medium text-slate-600 mb-1">
              Effective From
            </label>
            <input
              id="pc-date"
              type="date"
              value={dateAfter}
              onChange={(e) => setDateAfter(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => onExportComparison(filtered)}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export Excel</span>
        </button>
      </section>

      {/* Side-by-Side Comparison Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-left text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-medium">Brand</th>
                <th className="px-3 py-2.5 font-medium">Product Name</th>
                <th className="px-3 py-2.5 font-medium">Order Code</th>
                <th className="px-3 py-2.5 font-medium">Currency</th>
                <th className="px-3 py-2.5 font-medium text-right">Previous Price</th>
                <th className="px-3 py-2.5 font-medium text-right">New Price</th>
                <th className="px-3 py-2.5 font-medium text-right">Difference</th>
                <th className="px-3 py-2.5 font-medium text-right">% Change</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Prev Effective</th>
                <th className="px-4 py-2.5 font-medium">New Effective</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((h) => (
                <tr key={h.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-slate-800 whitespace-nowrap">
                    {h.brandName}
                  </td>
                  <td className="px-3 py-2.5 text-slate-900 max-w-[220px] truncate">
                    {h.productName}
                  </td>
                  <td className="px-3 py-2.5 font-mono font-medium text-slate-800 whitespace-nowrap">
                    {h.orderCode}
                  </td>
                  <td className="px-3 py-2.5 font-medium text-slate-600">{h.currency}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {formatCurrency(h.previousPrice, h.currency)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                    {formatCurrency(h.newPrice, h.currency)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                      h.changeType === 'Increase'
                        ? 'text-red-700'
                        : h.changeType === 'Decrease'
                          ? 'text-emerald-700'
                          : 'text-slate-600'
                    }`}
                  >
                    {h.priceDifference !== null
                      ? `${h.priceDifference > 0 ? '+' : ''}${formatCurrency(h.priceDifference, h.currency)}`
                      : '—'}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                      h.changeType === 'Increase'
                        ? 'text-red-700'
                        : h.changeType === 'Decrease'
                          ? 'text-emerald-700'
                          : 'text-slate-600'
                    }`}
                  >
                    {formatPercentChange(h.percentChange)}
                  </td>
                  <td className="px-3 py-2.5">
                    <ChangeTypeText type={h.changeType} />
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {h.previousEffectiveDate || '—'}
                  </td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {h.newEffectiveDate}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-6 py-10 text-center text-slate-500">
                    No price comparison records match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
