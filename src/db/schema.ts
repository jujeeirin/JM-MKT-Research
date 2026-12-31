import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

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
export type PriceChangeType =
  | 'Increase'
  | 'Decrease'
  | 'No Change'
  | 'New Product'
  | 'Discontinued';

export interface CustomFieldDefinition {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select';
  options?: string[];
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('VIEWER'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const suppliers = pgTable('suppliers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  code: text('code'),
  country: text('country'),
  contactName: text('contact_name'),
  contactEmail: text('contact_email'),
  website: text('website'),
  notes: text('notes'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const brands = pgTable('brands', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  supplierId: integer('supplier_id').references(() => suppliers.id),
  logoUrl: text('logo_url'),
  categories: jsonb('categories').$type<string[]>().default([]).notNull(),
  customFields: jsonb('custom_fields').$type<CustomFieldDefinition[]>().default([]).notNull(),
  latestPriceListName: text('latest_price_list_name'),
  latestPriceListEffectiveDate: text('latest_price_list_effective_date'),
  description: text('description'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    productCode: text('product_code').notNull().unique(),
    brandId: integer('brand_id')
      .references(() => brands.id)
      .notNull(),
    supplierId: integer('supplier_id').references(() => suppliers.id),
    productName: text('product_name').notNull(),
    series: text('series'),
    model: text('model'),
    orderCode: text('order_code').notNull(),
    category: text('category').notNull(),
    subcategory: text('subcategory'),
    description: text('description'),
    specifications: jsonb('specifications').$type<Record<string, string>>().default({}).notNull(),
    interfaceType: text('interface_type'),
    spectrum: text('spectrum'),
    note: text('note'),
    status: text('status').notNull().default('Active'),
    supplierProductCode: text('supplier_product_code'),
    countryOfOrigin: text('country_of_origin'),
    supplierReference: text('supplier_reference'),
    datasheetUrl: text('datasheet_url'),
    imageUrl: text('image_url'),
    customFieldValues: jsonb('custom_field_values')
      .$type<Record<string, string>>()
      .default({})
      .notNull(),
    isArchived: boolean('is_archived').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    orderCodeIdx: index('products_order_code_idx').on(table.orderCode),
    brandIdx: index('products_brand_id_idx').on(table.brandId),
  }),
);

export const priceLists = pgTable('price_lists', {
  id: serial('id').primaryKey(),
  brandId: integer('brand_id')
    .references(() => brands.id)
    .notNull(),
  supplierId: integer('supplier_id')
    .references(() => suppliers.id)
    .notNull(),
  fileName: text('file_name').notNull(),
  fileType: text('file_type').notNull(),
  fileSize: integer('file_size').default(0).notNull(),
  effectiveDate: text('effective_date').notNull(),
  uploadedByEmail: text('uploaded_by_email').notNull(),
  uploadedByUid: text('uploaded_by_uid'),
  status: text('status').notNull().default('Approved'),
  totalRows: integer('total_rows').default(0).notNull(),
  newCount: integer('new_count').default(0).notNull(),
  changedCount: integer('changed_count').default(0).notNull(),
  unchangedCount: integer('unchanged_count').default(0).notNull(),
  flaggedCount: integer('flagged_count').default(0).notNull(),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const priceRecords = pgTable(
  'price_records',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    supplierId: integer('supplier_id')
      .references(() => suppliers.id)
      .notNull(),
    priceListId: integer('price_list_id').references(() => priceLists.id),
    currency: text('currency').notNull(),
    listPrice: numeric('list_price', { precision: 14, scale: 2 }),
    previousPrice: numeric('previous_price', { precision: 14, scale: 2 }),
    effectiveDate: text('effective_date').notNull(),
    sourceFileName: text('source_file_name'),
    isLatest: boolean('is_latest').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    productCurrencyIdx: index('price_records_product_currency_idx').on(
      table.productId,
      table.currency,
    ),
  }),
);

export const priceHistory = pgTable(
  'price_history',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    orderCode: text('order_code').notNull(),
    brandName: text('brand_name').notNull(),
    supplierName: text('supplier_name').notNull(),
    currency: text('currency').notNull(),
    previousPrice: numeric('previous_price', { precision: 14, scale: 2 }),
    newPrice: numeric('new_price', { precision: 14, scale: 2 }),
    priceDifference: numeric('price_difference', { precision: 14, scale: 2 }),
    percentChange: numeric('percent_change', { precision: 10, scale: 2 }),
    changeType: text('change_type').notNull(),
    previousEffectiveDate: text('previous_effective_date'),
    newEffectiveDate: text('new_effective_date').notNull(),
    sourcePriceList: text('source_price_list'),
    approvedByEmail: text('approved_by_email'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    orderCodeHistIdx: index('price_history_order_code_idx').on(table.orderCode),
  }),
);

export const inventory = pgTable('inventory', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  orderCode: text('order_code').notNull(),
  warehouse: text('warehouse').notNull().default('Singapore Main Warehouse'),
  stockQuantity: integer('stock_quantity').notNull().default(0),
  reservedQuantity: integer('reserved_quantity').notNull().default(0),
  availableQuantity: integer('available_quantity').notNull().default(0),
  status: text('status').notNull().default('Need to Check'),
  lastStockUpdate: text('last_stock_update'),
  stockSource: text('stock_source'),
  remarks: text('remarks'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const importJobs = pgTable('import_jobs', {
  id: serial('id').primaryKey(),
  jobType: text('job_type').notNull(),
  fileName: text('file_name').notNull(),
  fileType: text('file_type').notNull(),
  brandId: integer('brand_id').references(() => brands.id),
  supplierId: integer('supplier_id').references(() => suppliers.id),
  status: text('status').notNull().default('Completed'),
  totalRows: integer('total_rows').default(0).notNull(),
  approvedRows: integer('approved_rows').default(0).notNull(),
  rejectedRows: integer('rejected_rows').default(0).notNull(),
  flaggedRows: integer('flagged_rows').default(0).notNull(),
  errorSummary: jsonb('error_summary').$type<string[]>().default([]).notNull(),
  createdByEmail: text('created_by_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  action: text('action').notNull(),
  userEmail: text('user_email').notNull(),
  userRole: text('user_role'),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  relatedProductCode: text('related_product_code'),
  relatedProductName: text('related_product_name'),
  previousValue: text('previous_value'),
  newValue: text('new_value'),
  sourceFile: text('source_file'),
  details: text('details'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const suppliersRelations = relations(suppliers, ({ many }) => ({
  brands: many(brands),
  products: many(products),
  priceLists: many(priceLists),
}));

export const brandsRelations = relations(brands, ({ one, many }) => ({
  supplier: one(suppliers, {
    fields: [brands.supplierId],
    references: [suppliers.id],
  }),
  products: many(products),
  priceLists: many(priceLists),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  brand: one(brands, {
    fields: [products.brandId],
    references: [brands.id],
  }),
  supplier: one(suppliers, {
    fields: [products.supplierId],
    references: [suppliers.id],
  }),
  priceRecords: many(priceRecords),
  priceHistory: many(priceHistory),
  inventory: one(inventory, {
    fields: [products.id],
    references: [inventory.productId],
  }),
}));

export const priceRecordsRelations = relations(priceRecords, ({ one }) => ({
  product: one(products, {
    fields: [priceRecords.productId],
    references: [products.id],
  }),
  supplier: one(suppliers, {
    fields: [priceRecords.supplierId],
    references: [suppliers.id],
  }),
  priceList: one(priceLists, {
    fields: [priceRecords.priceListId],
    references: [priceLists.id],
  }),
}));

export const inventoryRelations = relations(inventory, ({ one }) => ({
  product: one(products, {
    fields: [inventory.productId],
    references: [products.id],
  }),
}));
