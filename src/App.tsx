import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  ArrowLeftRight,
  Building2,
  Database,
  FileSpreadsheet,
  GitCompareArrows,
  History,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Package,
  Search,
  Settings,
  Tag,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut } from './lib/firebase.ts';
import { buildSeedState } from './data/seedData.ts';
import type {
  CustomFieldDefinition,
  InventoryStatus,
  MatchedImportItem,
  NavSection,
  PimWorkspaceState,
  PriceHistoryRecord,
  ProductRecord,
  UserRole,
} from './types/pim.ts';
import {
  calculatePriceDiff,
  computeAvailableQuantity,
  normalizeOrderCode,
} from './utils/pimLogic.ts';
import {
  ALL_EXPORT_COLUMNS,
  exportPriceHistoryWorkbook,
  exportProductsWorkbook,
} from './utils/spreadsheet.ts';
import { AuthModal } from './components/AuthModal.tsx';
import { BrandsView } from './components/BrandsView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { ImportExportView } from './components/ImportExportView.tsx';
import { InventoryView } from './components/InventoryView.tsx';
import { PriceComparisonView } from './components/PriceComparisonView.tsx';
import { PriceListManagementView } from './components/PriceListManagementView.tsx';
import { ProductDetailModal } from './components/ProductDetailModal.tsx';
import { ProductFormModal, type ProductFormData } from './components/ProductFormModal.tsx';
import { ProductMasterView } from './components/ProductMasterView.tsx';
import { ProductSearchView } from './components/ProductSearchView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { SuppliersView } from './components/SuppliersView.tsx';

