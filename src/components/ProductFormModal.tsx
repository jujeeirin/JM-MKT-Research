import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type {
  BrandRecord,
  InventoryStatus,
  ProductRecord,
  ProductStatus,
  SupplierRecord,
} from '../types/pim.ts';
import { normalizeOrderCode } from '../utils/pimLogic.ts';

export interface ProductFormData {
  id?: number;
  productCode: string;
  brandId: number;
  supplierId: number | null;
  productName: string;
  series: string;
  model: string;
  orderCode: string;
  category: string;
  subcategory: string;
  description: string;
  interfaceType: string;
  spectrum: string;
  note: string;
  status: ProductStatus;
  supplierProductCode: string;
  countryOfOrigin: string;
  supplierReference: string;
  datasheetUrl: string;
  imageUrl: string;
  priceEUR: string;
  priceUSD: string;
  priceCNY: string;
  effectiveDate: string;
  stockStatus: InventoryStatus;
  stockQuantity: number;
  reservedQuantity: number;
  warehouse: string;
  specificationsText: string;
  customFieldValues: Record<string, string>;
}

interface ProductFormModalProps {
  open: boolean;
  editingProduct: ProductRecord | null;
  brands: BrandRecord[];
  suppliers: SupplierRecord[];
  onClose: () => void;
  onSave: (data: ProductFormData) => Promise<void>;
}

const INVENTORY_STATUSES: InventoryStatus[] = [
  'In Stock',
  'Low Stock',
  'Out of Stock',
  'On Order',
  'Supplier Stock',
  'Need to Check',
  'Discontinued',
];

