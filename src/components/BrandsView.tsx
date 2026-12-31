import { useState, type FormEvent } from 'react';
import { Edit3, Plus, X } from 'lucide-react';
import type {
  BrandRecord,
  CustomFieldDefinition,
  ProductRecord,
  SupplierRecord,
  UserRole,
} from '../types/pim.ts';

interface BrandsViewProps {
  brands: BrandRecord[];
  suppliers: SupplierRecord[];
  products: ProductRecord[];
  userRole: UserRole;
  onSaveBrand: (data: {
    id?: number;
    name: string;
    supplierId: number | null;
    categories: string[];
    customFields: CustomFieldDefinition[];
    description: string;
  }) => Promise<void>;
  onFilterByBrand: (brandName: string) => void;
}

export function BrandsView({
  brands,
  suppliers,
  products,
  userRole,
  onSaveBrand,
  onFilterByBrand,
}: BrandsViewProps) {
  const canManage = userRole === 'ADMIN' || userRole === 'MARKETING';
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BrandRecord | null>(null);
  const [name, setName] = useState('');
  const [supplierId, setSupplierId] = useState<number | null>(suppliers[0]?.id ?? null);
  const [categoriesText, setCategoriesText] = useState('');
  const [customFieldsText, setCustomFieldsText] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setSupplierId(suppliers[0]?.id ?? null);
    setCategoriesText('Area Scan Cameras, Accessories');
    setCustomFieldsText('sensor_format | Sensor Format | text\nlens_mount | Lens Mount | text');
    setDescription('');
    setError('');
    setModalOpen(true);
  };

  const openEdit = (b: BrandRecord) => {
    setEditing(b);
    setName(b.name);
    setSupplierId(b.supplierId);
    setCategoriesText(b.categories.join(', '));
    setCustomFieldsText(
      b.customFields
        .map((cf) => `${cf.key} | ${cf.label} | ${cf.type}`)
        .join('\n'),
    );
    setDescription(b.description);
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Brand name is required.');
      return;
    }
    const categories = categoriesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const customFields: CustomFieldDefinition[] = customFieldsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [rawKey, rawLabel, rawType] = line.split('|').map((s) => s.trim());
        const key = (rawKey || rawLabel || 'field').toLowerCase().replace(/[^a-z0-9_]+/g, '_');
        const label = rawLabel || rawKey || key;
        const type: 'text' | 'number' | 'select' =
          rawType === 'number' ? 'number' : 'text';
        return { key, label, type };
      });

    setSaving(true);
    try {
      await onSaveBrand({
        id: editing?.id,
        name: name.trim(),
        supplierId,
        categories,
        customFields,
        description: description.trim(),
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save brand.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Multi-Brand Configuration ({brands.length})
          </h2>
          <p className="text-xs text-slate-500">
            Add unlimited brands and configure brand-specific custom product fields without modifying application code.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Brand</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {brands.map((b) => {
          const sup = suppliers.find((s) => s.id === b.supplierId);
          const count = products.filter((p) => p.brandId === b.id && !p.isArchived).length;
          return (
            <article
              key={b.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{b.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {sup?.name ?? 'Unassigned supplier'}
                    </p>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openEdit(b)}
                      aria-label={`Edit ${b.name}`}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <p className="mt-2.5 text-xs text-slate-600 line-clamp-2">
                  {b.description || 'No description provided.'}
                </p>

                <dl className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Associated Products</dt>
                    <dd className="font-mono font-semibold tabular-nums text-slate-900">{count}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Categories</dt>
                    <dd className="text-right text-slate-700 truncate max-w-[180px]">
                      {b.categories.join(', ') || '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Custom Fields</dt>
                    <dd className="font-mono tabular-nums text-slate-700">
                      {b.customFields.length}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Latest Price List</dt>
                    <dd className="text-right text-slate-700 truncate max-w-[180px]">
                      {b.latestPriceListEffectiveDate || '—'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3 flex items-center justify-between text-xs">
                <span className="text-slate-400 truncate max-w-[170px]">
                  {b.latestPriceListName || 'No list uploaded'}
                </span>
                <button
                  type="button"
                  onClick={() => onFilterByBrand(b.name)}
                  className="font-medium text-blue-700 hover:underline whitespace-nowrap"
                >
                  Search Products
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="brand-modal-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 id="brand-modal-title" className="text-base font-semibold text-slate-900">
                {editing ? `Edit Brand: ${editing.name}` : 'Add New Brand'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close brand modal"
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="br-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Brand Name *
                </label>
                <input
                  id="br-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="br-sup" className="block text-xs font-medium text-slate-700 mb-1">
                  Primary Supplier
                </label>
                <select
                  id="br-sup"
                  value={supplierId ?? ''}
                  onChange={(e) => setSupplierId(e.target.value ? Number(e.target.value) : null)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Unassigned</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="br-cats" className="block text-xs font-medium text-slate-700 mb-1">
                  Product Categories (comma-separated)
                </label>
                <input
                  id="br-cats"
                  type="text"
                  value={categoriesText}
                  onChange={(e) => setCategoriesText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="br-fields" className="block text-xs font-medium text-slate-700 mb-1">
                  Brand-Specific Custom Fields (key | Label | text/number)
                </label>
                <textarea
                  id="br-fields"
                  rows={3}
                  value={customFieldsText}
                  onChange={(e) => setCustomFieldsText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label htmlFor="br-desc" className="block text-xs font-medium text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  id="br-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              {error && <p className="text-xs text-red-700">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
                >
                  {saving ? 'Saving...' : 'Save Brand'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
