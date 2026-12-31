import { useState } from 'react';
import {
  Archive,
  Check,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BrandRecord,
  CurrencyCode,
  PriceHistoryRecord,
  ProductRecord,
  UserRole,
} from '../types/pim.ts';
import {
  formatCurrency,
  formatPercentChange,
  isSafeHttpUrl,
} from '../utils/pimLogic.ts';
import { ChangeTypeText, ProductImage, StockStatusText } from './StatusText.tsx';

interface ProductDetailModalProps {
  product: ProductRecord | null;
  brand?: BrandRecord;
  history: PriceHistoryRecord[];
  userRole: UserRole;
  onClose: () => void;
  onEdit: (product: ProductRecord) => void;
  onArchive: (product: ProductRecord) => void;
  onDelete: (product: ProductRecord) => void;
  onExportSingle: (product: ProductRecord) => void;
  onUpdateStockClick: (product: ProductRecord) => void;
}

export function ProductDetailModal({
  product,
  brand,
  history,
  userRole,
  onClose,
  onEdit,
  onArchive,
  onDelete,
  onExportSingle,
  onUpdateStockClick,
}: ProductDetailModalProps) {
  const [copied, setCopied] = useState(false);

  if (!product) return null;

  const canManage = userRole === 'ADMIN' || userRole === 'MARKETING';
  const canDelete = userRole === 'ADMIN';
  const productHistory = history
    .filter((h) => h.productId === product.id || h.orderCode === product.orderCode)
    .sort((a, b) => b.newEffectiveDate.localeCompare(a.newEffectiveDate) || b.id - a.id);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(product.orderCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-detail-title"
    >
      <div className="flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl border-l border-slate-200">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-700">{product.brandName}</span>
              <span aria-hidden="true">·</span>
              <span>{product.category}</span>
              {product.isArchived && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 font-medium">Archived</span>
                </>
              )}
            </div>
            <h2
              id="product-detail-title"
              className="mt-1 text-xl font-semibold text-slate-900 truncate"
            >
              {product.productName}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-mono text-slate-800 font-medium">
                Order Code: {product.orderCode}
                <button
                  type="button"
                  onClick={handleCopyCode}
                  aria-label="Copy order code"
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-mono text-slate-500">{product.productCode}</span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-600">{product.status}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close product profile"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-6 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <button
                type="button"
                onClick={() => onEdit(product)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit Product</span>
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={() => onUpdateStockClick(product)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <span>Update Stock</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onExportSingle(product)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Excel</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            {canManage && (
              <button
                type="button"
                onClick={() => onArchive(product)}
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
              >
                <Archive className="h-3.5 w-3.5" />
                <span>{product.isArchived ? 'Restore' : 'Archive'}</span>
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() => onDelete(product)}
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Top Overview Grid */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-[200px_1fr]">
            <ProductImage
              src={product.imageUrl}
              alt={product.productName}
              className="aspect-[4/3] w-full rounded-lg object-cover"
            />
            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-slate-700">
                {product.description || 'No technical description recorded.'}
              </p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-xs">
                <div>
                  <span className="text-slate-500 block">Series / Model</span>
                  <span className="font-medium text-slate-900">
                    {product.series || '—'} · {product.model || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Interface / Spectrum</span>
                  <span className="font-medium text-slate-900">
                    {product.interfaceType || '—'} · {product.spectrum || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Supplier</span>
                  <span className="font-medium text-slate-900">{product.supplierName}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Country of Origin</span>
                  <span className="font-medium text-slate-900">
                    {product.countryOfOrigin || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Supplier Ref / Code</span>
                  <span className="font-mono text-slate-800">
                    {product.supplierProductCode || '—'}
                    {product.supplierReference ? ` · ${product.supplierReference}` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Datasheet</span>
                  {isSafeHttpUrl(product.datasheetUrl) ? (
                    <a
                      href={product.datasheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
                    >
                      <span>Open Datasheet</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <span className="text-slate-400">Not attached</span>
                  )}
                </div>
              </div>
              {product.note && (
                <div className="rounded-md bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600">
                  <span className="font-medium text-slate-800">Note: </span>
                  {product.note}
                </div>
              )}
            </div>
          </div>

          {/* Multi-Currency Pricing (strictly separate, never auto-converted) */}
          <section className="border-t border-slate-200 pt-5">
            <div className="flex items-baseline justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Latest Supplier List Prices
              </h3>
              <span className="text-xs text-slate-500">
                Currencies stored separately without auto-conversion
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(['EUR', 'USD', 'CNY'] as CurrencyCode[]).map((curr) => {
                const pv = product.prices[curr];
                return (
                  <div
                    key={curr}
                    className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-medium text-slate-700">List Price {curr}</span>
                      <span className="tabular-nums">{pv?.effectiveDate || 'No date'}</span>
                    </div>
                    <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
                      {formatCurrency(pv?.price, curr)}
                    </div>
                    <div className="mt-1.5 text-xs text-slate-500 truncate">
                      {pv?.previousPrice !== null && pv?.previousPrice !== undefined
                        ? `Previous: ${formatCurrency(pv.previousPrice, curr)}`
                        : 'No prior price recorded'}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400 truncate">
                      {pv?.sourceFileName || 'Not in price list'}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Independent Inventory & Availability */}
          <section className="border-t border-slate-200 pt-5">
            <div className="flex items-baseline justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Inventory &amp; Availability
              </h3>
              <span className="text-xs text-slate-500">
                Managed independently from supplier price lists
              </span>
            </div>
            <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 p-4 sm:grid-cols-4">
              <div>
                <span className="block text-xs text-slate-500">Status</span>
                <div className="mt-1">
                  <StockStatusText status={product.inventory.status} />
                </div>
              </div>
              <div>
                <span className="block text-xs text-slate-500">Stock Qty</span>
                <span className="mt-1 block font-mono text-base font-semibold tabular-nums text-slate-900">
                  {product.inventory.stockQuantity}
                </span>
              </div>
              <div>
                <span className="block text-xs text-slate-500">Reserved Qty</span>
                <span className="mt-1 block font-mono text-base font-semibold tabular-nums text-slate-700">
                  {product.inventory.reservedQuantity}
                </span>
              </div>
              <div>
                <span className="block text-xs text-slate-500">Available Qty</span>
                <span className="mt-1 block font-mono text-base font-semibold tabular-nums text-blue-700">
                  {product.inventory.availableQuantity}
                </span>
              </div>
              <div className="col-span-2">
                <span className="block text-xs text-slate-500">Warehouse / Source</span>
                <span className="mt-0.5 block text-xs font-medium text-slate-800">
                  {product.inventory.warehouse} · {product.inventory.stockSource || 'Manual'}
                </span>
              </div>
              <div className="col-span-2">
                <span className="block text-xs text-slate-500">Last Stock Update</span>
                <span className="mt-0.5 block font-mono text-xs text-slate-800 tabular-nums">
                  {product.inventory.lastStockUpdate || '—'}
                </span>
              </div>
              {product.inventory.remarks && (
                <div className="col-span-2 sm:col-span-4 border-t border-slate-100 pt-2 text-xs text-slate-600">
                  <span className="font-medium text-slate-800">Remarks: </span>
                  {product.inventory.remarks}
                </div>
              )}
            </div>
          </section>

          {/* Technical Specifications & Brand Custom Fields */}
          <section className="border-t border-slate-200 pt-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Technical Specifications
            </h3>
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <table className="w-full text-xs">
                <tbody className="divide-y divide-slate-100">
                  {Object.entries(product.specifications || {}).map(([k, v]) => (
                    <tr key={k}>
                      <td className="w-2/5 bg-slate-50 px-3.5 py-2 font-medium text-slate-600">
                        {k}
                      </td>
                      <td className="px-3.5 py-2 text-slate-900 font-mono">{v}</td>
                    </tr>
                  ))}
                  {brand?.customFields.map((cf) => (
                    <tr key={cf.key}>
                      <td className="w-2/5 bg-slate-50 px-3.5 py-2 font-medium text-slate-600">
                        {cf.label} ({brand.name})
                      </td>
                      <td className="px-3.5 py-2 text-slate-900">
                        {product.customFieldValues?.[cf.key] || '—'}
                      </td>
                    </tr>
                  ))}
                  {Object.keys(product.specifications || {}).length === 0 &&
                    (!brand || brand.customFields.length === 0) && (
                      <tr>
                        <td className="px-3.5 py-4 text-center text-slate-400" colSpan={2}>
                          No technical specifications recorded yet.
                        </td>
                      </tr>
                    )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Price History */}
          <section className="border-t border-slate-200 pt-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Historical Price Changes
            </h3>
            {productHistory.length === 0 ? (
              <p className="text-xs text-slate-500">
                No historical price revisions logged for this order code.
              </p>
            ) : (
              <div className="overflow-x-auto table-scroll rounded-lg border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-left text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 font-medium">Effective</th>
                      <th className="px-3 py-2 font-medium">Currency</th>
                      <th className="px-3 py-2 font-medium text-right">Previous</th>
                      <th className="px-3 py-2 font-medium text-right">New</th>
                      <th className="px-3 py-2 font-medium text-right">Change %</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">Source List</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {productHistory.map((h) => (
                      <tr key={h.id}>
                        <td className="px-3 py-2 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {h.newEffectiveDate}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-700">{h.currency}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-500">
                          {formatCurrency(h.previousPrice, h.currency)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-medium text-slate-900">
                          {formatCurrency(h.newPrice, h.currency)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                          {formatPercentChange(h.percentChange)}
                        </td>
                        <td className="px-3 py-2">
                          <ChangeTypeText type={h.changeType} />
                        </td>
                        <td className="px-3 py-2 text-slate-500 truncate max-w-[180px]">
                          {h.sourcePriceList}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
