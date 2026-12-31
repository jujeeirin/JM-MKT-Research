import { useMemo, useState } from 'react';
import { Archive, Download, Edit3, Eye, Plus, Search, Trash2 } from 'lucide-react';
import type { BrandRecord, ProductRecord, UserRole } from '../types/pim.ts';
import { formatCurrency } from '../utils/pimLogic.ts';
import { StockStatusText } from './StatusText.tsx';

interface ProductMasterViewProps {
  products: ProductRecord[];
  brands: BrandRecord[];
  userRole: UserRole;
  selectedIds: number[];
  onToggleSelect: (id: number) => void;
  onSelectAll: (ids: number[]) => void;
  onAddProduct: () => void;
  onViewProduct: (p: ProductRecord) => void;
  onEditProduct: (p: ProductRecord) => void;
  onArchiveProduct: (p: ProductRecord) => void;
  onDeleteProduct: (p: ProductRecord) => void;
  onExportSelected: (items: ProductRecord[]) => void;
}

export function ProductMasterView({
  products,
  brands,
  userRole,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onAddProduct,
  onViewProduct,
  onEditProduct,
  onArchiveProduct,
  onDeleteProduct,
  onExportSelected,
}: ProductMasterViewProps) {
  const [query, setQuery] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const canManage = userRole === 'ADMIN' || userRole === 'MARKETING';
  const canDelete = userRole === 'ADMIN';

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (!showArchived && p.isArchived) return false;
      if (brandFilter && p.brandName !== brandFilter) return false;
      if (!q) return true;
      return (
        p.productName.toLowerCase().includes(q) ||
        p.orderCode.toLowerCase().includes(q) ||
        p.productCode.toLowerCase().includes(q) ||
        p.model.toLowerCase().includes(q) ||
        p.brandName.toLowerCase().includes(q)
      );
    });
  }, [products, query, brandFilter, showArchived]);

  const allVisibleSelected =
    visible.length > 0 && visible.every((p) => selectedIds.includes(p.id));

  const selectedProducts = products.filter((p) => selectedIds.includes(p.id));

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Filter product master"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by name, model, or order code..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter by brand"
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          >
            <option value="">All Brands</option>
            {brands.map((b) => (
              <option key={b.id} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-slate-300 text-blue-700"
            />
            <span>Include Archived</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {selectedProducts.length > 0 && (
            <button
              type="button"
              onClick={() => onExportSelected(selectedProducts)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Selected ({selectedProducts.length})</span>
            </button>
          )}
          {canManage && (
            <button
              type="button"
              onClick={onAddProduct}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Product</span>
            </button>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-left text-slate-500 border-b border-slate-200">
              <tr>
                <th className="w-10 px-4 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Select all visible products"
                    checked={allVisibleSelected}
                    onChange={() =>
                      onSelectAll(allVisibleSelected ? [] : visible.map((p) => p.id))
                    }
                    className="rounded border-slate-300 text-blue-700"
                  />
                </th>
                <th className="px-3 py-2.5 font-medium">Product ID</th>
                <th className="px-3 py-2.5 font-medium">Brand / Supplier</th>
                <th className="px-3 py-2.5 font-medium">Product Name</th>
                <th className="px-3 py-2.5 font-medium">Order Code</th>
                <th className="px-3 py-2.5 font-medium">Category</th>
                <th className="px-3 py-2.5 font-medium text-right">EUR</th>
                <th className="px-3 py-2.5 font-medium text-right">USD</th>
                <th className="px-3 py-2.5 font-medium text-right">CNY</th>
                <th className="px-3 py-2.5 font-medium">Stock</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Select ${p.productName}`}
                      checked={selectedIds.includes(p.id)}
                      onChange={() => onToggleSelect(p.id)}
                      className="rounded border-slate-300 text-blue-700"
                    />
                  </td>
                  <td className="px-3 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                    {p.productCode}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <span className="font-medium text-slate-900 block">{p.brandName}</span>
                    <span className="text-[11px] text-slate-500 block truncate max-w-[160px]">
                      {p.supplierName}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 max-w-[230px]">
                    <button
                      type="button"
                      onClick={() => onViewProduct(p)}
                      className="font-medium text-slate-900 hover:text-blue-700 text-left truncate block max-w-full"
                    >
                      {p.productName}
                    </button>
                    <span className="text-[11px] text-slate-500 block truncate">
                      {p.interfaceType || '—'} · {p.spectrum || '—'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono font-medium text-slate-900 whitespace-nowrap">
                    {p.orderCode}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{p.category}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                    {formatCurrency(p.prices.EUR?.price, 'EUR')}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                    {formatCurrency(p.prices.USD?.price, 'USD')}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                    {formatCurrency(p.prices.CNY?.price, 'CNY')}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <StockStatusText status={p.inventory.status} />
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-slate-600">
                    {p.isArchived ? 'Archived' : p.status}
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onViewProduct(p)}
                        aria-label={`View ${p.productName}`}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-200/60 hover:text-slate-900"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => onEditProduct(p)}
                          aria-label={`Edit ${p.productName}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-200/60 hover:text-blue-700"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => onArchiveProduct(p)}
                          aria-label={`${p.isArchived ? 'Restore' : 'Archive'} ${p.productName}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-200/60 hover:text-amber-700"
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDeleteProduct(p)}
                          aria-label={`Delete ${p.productName}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={12} className="px-6 py-10 text-center text-slate-500">
                    No products match the current filter.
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
