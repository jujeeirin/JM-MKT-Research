import { useMemo, useState, type FormEvent } from 'react';
import { Edit3, X } from 'lucide-react';
import type { InventoryStatus, ProductRecord, UserRole } from '../types/pim.ts';
import { computeAvailableQuantity } from '../utils/pimLogic.ts';
import { StockStatusText } from './StatusText.tsx';

interface InventoryViewProps {
  products: ProductRecord[];
  userRole: UserRole;
  editingProduct: ProductRecord | null;
  onSelectEdit: (product: ProductRecord | null) => void;
  onSaveInventory: (
    productId: number,
    data: {
      warehouse: string;
      stockQuantity: number;
      reservedQuantity: number;
      status: InventoryStatus;
      stockSource: string;
      remarks: string;
    },
  ) => Promise<void>;
}

const ALL_STATUSES: InventoryStatus[] = [
  'In Stock',
  'Low Stock',
  'Out of Stock',
  'On Order',
  'Supplier Stock',
  'Need to Check',
  'Discontinued',
];

export function InventoryView({
  products,
  userRole,
  editingProduct,
  onSelectEdit,
  onSaveInventory,
}: InventoryViewProps) {
  const canManage = userRole === 'ADMIN' || userRole === 'MARKETING';
  const [statusFilter, setStatusFilter] = useState<'' | InventoryStatus>('');
  const [query, setQuery] = useState('');

  const [warehouse, setWarehouse] = useState('Singapore Main Warehouse');
  const [stockQty, setStockQty] = useState(0);
  const [reservedQty, setReservedQty] = useState(0);
  const [status, setStatus] = useState<InventoryStatus>('In Stock');
  const [stockSource, setStockSource] = useState('Manual Update');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const openEditor = (p: ProductRecord) => {
    setWarehouse(p.inventory.warehouse || 'Singapore Main Warehouse');
    setStockQty(p.inventory.stockQuantity);
    setReservedQty(p.inventory.reservedQuantity);
    setStatus(p.inventory.status);
    setStockSource(p.inventory.stockSource || 'Manual Update');
    setRemarks(p.inventory.remarks || '');
    onSelectEdit(p);
  };

  // Sync when triggered from ProductDetailModal
  const activeEdit = editingProduct;
  const [syncedId, setSyncedId] = useState<number | null>(null);
  if (activeEdit && activeEdit.id !== syncedId) {
    setSyncedId(activeEdit.id);
    setWarehouse(activeEdit.inventory.warehouse || 'Singapore Main Warehouse');
    setStockQty(activeEdit.inventory.stockQuantity);
    setReservedQty(activeEdit.inventory.reservedQuantity);
    setStatus(activeEdit.inventory.status);
    setStockSource(activeEdit.inventory.stockSource || 'Manual Update');
    setRemarks(activeEdit.inventory.remarks || '');
  } else if (!activeEdit && syncedId !== null) {
    setSyncedId(null);
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (p.isArchived) return false;
      if (statusFilter && p.inventory.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.orderCode.toLowerCase().includes(q) ||
        p.productName.toLowerCase().includes(q) ||
        p.brandName.toLowerCase().includes(q) ||
        p.inventory.warehouse.toLowerCase().includes(q)
      );
    });
  }, [products, query, statusFilter]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeEdit) return;
    setSaving(true);
    try {
      await onSaveInventory(activeEdit.id, {
        warehouse: warehouse.trim() || 'Singapore Main Warehouse',
        stockQuantity: stockQty,
        reservedQuantity: reservedQty,
        status,
        stockSource: stockSource.trim() || 'Manual Update',
        remarks: remarks.trim(),
      });
      onSelectEdit(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Inventory &amp; Availability
            </h2>
            <p className="text-xs text-slate-500">
              Stock quantities are tracked independently from supplier price lists. Appearing in a price list does not indicate stock availability.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              aria-label="Filter inventory"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search order code or product..."
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <select
              aria-label="Filter by inventory status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as '' | InventoryStatus)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              <option value="">All Statuses</option>
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-left text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-medium">Product ID</th>
                <th className="px-3 py-2.5 font-medium">Order Code</th>
                <th className="px-3 py-2.5 font-medium">Brand / Product</th>
                <th className="px-3 py-2.5 font-medium">Warehouse</th>
                <th className="px-3 py-2.5 font-medium text-right">Stock Qty</th>
                <th className="px-3 py-2.5 font-medium text-right">Reserved</th>
                <th className="px-3 py-2.5 font-medium text-right">Available</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Last Update</th>
                <th className="px-3 py-2.5 font-medium">Source / Remarks</th>
                <th className="px-4 py-2.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                    {p.productCode}
                  </td>
                  <td className="px-3 py-2.5 font-mono font-medium text-slate-900 whitespace-nowrap">
                    {p.orderCode}
                  </td>
                  <td className="px-3 py-2.5 max-w-[210px] truncate">
                    <span className="font-medium text-slate-900">{p.productName}</span>
                    <span className="block text-[11px] text-slate-500">{p.brandName}</span>
                  </td>
                  <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                    {p.inventory.warehouse}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                    {p.inventory.stockQuantity}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">
                    {p.inventory.reservedQuantity}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-blue-700">
                    {p.inventory.availableQuantity}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <StockStatusText status={p.inventory.status} />
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {p.inventory.lastStockUpdate || '—'}
                  </td>
                  <td className="px-3 py-2.5 text-slate-500 max-w-[200px] truncate">
                    {p.inventory.remarks || p.inventory.stockSource || '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => openEditor(p)}
                        aria-label={`Update stock for ${p.orderCode}`}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Update</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {activeEdit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="inv-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 id="inv-modal-title" className="text-base font-semibold text-slate-900">
                  Update Stock Record
                </h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  {activeEdit.orderCode} · {activeEdit.productName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectEdit(null)}
                aria-label="Close stock update dialog"
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <div>
                <label htmlFor="inv-wh" className="block text-xs font-medium text-slate-700 mb-1">
                  Warehouse / Location
                </label>
                <input
                  id="inv-wh"
                  type="text"
                  value={warehouse}
                  onChange={(e) => setWarehouse(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="inv-qty" className="block text-xs font-medium text-slate-700 mb-1">
                    Stock Qty
                  </label>
                  <input
                    id="inv-qty"
                    type="number"
                    min="0"
                    value={stockQty}
                    onChange={(e) => setStockQty(Number(e.target.value) || 0)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="inv-res" className="block text-xs font-medium text-slate-700 mb-1">
                    Reserved
                  </label>
                  <input
                    id="inv-res"
                    type="number"
                    min="0"
                    value={reservedQty}
                    onChange={(e) => setReservedQty(Number(e.target.value) || 0)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1">Available</span>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs font-semibold tabular-nums text-blue-700">
                    {computeAvailableQuantity(stockQty, reservedQty)}
                  </div>
                </div>
              </div>
              <div>
                <label htmlFor="inv-st" className="block text-xs font-medium text-slate-700 mb-1">
                  Inventory Status
                </label>
                <select
                  id="inv-st"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as InventoryStatus)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  {ALL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="inv-src" className="block text-xs font-medium text-slate-700 mb-1">
                  Stock Source
                </label>
                <input
                  id="inv-src"
                  type="text"
                  value={stockSource}
                  onChange={(e) => setStockSource(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="inv-rem" className="block text-xs font-medium text-slate-700 mb-1">
                  Remarks
                </label>
                <textarea
                  id="inv-rem"
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => onSelectEdit(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
                >
                  {saving ? 'Saving...' : 'Save Stock Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