export function ProductFormModal({
  open,
  editingProduct,
  brands,
  suppliers,
  onClose,
  onSave,
}: ProductFormModalProps) {
  const [form, setForm] = useState<ProductFormData>({
    productCode: '',
    brandId: brands[0]?.id ?? 1,
    supplierId: suppliers[0]?.id ?? null,
    productName: '',
    series: '',
    model: '',
    orderCode: '',
    category: 'Area Scan Cameras',
    subcategory: '',
    description: '',
    interfaceType: '',
    spectrum: '',
    note: '',
    status: 'Active',
    supplierProductCode: '',
    countryOfOrigin: '',
    supplierReference: '',
    datasheetUrl: '',
    imageUrl: '',
    priceEUR: '',
    priceUSD: '',
    priceCNY: '',
    effectiveDate: new Date().toISOString().slice(0, 10),
    stockStatus: 'Need to Check',
    stockQuantity: 0,
    reservedQuantity: 0,
    warehouse: 'Singapore Main Warehouse',
    specificationsText: '',
    customFieldValues: {},
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingProduct) {
      const specsLines = Object.entries(editingProduct.specifications || {})
        .map(([k, v]) => `${k}: ${v}`)
        .join('\n');
      setForm({
        id: editingProduct.id,
        productCode: editingProduct.productCode,
        brandId: editingProduct.brandId,
        supplierId: editingProduct.supplierId,
        productName: editingProduct.productName,
        series: editingProduct.series,
        model: editingProduct.model,
        orderCode: editingProduct.orderCode,
        category: editingProduct.category,
        subcategory: editingProduct.subcategory,
        description: editingProduct.description,
        interfaceType: editingProduct.interfaceType,
        spectrum: editingProduct.spectrum,
        note: editingProduct.note,
        status: editingProduct.status,
        supplierProductCode: editingProduct.supplierProductCode,
        countryOfOrigin: editingProduct.countryOfOrigin,
        supplierReference: editingProduct.supplierReference,
        datasheetUrl: editingProduct.datasheetUrl,
        imageUrl: editingProduct.imageUrl,
        priceEUR:
          editingProduct.prices.EUR?.price !== null &&
          editingProduct.prices.EUR?.price !== undefined
            ? String(editingProduct.prices.EUR.price)
            : '',
        priceUSD:
          editingProduct.prices.USD?.price !== null &&
          editingProduct.prices.USD?.price !== undefined
            ? String(editingProduct.prices.USD.price)
            : '',
        priceCNY:
          editingProduct.prices.CNY?.price !== null &&
          editingProduct.prices.CNY?.price !== undefined
            ? String(editingProduct.prices.CNY.price)
            : '',
        effectiveDate:
          editingProduct.prices.EUR?.effectiveDate ||
          editingProduct.prices.USD?.effectiveDate ||
          new Date().toISOString().slice(0, 10),
        stockStatus: editingProduct.inventory.status,
        stockQuantity: editingProduct.inventory.stockQuantity,
        reservedQuantity: editingProduct.inventory.reservedQuantity,
        warehouse: editingProduct.inventory.warehouse,
        specificationsText: specsLines,
        customFieldValues: { ...(editingProduct.customFieldValues || {}) },
      });
    } else {
      setForm({
        productCode: '',
        brandId: brands[0]?.id ?? 1,
        supplierId: brands[0]?.supplierId ?? suppliers[0]?.id ?? null,
        productName: '',
        series: '',
        model: '',
        orderCode: '',
        category: brands[0]?.categories[0] ?? 'Area Scan Cameras',
        subcategory: '',
        description: '',
        interfaceType: '',
        spectrum: '',
        note: '',
        status: 'Active',
        supplierProductCode: '',
        countryOfOrigin: '',
        supplierReference: '',
        datasheetUrl: '',
        imageUrl: '',
        priceEUR: '',
        priceUSD: '',
        priceCNY: '',
        effectiveDate: new Date().toISOString().slice(0, 10),
        stockStatus: 'Need to Check',
        stockQuantity: 0,
        reservedQuantity: 0,
        warehouse: 'Singapore Main Warehouse',
        specificationsText: '',
        customFieldValues: {},
      });
    }
  }, [open, editingProduct, brands, suppliers]);

  if (!open) return null;

  const selectedBrand = brands.find((b) => b.id === form.brandId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const orderCode = normalizeOrderCode(form.orderCode);
    if (!orderCode) {
      setError('Order Code / Part Number is required (leading zeros are preserved).');
      return;
    }
    if (!form.productName.trim()) {
      setError('Product Name is required.');
      return;
    }
    if (!form.category.trim()) {
      setError('Product Category is required.');
      return;
    }
    setSaving(true);
    try {
      await onSave({ ...form, orderCode });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-form-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="product-form-title" className="text-lg font-semibold text-slate-900">
            {editingProduct ? 'Edit Product Record' : 'Add New Product'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product form"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pf-brand" className="block text-xs font-medium text-slate-700 mb-1">
                Brand *
              </label>
              <select
                id="pf-brand"
                value={form.brandId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  const br = brands.find((b) => b.id === id);
                  setForm((f) => ({
                    ...f,
                    brandId: id,
                    supplierId: br?.supplierId ?? f.supplierId,
                  }));
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pf-supplier" className="block text-xs font-medium text-slate-700 mb-1">
                Supplier
              </label>
              <select
                id="pf-supplier"
                value={form.supplierId ?? ''}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    supplierId: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="">Unassigned</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="pf-name" className="block text-xs font-medium text-slate-700 mb-1">
                Product Name *
              </label>
              <input
                id="pf-name"
                type="text"
                value={form.productName}
                onChange={(e) => setForm((f) => ({ ...f, productName: e.target.value }))}
                placeholder="e.g., allPIXA neo 4k GigE Color"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pf-order-code" className="block text-xs font-medium text-slate-700 mb-1">
                Order Code / Part Number (Text) *
              </label>
              <input
                id="pf-order-code"
                type="text"
                value={form.orderCode}
                onChange={(e) => setForm((f) => ({ ...f, orderCode: e.target.value }))}
                placeholder="e.g., 0014892-B"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <span className="mt-0.5 block text-[11px] text-slate-500">
                Stored as text — leading zeros and special characters are preserved.
              </span>
            </div>

            <div>
              <label htmlFor="pf-model" className="block text-xs font-medium text-slate-700 mb-1">
                Model
              </label>
              <input
                id="pf-model"
                type="text"
                value={form.model}
                onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
                placeholder="e.g., CP000110-00"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pf-category" className="block text-xs font-medium text-slate-700 mb-1">
                Category *
              </label>
              <input
                id="pf-category"
                type="text"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                placeholder="e.g., Line Scan Cameras"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pf-series" className="block text-xs font-medium text-slate-700 mb-1">
                Product Series
              </label>
              <input
                id="pf-series"
                type="text"
                value={form.series}
                onChange={(e) => setForm((f) => ({ ...f, series: e.target.value }))}
                placeholder="e.g., Alvium 1800"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pf-interface" className="block text-xs font-medium text-slate-700 mb-1">
                Interface
              </label>
              <input
                id="pf-interface"
                type="text"
                value={form.interfaceType}
                onChange={(e) => setForm((f) => ({ ...f, interfaceType: e.target.value }))}
                placeholder="e.g., GigE Vision, USB3 Vision, CXP-12"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pf-spectrum" className="block text-xs font-medium text-slate-700 mb-1">
                Spectrum
              </label>
              <input
                id="pf-spectrum"
                type="text"
                value={form.spectrum}
                onChange={(e) => setForm((f) => ({ ...f, spectrum: e.target.value }))}
                placeholder="e.g., Color, Mono, SWIR, LWIR Thermal"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pf-origin" className="block text-xs font-medium text-slate-700 mb-1">
                Country of Origin
              </label>
              <input
                id="pf-origin"
                type="text"
                value={form.countryOfOrigin}
                onChange={(e) => setForm((f) => ({ ...f, countryOfOrigin: e.target.value }))}
                placeholder="e.g., Germany"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pf-status" className="block text-xs font-medium text-slate-700 mb-1">
                Product Status
              </label>
              <select
                id="pf-status"
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value as ProductStatus }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="Active">Active</option>
                <option value="EOL">EOL</option>
                <option value="Discontinued">Discontinued</option>
                <option value="Archived">Archived</option>
              </select>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold text-slate-800 mb-3">
              List Prices (stored independently by currency)
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="pf-eur" className="block text-xs font-medium text-slate-600 mb-1">
                  EUR Price (€)
                </label>
                <input
                  id="pf-eur"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.priceEUR}
                  onChange={(e) => setForm((f) => ({ ...f, priceEUR: e.target.value }))}
                  placeholder="Leave blank if missing"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="pf-usd" className="block text-xs font-medium text-slate-600 mb-1">
                  USD Price ($)
                </label>
                <input
                  id="pf-usd"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.priceUSD}
                  onChange={(e) => setForm((f) => ({ ...f, priceUSD: e.target.value }))}
                  placeholder="Leave blank if missing"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="pf-cny" className="block text-xs font-medium text-slate-600 mb-1">
                  CNY Price (¥)
                </label>
                <input
                  id="pf-cny"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.priceCNY}
                  onChange={(e) => setForm((f) => ({ ...f, priceCNY: e.target.value }))}
                  placeholder="Leave blank if missing"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {!editingProduct && (
            <div className="border-t border-slate-100 pt-4">
              <h3 className="text-xs font-semibold text-slate-800 mb-3">
                Initial Inventory Status (independent from pricing)
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="pf-inv-status" className="block text-xs font-medium text-slate-600 mb-1">
                    Stock Status
                  </label>
                  <select
                    id="pf-inv-status"
                    value={form.stockStatus}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, stockStatus: e.target.value as InventoryStatus }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {INVENTORY_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="pf-inv-qty" className="block text-xs font-medium text-slate-600 mb-1">
                    Stock Quantity
                  </label>
                  <input
                    id="pf-inv-qty"
                    type="number"
                    min="0"
                    value={form.stockQuantity}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, stockQuantity: Number(e.target.value) || 0 }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="pf-warehouse" className="block text-xs font-medium text-slate-600 mb-1">
                    Warehouse
                  </label>
                  <input
                    id="pf-warehouse"
                    type="text"
                    value={form.warehouse}
                    onChange={(e) => setForm((f) => ({ ...f, warehouse: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {selectedBrand && selectedBrand.customFields.length > 0 && (
            <div className="border-t border-slate-100 pt-4">
              <h3 className="text-xs font-semibold text-slate-800 mb-3">
                {selectedBrand.name} Custom Fields
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {selectedBrand.customFields.map((cf) => (
                  <div key={cf.key}>
                    <label
                      htmlFor={`cf-${cf.key}`}
                      className="block text-xs font-medium text-slate-600 mb-1"
                    >
                      {cf.label}
                    </label>
                    {cf.type === 'select' && cf.options ? (
                      <select
                        id={`cf-${cf.key}`}
                        value={form.customFieldValues[cf.key] ?? ''}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            customFieldValues: { ...f.customFieldValues, [cf.key]: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Select...</option>
                        {cf.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id={`cf-${cf.key}`}
                        type={cf.type === 'number' ? 'number' : 'text'}
                        value={form.customFieldValues[cf.key] ?? ''}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            customFieldValues: { ...f.customFieldValues, [cf.key]: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4">
            <div>
              <label htmlFor="pf-desc" className="block text-xs font-medium text-slate-700 mb-1">
                Product Description
              </label>
              <textarea
                id="pf-desc"
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="pf-specs" className="block text-xs font-medium text-slate-700 mb-1">
                Technical Specifications (one per line: Key: Value)
              </label>
              <textarea
                id="pf-specs"
                rows={3}
                value={form.specificationsText}
                onChange={(e) => setForm((f) => ({ ...f, specificationsText: e.target.value }))}
                placeholder={'Resolution: 4096 x 2 px\nPixel Size: 7.0 µm'}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="pf-note" className="block text-xs font-medium text-slate-700 mb-1">
                Note
              </label>
              <input
                id="pf-note"
                type="text"
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingProduct ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
