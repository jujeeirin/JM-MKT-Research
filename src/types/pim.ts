export type UserRole = 'ADMIN' | 'MARKETING' | 'SALES' | 'VIEWER';
export type CurrencyCode = 'EUR' | 'USD' | 'CNY';
export type InventoryStatus =
  | 'In Stock'
  | 'Low Stock'
  | 'Out of Stock'
  | 'On Order'
  | 'Supplier Stock'
  | 'Need to Check'
  | 'Discontinued';

export type ProductStatus = 'Active' | 'Discontinued' | 'EOL' | 'Archived';

export type PriceChangeType =
  | 'Increase'
  | 'Decrease'
  | 'No Change'
  | 'New Product'
  | 'Discontinued';

export type ImportDiffStatus =
  | 'New'
  | 'Changed'
  | 'Unchanged'
  | 'Removed'
  | 'Duplicate'
  | 'Missing Info'
  | 'Flagged';

export interface CustomFieldDefinition {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select';
  options?: string[];
}

export interface SupplierRecord {
  id: number;
  name: string;
  code: string;
  country: string;
  contactName: string;
  contactEmail: string;
  website: string;
  notes: string;
  isActive: boolean;
  createdAt: string;
}

export interface BrandRecord {
  id: number;
  name: string;
  supplierId: number | null;
  logoUrl: string;
  categories: string[];
  customFields: CustomFieldDefinition[];
  latestPriceListName: string;
  latestPriceListEffectiveDate: string;
  description: string;
  createdAt: string;
}

export interface PriceValue {
  price: number | null;
  previousPrice: number | null;
  effectiveDate: string;
  sourceFileName: string;
  supplierId: number | null;
  updatedAt: string;
}

export interface InventoryInfo {
  id?: number;
  productId: number;
  orderCode: string;
  warehouse: string;
  stockQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  status: InventoryStatus;
  lastStockUpdate: string;
  stockSource: string;
  remarks: string;
}

export interface ProductRecord {
  id: number;
  productCode: string;
  brandId: number;
  brandName: string;
  supplierId: number | null;
  supplierName: string;
  productName: string;
  series: string;
  model: string;
  orderCode: string;
  category: string;
  subcategory: string;
  description: string;
  specifications: Record<string, string>;
  interfaceType: string;
  spectrum: string;
  note: string;
  status: ProductStatus;
  supplierProductCode: string;
  countryOfOrigin: string;
  supplierReference: string;
  datasheetUrl: string;
  imageUrl: string;
  customFieldValues: Record<string, string>;
  isArchived: boolean;
  prices: Partial<Record<CurrencyCode, PriceValue>>;
  inventory: InventoryInfo;
  createdAt: string;
  updatedAt: string;
}

export interface PriceListRecord {
  id: number;
  brandId: number;
  brandName: string;
  supplierId: number;
  supplierName: string;
  fileName: string;
  fileType: 'xlsx' | 'csv' | 'pdf';
  fileSize: number;
  effectiveDate: string;
  uploadedByEmail: string;
  status: 'Pending Review' | 'Partially Approved' | 'Approved' | 'Archived';
  totalRows: number;
  newCount: number;
  changedCount: number;
  unchangedCount: number;
  flaggedCount: number;
  notes: string;
  createdAt: string;
}

export interface PriceHistoryRecord {
  id: number;
  productId: number;
  productName: string;
  orderCode: string;
  brandName: string;
  supplierName: string;
  currency: CurrencyCode;
  previousPrice: number | null;
  newPrice: number | null;
  priceDifference: number | null;
  percentChange: number | null;
  changeType: PriceChangeType;
  previousEffectiveDate: string;
  newEffectiveDate: string;
  sourcePriceList: string;
  approvedByEmail: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: number;
  action:
    | 'Product Created'
    | 'Product Updated'
    | 'Price Updated'
    | 'Price List Uploaded'
    | 'Price Comparison Approved'
    | 'Inventory Updated'
    | 'Product Archived'
    | 'Product Deleted'
    | 'Brand Created'
    | 'Brand Updated'
    | 'Supplier Created'
    | 'Supplier Updated'
    | 'Excel Exported'
    | 'Role Updated';
  userEmail: string;
  userRole: UserRole;
  entityType: string;
  entityId: string;
  relatedProductCode: string;
  relatedProductName: string;
  previousValue: string;
  newValue: string;
  sourceFile: string;
  details: string;
  createdAt: string;
}

export interface UserAccountRecord {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
}

export interface ImportedPriceRow {
  rowId: string;
  orderCode: string;
  productName: string;
  category: string;
  interfaceType: string;
  spectrum: string;
  description: string;
  note: string;
  priceEUR: number | null;
  priceUSD: number | null;
  priceCNY: number | null;
  flaggedReason?: string;
  confidence?: 'high' | 'low';
}

export interface MatchedImportItem {
  rowId: string;
  status: ImportDiffStatus;
  selected: boolean;
  existingProductId: number | null;
  existingProductName: string;
  orderCode: string;
  productName: string;
  category: string;
  interfaceType: string;
  spectrum: string;
  description: string;
  note: string;
  prevEUR: number | null;
  newEUR: number | null;
  prevUSD: number | null;
  newUSD: number | null;
  prevCNY: number | null;
  newCNY: number | null;
  diffPercentEUR: number | null;
  diffPercentUSD: number | null;
  diffPercentCNY: number | null;
  issues: string[];
  manualMatchProductId?: number | null;
}

export interface SearchFilters {
  brand: string;
  supplier: string;
  category: string;
  currency: '' | CurrencyCode;
  stockStatus: '' | InventoryStatus;
  updatedAfter: string;
  includeArchived?: boolean;
}

export interface PimWorkspaceState {
  suppliers: SupplierRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
  priceLists: PriceListRecord[];
  priceHistory: PriceHistoryRecord[];
  auditLogs: AuditLogRecord[];
  users: UserAccountRecord[];
}

export type NavSection =
  | 'dashboard'
  | 'search'
  | 'products'
  | 'brands'
  | 'suppliers'
  | 'pricelists'
  | 'comparison'
  | 'inventory'
  | 'import-export'
  | 'history'
  | 'settings';