const NAV_ITEMS: { id: NavSection; label: string; Icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { id: 'search', label: 'Product Search', Icon: Search },
  { id: 'products', label: 'Product Master', Icon: Database },
  { id: 'brands', label: 'Brand Management', Icon: Tag },
  { id: 'suppliers', label: 'Supplier Management', Icon: Building2 },
  { id: 'pricelists', label: 'Price List Management', Icon: FileSpreadsheet },
  { id: 'comparison', label: 'Price Comparison', Icon: GitCompareArrows },
  { id: 'inventory', label: 'Inventory & Availability', Icon: Package },
  { id: 'import-export', label: 'Import / Export Center', Icon: ArrowLeftRight },
  { id: 'history', label: 'Update History', Icon: History },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

export default function App() {
  const [section, setSection] = useState<NavSection>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [state, setState] = useState<PimWorkspaceState>(() => buildSeedState());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [activeProductId, setActiveProductId] = useState<number | null>(null);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [inventoryEditProduct, setInventoryEditProduct] = useState<ProductRecord | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<UserRole>('ADMIN'); // Preview mode allows testing workflows locally
  const [isLiveDb, setIsLiveDb] = useState(false);
  const [loadingDb, setLoadingDb] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3400);
  }, []);

  const loadLiveWorkspace = useCallback(async () => {
    setLoadingDb(true);
    try {
      const meRes = await authFetch('/api/me');
      if (!meRes.ok) throw new Error('Unable to verify session.');
      const me = await meRes.json();
      setUserEmail(me.email);
      setUserRole(me.role as UserRole);

      const wsRes = await authFetch('/api/workspace');
      if (!wsRes.ok) throw new Error('Unable to load database records.');
      const wsData = (await wsRes.json()) as PimWorkspaceState;
      setState(wsData);
      setIsLiveDb(true);
    } catch (err) {
      console.error('Failed to sync live database:', err);
      showToast('Signed in, but could not load live database right now.');
    } finally {
      setLoadingDb(false);
    }
  }, [showToast]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        void loadLiveWorkspace();
      } else {
        setUserEmail(null);
        setIsLiveDb(false);
        setUserRole('ADMIN');
      }
    });
    return () => unsub();
  }, [loadLiveWorkspace]);

  const activeProduct = state.products.find((p) => p.id === activeProductId) ?? null;
  const activeBrand = activeProduct
    ? state.brands.find((b) => b.id === activeProduct.brandId)
    : undefined;

  const pushLocalAudit = (entry: Omit<PimWorkspaceState['auditLogs'][number], 'id' | 'createdAt'>) => {
    setState((prev) => ({
      ...prev,
      auditLogs: [
        {
          ...entry,
          id: Date.now(),
          createdAt: new Date().toISOString(),
        },
        ...prev.auditLogs,
      ],
    }));
  };

  const handleSaveProduct = async (data: ProductFormData) => {
    const specs: Record<string, string> = {};
    data.specificationsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((line) => {
        const idx = line.indexOf(':');
        if (idx > 0) {
          specs[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
        }
      });

    if (isLiveDb) {
      if (data.id) {
        const res = await authFetch(`/api/products/${data.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            ...data,
            specifications: specs,
            prices: {
              EUR: data.priceEUR === '' ? null : Number(data.priceEUR),
              USD: data.priceUSD === '' ? null : Number(data.priceUSD),
              CNY: data.priceCNY === '' ? null : Number(data.priceCNY),
            },
          }),
        });
        if (!res.ok) throw new Error((await res.json()).error || 'Update failed.');
      } else {
        const res = await authFetch('/api/products', {
          method: 'POST',
          body: JSON.stringify({ ...data, specifications: specs }),
        });
        if (!res.ok) throw new Error((await res.json()).error || 'Create failed.');
      }
      await loadLiveWorkspace();
      showToast(data.id ? 'Product updated in PostgreSQL.' : 'Product created in PostgreSQL.');
      return;
    }

    // Preview mode local state update
    const brand = state.brands.find((b) => b.id === data.brandId);
    const supplier = state.suppliers.find((s) => s.id === data.supplierId);
    const now = new Date().toISOString();
    const today = now.slice(0, 10);

    if (data.id) {
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === data.id
            ? {
                ...p,
                brandId: data.brandId,
                brandName: brand?.name ?? p.brandName,
                supplierId: data.supplierId,
                supplierName: supplier?.name ?? p.supplierName,
                productName: data.productName,
                series: data.series,
                model: data.model,
                orderCode: data.orderCode,
                category: data.category,
                description: data.description,
                interfaceType: data.interfaceType,
                spectrum: data.spectrum,
                note: data.note,
                status: data.status,
                countryOfOrigin: data.countryOfOrigin,
                specifications: specs,
                customFieldValues: data.customFieldValues,
                prices: {
                  EUR:
                    data.priceEUR !== ''
                      ? {
                          price: Number(data.priceEUR),
                          previousPrice: p.prices.EUR?.price ?? null,
                          effectiveDate: data.effectiveDate || today,
                          sourceFileName: 'Manual Edit',
                          supplierId: data.supplierId,
                          updatedAt: now,
                        }
                      : p.prices.EUR,
                  USD:
                    data.priceUSD !== ''
                      ? {
                          price: Number(data.priceUSD),
                          previousPrice: p.prices.USD?.price ?? null,
                          effectiveDate: data.effectiveDate || today,
                          sourceFileName: 'Manual Edit',
                          supplierId: data.supplierId,
                          updatedAt: now,
                        }
                      : p.prices.USD,
                  CNY:
                    data.priceCNY !== ''
                      ? {
                          price: Number(data.priceCNY),
                          previousPrice: p.prices.CNY?.price ?? null,
                          effectiveDate: data.effectiveDate || today,
                          sourceFileName: 'Manual Edit',
                          supplierId: data.supplierId,
                          updatedAt: now,
                        }
                      : p.prices.CNY,
                },
                updatedAt: now,
              }
            : p,
        ),
      }));
      pushLocalAudit({
        action: 'Product Updated',
        userEmail: userEmail || 'preview@jmvistec.com',
        userRole,
        entityType: 'product',
        entityId: String(data.id),
        relatedProductCode: data.orderCode,
        relatedProductName: data.productName,
        previousValue: '',
        newValue: data.orderCode,
        sourceFile: 'Manual Edit',
        details: 'Updated product record.',
      });
      showToast('Product updated (preview mode).');
    } else {
      const nextId = Math.max(0, ...state.products.map((p) => p.id)) + 1;
      const newProd: ProductRecord = {
        id: nextId,
        productCode: `JMV-${String(nextId).padStart(4, '0')}`,
        brandId: data.brandId,
        brandName: brand?.name ?? 'Unknown',
        supplierId: data.supplierId,
        supplierName: supplier?.name ?? 'Unassigned',
        productName: data.productName,
        series: data.series,
        model: data.model,
        orderCode: data.orderCode,
        category: data.category,
        subcategory: '',
        description: data.description,
        specifications: specs,
        interfaceType: data.interfaceType,
        spectrum: data.spectrum,
        note: data.note,
        status: data.status,
        supplierProductCode: data.orderCode,
        countryOfOrigin: data.countryOfOrigin,
        supplierReference: '',
        datasheetUrl: '',
        imageUrl: '',
        customFieldValues: data.customFieldValues,
        isArchived: false,
        prices: {
          ...(data.priceEUR !== '' && {
            EUR: {
              price: Number(data.priceEUR),
              previousPrice: null,
              effectiveDate: data.effectiveDate || today,
              sourceFileName: 'Manual Entry',
              supplierId: data.supplierId,
              updatedAt: now,
            },
          }),
          ...(data.priceUSD !== '' && {
            USD: {
              price: Number(data.priceUSD),
              previousPrice: null,
              effectiveDate: data.effectiveDate || today,
              sourceFileName: 'Manual Entry',
              supplierId: data.supplierId,
              updatedAt: now,
            },
          }),
          ...(data.priceCNY !== '' && {
            CNY: {
              price: Number(data.priceCNY),
              previousPrice: null,
              effectiveDate: data.effectiveDate || today,
              sourceFileName: 'Manual Entry',
              supplierId: data.supplierId,
              updatedAt: now,
            },
          }),
        },
        inventory: {
          productId: nextId,
          orderCode: data.orderCode,
          warehouse: data.warehouse,
          stockQuantity: data.stockQuantity,
          reservedQuantity: data.reservedQuantity,
          availableQuantity: computeAvailableQuantity(data.stockQuantity, data.reservedQuantity),
          status: data.stockStatus,
          lastStockUpdate: today,
          stockSource: 'Product Creation',
          remarks: '',
        },
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, products: [newProd, ...prev.products] }));
      pushLocalAudit({
        action: 'Product Created',
        userEmail: userEmail || 'preview@jmvistec.com',
        userRole,
        entityType: 'product',
        entityId: String(nextId),
        relatedProductCode: newProd.orderCode,
        relatedProductName: newProd.productName,
        previousValue: '—',
        newValue: `${newProd.brandName} / ${newProd.category}`,
        sourceFile: 'Manual Entry',
        details: 'Added product to master catalog.',
      });
      showToast(`Added ${newProd.productName} (${newProd.orderCode}).`);
    }
  };

  const handleArchiveProduct = async (product: ProductRecord) => {
    if (isLiveDb) {
      const res = await authFetch(`/api/products/${product.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isArchived: !product.isArchived }),
      });
      if (!res.ok) {
        showToast('Unable to archive product.');
        return;
      }
      await loadLiveWorkspace();
      showToast(product.isArchived ? 'Product restored.' : 'Product archived.');
      return;
    }
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === product.id ? { ...p, isArchived: !p.isArchived } : p,
      ),
    }));
    pushLocalAudit({
      action: 'Product Archived',
      userEmail: userEmail || 'preview@jmvistec.com',
      userRole,
      entityType: 'product',
      entityId: String(product.id),
      relatedProductCode: product.orderCode,
      relatedProductName: product.productName,
      previousValue: product.isArchived ? 'Archived' : 'Active',
      newValue: product.isArchived ? 'Active' : 'Archived',
      sourceFile: '',
      details: 'Toggled archive state.',
    });
    showToast(product.isArchived ? 'Product restored.' : 'Product archived.');
  };

  const handleDeleteProduct = async (product: ProductRecord) => {
    if (isLiveDb) {
      const res = await authFetch(`/api/products/${product.id}`, { method: 'DELETE' });
      if (!res.ok) {
        showToast('Delete requires Admin privileges.');
        return;
      }
      setActiveProductId(null);
      await loadLiveWorkspace();
      showToast(`Deleted ${product.orderCode}.`);
      return;
    }
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== product.id),
    }));
    setActiveProductId(null);
    pushLocalAudit({
      action: 'Product Deleted',
      userEmail: userEmail || 'preview@jmvistec.com',
      userRole,
      entityType: 'product',
      entityId: String(product.id),
      relatedProductCode: product.orderCode,
      relatedProductName: product.productName,
      previousValue: product.orderCode,
      newValue: 'Deleted',
      sourceFile: '',
      details: 'Removed product from preview catalog.',
    });
    showToast(`Deleted ${product.orderCode}.`);
  };

  const handleSaveInventory = async (
    productId: number,
    data: {
      warehouse: string;
      stockQuantity: number;
      reservedQuantity: number;
      status: InventoryStatus;
      stockSource: string;
      remarks: string;
    },
  ) => {
    if (isLiveDb) {
      const res = await authFetch(`/api/inventory/${productId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        showToast('Unable to update stock.');
        return;
      }
      await loadLiveWorkspace();
      showToast('Inventory updated in PostgreSQL.');
      return;
    }
    const avail = computeAvailableQuantity(data.stockQuantity, data.reservedQuantity);
    const today = new Date().toISOString().slice(0, 10);
    const prod = state.products.find((p) => p.id === productId);
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === productId
          ? {
              ...p,
              inventory: {
                ...p.inventory,
                ...data,
                availableQuantity: avail,
                lastStockUpdate: today,
              },
            }
          : p,
      ),
    }));
    if (prod) {
      pushLocalAudit({
        action: 'Inventory Updated',
        userEmail: userEmail || 'preview@jmvistec.com',
        userRole,
        entityType: 'inventory',
        entityId: String(productId),
        relatedProductCode: prod.orderCode,
        relatedProductName: prod.productName,
        previousValue: `Avail: ${prod.inventory.availableQuantity}`,
        newValue: `Avail: ${avail} (${data.status})`,
        sourceFile: data.stockSource,
        details: data.remarks,
      });
    }
    showToast(`Updated stock for ${prod?.orderCode ?? 'product'}.`);
  };

  const handleApproveImport = async (payload: {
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
  }) => {
    if (isLiveDb) {
      const res = await authFetch('/api/price-lists/approve', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          approvedItems: payload.items,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Commit failed.');
      await loadLiveWorkspace();
      showToast('Approved price list committed to PostgreSQL.');
      return;
    }

    // Apply approved rows in local preview state
    const brand = state.brands.find((b) => b.id === payload.brandId);
    const supplier = state.suppliers.find((s) => s.id === payload.supplierId);
    if (!brand || !supplier) return;

    const now = new Date().toISOString();
    let newCount = 0;
    let changedCount = 0;
    let unchangedCount = 0;
    const nextProducts = [...state.products];
    const nextHistory = [...state.priceHistory];

    for (const item of payload.items) {
      if (!item.selected) {
        if (item.status === 'Unchanged') unchangedCount += 1;
        continue;
      }
      const code = normalizeOrderCode(item.orderCode);
      if (!code) continue;

      let target = nextProducts.find((p) => p.id === item.existingProductId);
      if (!target) {
        const nextId = Math.max(0, ...nextProducts.map((p) => p.id)) + 1;
        target = {
          id: nextId,
          productCode: `JMV-${String(nextId).padStart(4, '0')}`,
          brandId: brand.id,
          brandName: brand.name,
          supplierId: supplier.id,
          supplierName: supplier.name,
          productName: item.productName || code,
          series: '',
          model: code,
          orderCode: code,
          category: item.category || 'Uncategorized',
          subcategory: '',
          description: item.description || '',
          specifications: {},
          interfaceType: item.interfaceType || '',
          spectrum: item.spectrum || '',
          note: item.note || '',
          status: 'Active',
          supplierProductCode: code,
          countryOfOrigin: '',
          supplierReference: payload.fileName,
          datasheetUrl: '',
          imageUrl: '',
          customFieldValues: {},
          isArchived: false,
          prices: {},
          inventory: {
            productId: nextId,
            orderCode: code,
            warehouse: 'Singapore Main Warehouse',
            stockQuantity: 0,
            reservedQuantity: 0,
            availableQuantity: 0,
            status: 'Need to Check',
            lastStockUpdate: payload.effectiveDate,
            stockSource: 'Imported Price List (Confirm Stock)',
            remarks: 'New SKU from price list — confirm physical stock separately.',
          },
          createdAt: now,
          updatedAt: now,
        };
        nextProducts.unshift(target);
        newCount += 1;
      } else {
        changedCount += 1;
      }

      const pairs: ['EUR' | 'USD' | 'CNY', number | null, number | null][] = [
        ['EUR', item.prevEUR, item.newEUR],
        ['USD', item.prevUSD, item.newUSD],
        ['CNY', item.prevCNY, item.newCNY],
      ];
      for (const [curr, prevVal, nextVal] of pairs) {
        if (nextVal === null) continue;
        const prevDate = target.prices[curr]?.effectiveDate ?? '';
        target.prices = {
          ...target.prices,
          [curr]: {
            price: nextVal,
            previousPrice: prevVal,
            effectiveDate: payload.effectiveDate,
            sourceFileName: payload.fileName,
            supplierId: supplier.id,
            updatedAt: now,
          },
        };
        const diff = calculatePriceDiff(prevVal, nextVal);
        nextHistory.unshift({
          id: Date.now() + Math.floor(Math.random() * 10000),
          productId: target.id,
          productName: target.productName,
          orderCode: code,
          brandName: brand.name,
          supplierName: supplier.name,
          currency: curr,
          previousPrice: prevVal,
          newPrice: nextVal,
          priceDifference: diff.priceDifference,
          percentChange: diff.percentChange,
          changeType: item.existingProductId ? diff.changeType : 'New Product',
          previousEffectiveDate: prevDate,
          newEffectiveDate: payload.effectiveDate,
          sourcePriceList: payload.fileName,
          approvedByEmail: userEmail || 'preview@jmvistec.com',
          createdAt: now,
        });
      }
      target.updatedAt = now;
    }

    const nextPlId = Math.max(0, ...state.priceLists.map((pl) => pl.id)) + 1;
    setState((prev) => ({
      ...prev,
      products: nextProducts,
      priceHistory: nextHistory,
      priceLists: [
        {
          id: nextPlId,
          brandId: brand.id,
          brandName: brand.name,
          supplierId: supplier.id,
          supplierName: supplier.name,
          fileName: payload.fileName,
          fileType: payload.fileType,
          fileSize: payload.fileSize,
          effectiveDate: payload.effectiveDate,
          uploadedByEmail: userEmail || 'preview@jmvistec.com',
          status: 'Approved',
          totalRows: payload.totalRows,
          newCount,
          changedCount,
          unchangedCount,
          flaggedCount: payload.flaggedCount,
          notes: payload.notes,
          createdAt: now,
        },
        ...prev.priceLists,
      ],
      brands: prev.brands.map((b) =>
        b.id === brand.id
          ? {
              ...b,
              latestPriceListName: payload.fileName,
              latestPriceListEffectiveDate: payload.effectiveDate,
            }
          : b,
      ),
    }));

    pushLocalAudit({
      action: 'Price Comparison Approved',
      userEmail: userEmail || 'preview@jmvistec.com',
      userRole,
      entityType: 'price_list',
      entityId: String(nextPlId),
      relatedProductCode: '',
      relatedProductName: `${brand.name} — ${payload.fileName}`,
      previousValue: `${payload.totalRows} rows`,
      newValue: `${newCount} new, ${changedCount} changed`,
      sourceFile: payload.fileName,
      details: `Approved effective ${payload.effectiveDate}.`,
    });
    showToast(`Applied ${newCount} new and ${changedCount} updated price records.`);
  };

  const handleSaveBrand = async (data: {
    id?: number;
    name: string;
    supplierId: number | null;
    categories: string[];
    customFields: CustomFieldDefinition[];
    description: string;
  }) => {
    if (isLiveDb) {
      const url = data.id ? `/api/brands/${data.id}` : '/api/brands';
      const res = await authFetch(url, {
        method: data.id ? 'PUT' : 'POST',
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed to save brand.');
      await loadLiveWorkspace();
      showToast('Brand saved to PostgreSQL.');
      return;
    }
    if (data.id) {
      setState((prev) => ({
        ...prev,
        brands: prev.brands.map((b) => (b.id === data.id ? { ...b, ...data } : b)),
      }));
    } else {
      const nextId = Math.max(0, ...state.brands.map((b) => b.id)) + 1;
      setState((prev) => ({
        ...prev,
        brands: [
          ...prev.brands,
          {
            ...data,
            id: nextId,
            logoUrl: '',
            latestPriceListName: '',
            latestPriceListEffectiveDate: '',
            createdAt: new Date().toISOString(),
          },
        ],
      }));
    }
    showToast(`Saved brand "${data.name}".`);
  };

  const handleSaveSupplier = async (data: {
    id?: number;
    name: string;
    code: string;
    country: string;
    contactName: string;
    contactEmail: string;
    website: string;
    notes: string;
  }) => {
    if (isLiveDb) {
      const url = data.id ? `/api/suppliers/${data.id}` : '/api/suppliers';
      const res = await authFetch(url, {
        method: data.id ? 'PUT' : 'POST',
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed to save supplier.');
      await loadLiveWorkspace();
      showToast('Supplier saved to PostgreSQL.');
      return;
    }
    if (data.id) {
      setState((prev) => ({
        ...prev,
        suppliers: prev.suppliers.map((s) => (s.id === data.id ? { ...s, ...data } : s)),
      }));
    } else {
      const nextId = Math.max(0, ...state.suppliers.map((s) => s.id)) + 1;
      setState((prev) => ({
        ...prev,
        suppliers: [
          ...prev.suppliers,
          {
            ...data,
            id: nextId,
            isActive: true,
            createdAt: new Date().toISOString(),
          },
        ],
      }));
    }
    showToast(`Saved supplier "${data.name}".`);
  };

  const logExportEvent = async (fileName: string, details: string) => {
    if (isLiveDb) {
      await authFetch('/api/audit/export', {
        method: 'POST',
        body: JSON.stringify({ fileName, details }),
      }).catch(() => undefined);
    }
    pushLocalAudit({
      action: 'Excel Exported',
      userEmail: userEmail || 'preview@jmvistec.com',
      userRole,
      entityType: 'export',
      entityId: '',
      relatedProductCode: '',
      relatedProductName: fileName,
      previousValue: '',
      newValue: details,
      sourceFile: fileName,
      details,
    });
    showToast(`Exported ${fileName}`);
  };

  const handleUpdateUserRole = async (userId: number, role: UserRole) => {
    if (!isLiveDb) return;
    const res = await authFetch(`/api/users/${userId}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role }),
    });
    if (!res.ok) {
      showToast('Only Admins can change roles.');
      return;
    }
    await loadLiveWorkspace();
    showToast('User role updated.');
  };

  const handleQuickExportProducts = (items: ProductRecord[], label: string) => {
    const fileName = `JM_Vistec_${label}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    exportProductsWorkbook(
      fileName,
      items,
      ALL_EXPORT_COLUMNS.map((c) => c.key),
    );
    void logExportEvent(fileName, `Exported ${items.length} product(s).`);
  };

  const handleExportComparison = (rows: PriceHistoryRecord[]) => {
    const fileName = `JM_Vistec_Price_Comparison_${new Date().toISOString().slice(0, 10)}.xlsx`;
    exportPriceHistoryWorkbook(fileName, rows, 'Price Comparison');
    void logExportEvent(fileName, `Exported ${rows.length} price comparison row(s).`);
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === section) ?? NAV_ITEMS[0];

  return (
    <div className="flex min-h-screen bg-[#F4F6F9] text-slate-900">
      {/* Mobile Sidebar Overlay */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <button
            type="button"
            onClick={() => {
              setSection('dashboard');
              setMobileNavOpen(false);
            }}
            className="text-left"
          >
            <span className="block font-display text-base font-bold tracking-tight text-[#0F172A] whitespace-nowrap">
              JM Vistec
            </span>
            <span className="block text-[11px] text-slate-500 whitespace-nowrap">
              Product &amp; Price Database
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.Icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setMobileNavOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-[#1D4ED8]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3.5 text-xs">
          {isLiveDb && userEmail ? (
            <div className="space-y-2">
              <div className="min-w-0">
                <p className="font-medium text-slate-900 truncate">{userEmail}</p>
                <p className="text-[11px] text-slate-500">
                  {userRole} · Live PostgreSQL
                </p>
              </div>
              <button
                type="button"
                onClick={() => void logOut()}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] text-slate-500 leading-snug">
                Interactive sample workspace. Sign in to sync with live PostgreSQL.
              </p>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base font-semibold text-slate-900 truncate">
                {currentNav.label}
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block truncate">
                JM Vistec / {currentNav.label}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {section !== 'search' && (
              <button
                type="button"
                onClick={() => setSection('search')}
                className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 whitespace-nowrap"
              >
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <span>Quick Search</span>
              </button>
            )}
            {!isLiveDb && (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          {loadingDb && (
            <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-800">
              Syncing latest records from PostgreSQL database...
            </div>
          )}

          {section === 'dashboard' && (
            <DashboardView
              state={state}
              onNavigate={setSection}
              onQuickSearch={(q) => {
                setSearchQuery(q);
                setSection('search');
              }}
              onSelectProduct={(p) => setActiveProductId(p.id)}
            />
          )}

          {section === 'search' && (
            <ProductSearchView
              products={state.products}
              brands={state.brands}
              suppliers={state.suppliers}
              initialQuery={searchQuery}
              onQueryChange={setSearchQuery}
              onSelectProduct={(p) => setActiveProductId(p.id)}
              onExportFiltered={(items) => handleQuickExportProducts(items, 'Search_Results')}
            />
          )}

          {section === 'products' && (
            <ProductMasterView
              products={state.products}
              brands={state.brands}
              userRole={userRole}
              selectedIds={selectedProductIds}
              onToggleSelect={(id) =>
                setSelectedProductIds((prev) =>
                  prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
                )
              }
              onSelectAll={setSelectedProductIds}
              onAddProduct={() => {
                setEditingProduct(null);
                setProductFormOpen(true);
              }}
              onViewProduct={(p) => setActiveProductId(p.id)}
              onEditProduct={(p) => {
                setEditingProduct(p);
                setProductFormOpen(true);
              }}
              onArchiveProduct={(p) => void handleArchiveProduct(p)}
              onDeleteProduct={(p) => void handleDeleteProduct(p)}
              onExportSelected={(items) => handleQuickExportProducts(items, 'Selected_Products')}
            />
          )}

          {section === 'brands' && (
            <BrandsView
              brands={state.brands}
              suppliers={state.suppliers}
              products={state.products}
              userRole={userRole}
              onSaveBrand={handleSaveBrand}
              onFilterByBrand={(brandName) => {
                setSearchQuery(brandName);
                setSection('search');
              }}
            />
          )}

          {section === 'suppliers' && (
            <SuppliersView
              suppliers={state.suppliers}
              brands={state.brands}
              products={state.products}
              priceLists={state.priceLists}
              userRole={userRole}
              onSaveSupplier={handleSaveSupplier}
            />
          )}

          {section === 'pricelists' && (
            <PriceListManagementView
              brands={state.brands}
              suppliers={state.suppliers}
              products={state.products}
              priceLists={state.priceLists}
              userRole={userRole}
              onApproveImport={handleApproveImport}
            />
          )}

          {section === 'comparison' && (
            <PriceComparisonView
              history={state.priceHistory}
              brands={state.brands}
              suppliers={state.suppliers}
              onExportComparison={handleExportComparison}
            />
          )}

          {section === 'inventory' && (
            <InventoryView
              products={state.products}
              userRole={userRole}
              editingProduct={inventoryEditProduct}
              onSelectEdit={setInventoryEditProduct}
              onSaveInventory={handleSaveInventory}
            />
          )}

          {section === 'import-export' && (
            <ImportExportView
              products={state.products}
              brands={state.brands}
              suppliers={state.suppliers}
              priceHistory={state.priceHistory}
              selectedProductIds={selectedProductIds}
              onExportLogged={(f, d) => void logExportEvent(f, d)}
              onJumpToPriceListUpload={() => setSection('pricelists')}
            />
          )}

          {section === 'history' && <HistoryView logs={state.auditLogs} />}

          {section === 'settings' && (
            <SettingsView
              users={state.users}
              currentUserEmail={userEmail}
              currentUserRole={userRole}
              isLiveDatabase={isLiveDb}
              onUpdateUserRole={handleUpdateUserRole}
              onOpenAuth={() => setAuthModalOpen(true)}
              onSignOut={() => void logOut()}
            />
          )}
        </main>
      </div>

      {/* Drawers & Modals */}
      <ProductDetailModal
        product={activeProduct}
        brand={activeBrand}
        history={state.priceHistory}
        userRole={userRole}
        onClose={() => setActiveProductId(null)}
        onEdit={(p) => {
          setActiveProductId(null);
          setEditingProduct(p);
          setProductFormOpen(true);
        }}
        onArchive={(p) => void handleArchiveProduct(p)}
        onDelete={(p) => void handleDeleteProduct(p)}
        onExportSingle={(p) => handleQuickExportProducts([p], p.orderCode.replace(/[^a-zA-Z0-9_-]/g, '_'))}
        onUpdateStockClick={(p) => {
          setActiveProductId(null);
          setInventoryEditProduct(p);
          setSection('inventory');
        }}
      />

      <ProductFormModal
        open={productFormOpen}
        editingProduct={editingProduct}
        brands={state.brands}
        suppliers={state.suppliers}
        onClose={() => setProductFormOpen(false)}
        onSave={handleSaveProduct}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={() => void loadLiveWorkspace()}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-lg border border-slate-700 bg-[#0F172A] px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
