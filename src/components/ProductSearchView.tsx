import { useMemo, useState } from 'react';
import { Download, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import type {
  BrandRecord,
  CurrencyCode,
  InventoryStatus,
  ProductRecord,
  SearchFilters,
  SupplierRecord,
} from '../types/pim.ts';
import {
  formatCurrency,
  getLatestUpdateDate,
  searchAndFilterProducts,
} from '../utils/pimLogic.ts';
import { ProductImage, StockStatusText } from './StatusText.tsx';

interface ProductSearchViewProps {
  products: ProductRecord[];
  brands: BrandRecord[];
  suppliers: SupplierRecord[];
  initialQuery: string;
  onQueryChange: (q: string) => void;
  onSelectProduct: (p: ProductRecord) => void;
  onExportFiltered: (items: ProductRecord[]) => void;
}

const EXAMPLE_QUERIES = ['allPIXA neo 4k', '0014892', 'SWIR', 'Basler', 'CXP-12'];
const STOCK_STATUSES: InventoryStatus[] = [
  'In Stock',
  'Low Stock',
  'Out of Stock',
  'On Order',
  'Supplier Stock',
  'Need to Check',
  'Discontinued',
];

export function ProductSearchView({
  products,
  brands,
  suppliers,
  initialQuery,
  onQueryChange,
  onSelectProduct,
  onExportFiltered,
}: ProductSearchViewProps) {
  const [showFilters, setShowFilters] = useState(true);
  const [filters, setFilters] = useState<SearchFilters>({
    brand: '',
    supplier: '',
    category: '',
    currency: '',
    stockStatus: '',
    updatedAfter: '',
  });

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category))).sort(),
    [products],
  );

  const results = useMemo(
    () => searchAndFilterProducts(products, initialQuery, filters),
    [products, initialQuery, filters],
  );

  const hasActiveFilters = Boolean(
    initialQuery ||
      filters.brand ||
      filters.supplier ||
      filters.category ||
      filters.currency ||
      filters.stockStatus ||
      filters.updatedAfter,
  );

  const resetAll = () => {
    onQueryChange('');
    setFilters({
      brand: '',
      supplier: '',
      category: '',
      currency: '',
      stockStatus: '',
      updatedAfter: '',
    });
  };

  return (
    <div className="space-y-5">
      {/* Universal Search Panel */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <label
          htmlFor="universal-product-search"
          className="block text-sm font-semibold text-slate-900 mb-2"
        >
          Universal Product &amp; Order Code Search
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="universal-product-search"
              type="search"
              value={initialQuery}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder='Search by product name, brand, model, order code (e.g. "allPIXA neo 4k" or "0014892")...'
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>Filters</span>
            </button>
            <button
              type="button"
              onClick={() => onExportFiltered(results)}
              disabled={results.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export ({results.length})</span>
            </button>
          </div>
        </div>

        {/* Example quick-search buttons */}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Quick examples:</span>
          {EXAMPLE_QUERIES.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onQueryChange(q)}
              className="rounded-md bg-slate-100 px-2.5 py-1 font-medium text-slate-700 transition-colors hover:bg-slate-200"
            >
              {q}
            </button>
          ))}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAll}
              className="ml-auto inline-flex items-center gap-1 text-blue-700 hover:underline font-medium"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset search &amp; filters</span>
            </button>
          )}
        </div>

        {/* Filter Bar */}
        {showFilters && (
          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label htmlFor="flt-brand" className="block text-xs font-medium text-slate-600 mb-1">
                Brand
              </label>
              <select
                id="flt-brand"
                value={filters.brand}
                onChange={(e) => setFilters((f) => ({ ...f, brand: e.target.value }))}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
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
              <label htmlFor="flt-supplier" className="block text-xs font-medium text-slate-600 mb-1">
                Supplier
              </label>
              <select
                id="flt-supplier"
                value={filters.supplier}
                onChange={(e) => setFilters((f) => ({ ...f, supplier: e.target.value }))}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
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
              <label htmlFor="flt-category" className="block text-xs font-medium text-slate-600 mb-1">
                Category
              </label>
              <select
                id="flt-category"
                value={filters.category}
                onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="flt-currency" className="block text-xs font-medium text-slate-600 mb-1">
                Has Price In
              </label>
              <select
                id="flt-currency"
                value={filters.currency}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, currency: e.target.value as '' | CurrencyCode }))
                }
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="">Any Currency</option>
                <option value="EUR">EUR (€)</option>
                <option value="USD">USD ($)</option>
                <option value="CNY">CNY (¥)</option>
              </select>
            </div>
            <div>
              <label htmlFor="flt-stock" className="block text-xs font-medium text-slate-600 mb-1">
                Stock Status
              </label>
              <select
                id="flt-stock"
                value={filters.stockStatus}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    stockStatus: e.target.value as '' | InventoryStatus,
                  }))
                }
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="">All Statuses</option>
                {STOCK_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="flt-updated" className="block text-xs font-medium text-slate-600 mb-1">
                Updated Since
              </label>
              <input
                id="flt-updated"
                type="date"
                value={filters.updatedAfter}
                onChange={(e) => setFilters((f) => ({ ...f, updatedAfter: e.target.value }))}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>
          </div>
        )}
      </section>

      {/* Search Results Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <p className="text-xs text-slate-600">
            Showing <span className="font-mono font-semibold text-slate-900">{results.length}</span>{' '}
            matching product{results.length === 1 ? '' : 's'}
            {initialQuery && (
              <>
                {' '}
                for <span className="font-medium text-slate-900">&ldquo;{initialQuery}&rdquo;</span>
              </>
            )}
          </p>
          <span className="text-xs text-slate-500">Click any product to inspect full profile</span>
        </div>

        {results.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900">No matching products found</p>
            <p className="mt-1 text-xs text-slate-500">
              Try a partial keyword (for example &ldquo;allPIXA&rdquo; or &ldquo;00148&rdquo;) or clear active filters.
            </p>
            <button
              type="button"
              onClick={resetAll}
              className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Clear Search &amp; Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto table-scroll">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-left text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-2.5 font-medium">Product / Model</th>
                  <th className="px-2.5 py-2.5 font-medium">Brand</th>
                  <th className="px-2.5 py-2.5 font-medium">Order Code</th>
                  <th className="px-2.5 py-2.5 font-medium">Category</th>
                  <th className="px-2.5 py-2.5 font-medium text-right">EUR</th>
                  <th className="px-2.5 py-2.5 font-medium text-right">USD</th>
                  <th className="px-2.5 py-2.5 font-medium text-right">CNY</th>
                  <th className="px-2.5 py-2.5 font-medium">Stock Status</th>
                  <th className="px-3.5 py-2.5 font-medium text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.map((p) => (
                  <tr
                    key={p.id}
                    className="hover:bg-blue-50/40 transition-colors cursor-pointer"
                    onClick={() => onSelectProduct(p)}
                  >
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-[200px]">
                        <ProductImage src={p.imageUrl} alt={p.productName} className="h-9 w-12 rounded object-cover" />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectProduct(p);
                            }}
                            className="block text-left font-medium text-slate-900 hover:text-blue-700 truncate max-w-[215px]"
                          >
                            {p.productName}
                          </button>
                          <span className="block text-[11px] text-slate-500 truncate max-w-[215px]">
                            {p.model || '—'} · {p.interfaceType || '—'} · {p.spectrum || '—'}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-2.5 py-2.5 text-slate-800 whitespace-nowrap font-medium">
                      {p.brandName}
                    </td>
                    <td className="px-2.5 py-2.5 font-mono font-medium text-slate-900 whitespace-nowrap">
                      {p.orderCode}
                    </td>
                    <td className="px-2.5 py-2.5 text-slate-600 whitespace-nowrap">{p.category}</td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatCurrency(p.prices.EUR?.price, 'EUR')}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatCurrency(p.prices.USD?.price, 'USD')}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatCurrency(p.prices.CNY?.price, 'CNY')}
                    </td>
                    <td className="px-2.5 py-2.5 whitespace-nowrap">
                      <StockStatusText status={p.inventory.status} />
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {getLatestUpdateDate(p) || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
