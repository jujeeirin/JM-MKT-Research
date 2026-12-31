import { useState, type FormEvent } from 'react';
import { Edit3, ExternalLink, Plus, X } from 'lucide-react';
import type {
  BrandRecord,
  PriceListRecord,
  ProductRecord,
  SupplierRecord,
  UserRole,
} from '../types/pim.ts';
import { isSafeHttpUrl } from '../utils/pimLogic.ts';

interface SuppliersViewProps {
  suppliers: SupplierRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
  priceLists: PriceListRecord[];
  userRole: UserRole;
  onSaveSupplier: (data: {
    id?: number;
    name: string;
    code: string;
    country: string;
    contactName: string;
    contactEmail: string;
    website: string;
    notes: string;
  }) => Promise<void>;
}

export function SuppliersView({
  suppliers,
  brands,
  products,
  priceLists,
  userRole,
  onSaveSupplier,
}: SuppliersViewProps) {
  const canManage = userRole === 'ADMIN' || userRole === 'MARKETING';
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierRecord | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [country, setCountry] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setCode('');
    setCountry('');
    setContactName('');
    setContactEmail('');
    setWebsite('');
    setNotes('');
    setError('');
    setModalOpen(true);
  };

  const openEdit = (s: SupplierRecord) => {
    setEditing(s);
    setName(s.name);
    setCode(s.code);
    setCountry(s.country);
    setContactName(s.contactName);
    setContactEmail(s.contactEmail);
    setWebsite(s.website);
    setNotes(s.notes);
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Supplier name is required.');
      return;
    }
    setSaving(true);
    try {
      await onSaveSupplier({
        id: editing?.id,
        name: name.trim(),
        code: code.trim(),
        country: country.trim(),
        contactName: contactName.trim(),
        contactEmail: contactEmail.trim(),
        website: website.trim(),
        notes: notes.trim(),
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save supplier.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Supplier Directory ({suppliers.length})
          </h2>
          <p className="text-xs text-slate-500">
            One supplier can distribute multiple brands and supply separate regional price lists.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Supplier</span>
          </button>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-left text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-medium">Supplier</th>
                <th className="px-3 py-2.5 font-medium">Code</th>
                <th className="px-3 py-2.5 font-medium">Country</th>
                <th className="px-3 py-2.5 font-medium">Brands Covered</th>
                <th className="px-3 py-2.5 font-medium text-right">Products</th>
                <th className="px-3 py-2.5 font-medium text-right">Price Lists</th>
                <th className="px-3 py-2.5 font-medium">Contact</th>
                <th className="px-4 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {suppliers.map((s) => {
                const supBrands = brands.filter((b) => b.supplierId === s.id).map((b) => b.name);
                const prodCount = products.filter((p) => p.supplierId === s.id && !p.isArchived).length;
                const plCount = priceLists.filter((pl) => pl.supplierId === s.id).length;
                return (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900 block">{s.name}</span>
                      {isSafeHttpUrl(s.website) && (
                        <a
                          href={s.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-blue-700 hover:underline mt-0.5"
                        >
                          <span>{s.website.replace(/^https?:\/\//, '')}</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-600 whitespace-nowrap">
                      {s.code || '—'}
                    </td>
                    <td className="px-3 py-3 text-slate-700 whitespace-nowrap">
                      {s.country || '—'}
                    </td>
                    <td className="px-3 py-3 text-slate-700">
                      {supBrands.length > 0 ? supBrands.join(', ') : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-800">
                      {prodCount}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-800">
                      {plCount}
                    </td>
                    <td className="px-3 py-3">
                      <span className="block text-slate-800">{s.contactName || '—'}</span>
                      <span className="block text-[11px] text-slate-500">
                        {s.contactEmail || ''}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          aria-label={`Edit ${s.name}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-blue-700"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="supplier-modal-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 id="supplier-modal-title" className="text-base font-semibold text-slate-900">
                {editing ? `Edit Supplier` : 'Add New Supplier'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close supplier modal"
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="sp-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Supplier Name *
                  </label>
                  <input
                    id="sp-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="sp-code" className="block text-xs font-medium text-slate-700 mb-1">
                    Supplier Code
                  </label>
                  <input
                    id="sp-code"
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="sp-country" className="block text-xs font-medium text-slate-700 mb-1">
                    Country
                  </label>
                  <input
                    id="sp-country"
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="sp-contact" className="block text-xs font-medium text-slate-700 mb-1">
                    Contact Name
                  </label>
                  <input
                    id="sp-contact"
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="sp-email" className="block text-xs font-medium text-slate-700 mb-1">
                    Contact Email
                  </label>
                  <input
                    id="sp-email"
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="sp-web" className="block text-xs font-medium text-slate-700 mb-1">
                    Website
                  </label>
                  <input
                    id="sp-web"
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="sp-notes" className="block text-xs font-medium text-slate-700 mb-1">
                    Notes
                  </label>
                  <textarea
                    id="sp-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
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
                  {saving ? 'Saving...' : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
