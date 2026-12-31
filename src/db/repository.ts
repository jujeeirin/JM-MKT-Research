import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  brands,
  inventory,
  priceHistory,
  priceLists,
  priceRecords,
  products,
  suppliers,
  users,
} from './schema.ts';
import { buildSeedState } from '../data/seedData.ts';
import {
  calculatePriceDiff,
  computeAvailableQuantity,
  normalizeOrderCode,
} from '../utils/pimLogic.ts';
import type {
  BrandRecord,
  CurrencyCode,
  MatchedImportItem,
  PimWorkspaceState,
  PriceValue,
  ProductRecord,
  SupplierRecord,
  UserRole,
} from '../types/pim.ts';

function toNum(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Seeds the relational PostgreSQL tables once when the database is empty
 * (idempotent: skips if suppliers already exist).
 */
export async function ensureSeededIfEmpty(): Promise<void> {
  const existingSuppliers = await db.select({ id: suppliers.id }).from(suppliers).limit(1);
  if (existingSuppliers.length > 0) return;

  const seed = buildSeedState();

  const supplierIdMap = new Map<number, number>();
  for (const s of seed.suppliers) {
    const [inserted] = await db
      .insert(suppliers)
      .values({
        name: s.name,
        code: s.code,
        country: s.country,
        contactName: s.contactName,
        contactEmail: s.contactEmail,
        website: s.website,
        notes: s.notes,
        isActive: s.isActive,
      })
      .onConflictDoNothing()
      .returning();
    if (inserted) {
      supplierIdMap.set(s.id, inserted.id);
    } else {
      const [found] = await db.select().from(suppliers).where(eq(suppliers.name, s.name)).limit(1);
      if (found) supplierIdMap.set(s.id, found.id);
    }
  }

  const brandIdMap = new Map<number, number>();
  for (const b of seed.brands) {
    const mappedSup = b.supplierId ? supplierIdMap.get(b.supplierId) ?? null : null;
    const [inserted] = await db
      .insert(brands)
      .values({
        name: b.name,
        supplierId: mappedSup,
        logoUrl: b.logoUrl,
        categories: b.categories,
        customFields: b.customFields,
        latestPriceListName: b.latestPriceListName,
        latestPriceListEffectiveDate: b.latestPriceListEffectiveDate,
        description: b.description,
      })
      .onConflictDoNothing()
      .returning();
    if (inserted) {
      brandIdMap.set(b.id, inserted.id);
    } else {
      const [found] = await db.select().from(brands).where(eq(brands.name, b.name)).limit(1);
      if (found) brandIdMap.set(b.id, found.id);
    }
  }

  const priceListIdMap = new Map<number, number>();
  for (const pl of seed.priceLists) {
    const mappedBrand = brandIdMap.get(pl.brandId);
    const mappedSup = supplierIdMap.get(pl.supplierId);
    if (!mappedBrand || !mappedSup) continue;
    const [inserted] = await db
      .insert(priceLists)
      .values({
        brandId: mappedBrand,
        supplierId: mappedSup,
        fileName: pl.fileName,
        fileType: pl.fileType,
        fileSize: pl.fileSize,
        effectiveDate: pl.effectiveDate,
        uploadedByEmail: pl.uploadedByEmail,
        status: pl.status,
        totalRows: pl.totalRows,
        newCount: pl.newCount,
        changedCount: pl.changedCount,
        unchangedCount: pl.unchangedCount,
        flaggedCount: pl.flaggedCount,
        notes: pl.notes,
      })
      .returning();
    if (inserted) priceListIdMap.set(pl.id, inserted.id);
  }

  const productIdMap = new Map<number, number>();
  for (const p of seed.products) {
    const mappedBrand = brandIdMap.get(p.brandId);
    if (!mappedBrand) continue;
    const mappedSup = p.supplierId ? supplierIdMap.get(p.supplierId) ?? null : null;
    const [inserted] = await db
      .insert(products)
      .values({
        productCode: p.productCode,
        brandId: mappedBrand,
        supplierId: mappedSup,
        productName: p.productName,
        series: p.series,
        model: p.model,
        orderCode: p.orderCode,
        category: p.category,
        subcategory: p.subcategory,
        description: p.description,
        specifications: p.specifications,
        interfaceType: p.interfaceType,
        spectrum: p.spectrum,
        note: p.note,
        status: p.status,
        supplierProductCode: p.supplierProductCode,
        countryOfOrigin: p.countryOfOrigin,
        supplierReference: p.supplierReference,
        datasheetUrl: p.datasheetUrl,
        imageUrl: p.imageUrl,
        customFieldValues: p.customFieldValues,
        isArchived: p.isArchived,
      })
      .onConflictDoNothing()
      .returning();

    if (!inserted) continue;
    productIdMap.set(p.id, inserted.id);

    await db
      .insert(inventory)
      .values({
        productId: inserted.id,
        orderCode: p.orderCode,
        warehouse: p.inventory.warehouse,
        stockQuantity: p.inventory.stockQuantity,
        reservedQuantity: p.inventory.reservedQuantity,
        availableQuantity: p.inventory.availableQuantity,
        status: p.inventory.status,
        lastStockUpdate: p.inventory.lastStockUpdate,
        stockSource: p.inventory.stockSource,
        remarks: p.inventory.remarks,
      })
      .onConflictDoNothing();

    for (const curr of ['EUR', 'USD', 'CNY'] as CurrencyCode[]) {
      const pv = p.prices[curr];
      if (pv && pv.price !== null) {
        await db.insert(priceRecords).values({
          productId: inserted.id,
          supplierId: mappedSup ?? Array.from(supplierIdMap.values())[0],
          currency: curr,
          listPrice: String(pv.price),
          previousPrice: pv.previousPrice !== null ? String(pv.previousPrice) : null,
          effectiveDate: pv.effectiveDate,
          sourceFileName: pv.sourceFileName,
          isLatest: true,
        });
      }
    }
  }

  for (const h of seed.priceHistory) {
    const mappedProd = productIdMap.get(h.productId);
    if (!mappedProd) continue;
    await db.insert(priceHistory).values({
      productId: mappedProd,
      orderCode: h.orderCode,
      brandName: h.brandName,
      supplierName: h.supplierName,
      currency: h.currency,
      previousPrice: h.previousPrice !== null ? String(h.previousPrice) : null,
      newPrice: h.newPrice !== null ? String(h.newPrice) : null,
      priceDifference: h.priceDifference !== null ? String(h.priceDifference) : null,
      percentChange: h.percentChange !== null ? String(h.percentChange) : null,
      changeType: h.changeType,
      previousEffectiveDate: h.previousEffectiveDate,
      newEffectiveDate: h.newEffectiveDate,
      sourcePriceList: h.sourcePriceList,
      approvedByEmail: h.approvedByEmail,
    });
  }

  for (const a of seed.auditLogs) {
    await db.insert(auditLogs).values({
      action: a.action,
      userEmail: a.userEmail,
      userRole: a.userRole,
      entityType: a.entityType,
      entityId: a.entityId,
      relatedProductCode: a.relatedProductCode,
      relatedProductName: a.relatedProductName,
      previousValue: a.previousValue,
      newValue: a.newValue,
      sourceFile: a.sourceFile,
      details: a.details,
    });
  }
}

export async function getWorkspaceState(): Promise<PimWorkspaceState> {
  try {
    await ensureSeededIfEmpty();

    const [supRows, brandRows, prodRows, priceRows, invRows, plRows, histRows, auditRows, userRows] =
      await Promise.all([
        db.select().from(suppliers).orderBy(suppliers.name),
        db.select().from(brands).orderBy(brands.name),
        db.select().from(products).orderBy(desc(products.updatedAt), desc(products.id)),
        db.select().from(priceRecords).where(eq(priceRecords.isLatest, true)),
        db.select().from(inventory),
        db.select().from(priceLists).orderBy(desc(priceLists.createdAt)),
        db.select().from(priceHistory).orderBy(desc(priceHistory.newEffectiveDate), desc(priceHistory.id)),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt), desc(auditLogs.id)).limit(250),
        db.select().from(users).orderBy(users.email),
      ]);

    const supById = new Map(supRows.map((s) => [s.id, s]));
    const brandById = new Map(brandRows.map((b) => [b.id, b]));
    const invByProdId = new Map(invRows.map((i) => [i.productId, i]));

    const priceByProdId = new Map<number, Partial<Record<CurrencyCode, PriceValue>>>();
    for (const pr of priceRows) {
      const curr = pr.currency as CurrencyCode;
      const existing = priceByProdId.get(pr.productId) ?? {};
      existing[curr] = {
        price: toNum(pr.listPrice),
        previousPrice: toNum(pr.previousPrice),
        effectiveDate: pr.effectiveDate,
        sourceFileName: pr.sourceFileName ?? '',
        supplierId: pr.supplierId,
        updatedAt: pr.updatedAt.toISOString(),
      };
      priceByProdId.set(pr.productId, existing);
    }

    const mappedProducts: ProductRecord[] = prodRows.map((p) => {
      const b = brandById.get(p.brandId);
      const s = p.supplierId ? supById.get(p.supplierId) : undefined;
      const inv = invByProdId.get(p.id);
      return {
        id: p.id,
        productCode: p.productCode,
        brandId: p.brandId,
        brandName: b?.name ?? 'Unknown',
        supplierId: p.supplierId ?? null,
        supplierName: s?.name ?? 'Unassigned',
        productName: p.productName,
        series: p.series ?? '',
        model: p.model ?? '',
        orderCode: p.orderCode,
        category: p.category,
        subcategory: p.subcategory ?? '',
        description: p.description ?? '',
        specifications: p.specifications ?? {},
        interfaceType: p.interfaceType ?? '',
        spectrum: p.spectrum ?? '',
        note: p.note ?? '',
        status: (p.status as ProductRecord['status']) || 'Active',
        supplierProductCode: p.supplierProductCode ?? '',
        countryOfOrigin: p.countryOfOrigin ?? '',
        supplierReference: p.supplierReference ?? '',
        datasheetUrl: p.datasheetUrl ?? '',
        imageUrl: p.imageUrl ?? '',
        customFieldValues: p.customFieldValues ?? {},
        isArchived: p.isArchived,
        prices: priceByProdId.get(p.id) ?? {},
        inventory: {
          id: inv?.id,
          productId: p.id,
          orderCode: p.orderCode,
          warehouse: inv?.warehouse ?? 'Singapore Main Warehouse',
          stockQuantity: inv?.stockQuantity ?? 0,
          reservedQuantity: inv?.reservedQuantity ?? 0,
          availableQuantity: inv?.availableQuantity ?? 0,
          status: (inv?.status as ProductRecord['inventory']['status']) || 'Need to Check',
          lastStockUpdate: inv?.lastStockUpdate ?? '',
          stockSource: inv?.stockSource ?? '',
          remarks: inv?.remarks ?? '',
        },
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      };
    });

    const prodById = new Map(mappedProducts.map((p) => [p.id, p]));

    return {
      suppliers: supRows.map<SupplierRecord>((s) => ({
        id: s.id,
        name: s.name,
        code: s.code ?? '',
        country: s.country ?? '',
        contactName: s.contactName ?? '',
        contactEmail: s.contactEmail ?? '',
        website: s.website ?? '',
        notes: s.notes ?? '',
        isActive: s.isActive,
        createdAt: s.createdAt.toISOString(),
      })),
      brands: brandRows.map<BrandRecord>((b) => ({
        id: b.id,
        name: b.name,
        supplierId: b.supplierId ?? null,
        logoUrl: b.logoUrl ?? '',
        categories: b.categories ?? [],
        customFields: b.customFields ?? [],
        latestPriceListName: b.latestPriceListName ?? '',
        latestPriceListEffectiveDate: b.latestPriceListEffectiveDate ?? '',
        description: b.description ?? '',
        createdAt: b.createdAt.toISOString(),
      })),
      products: mappedProducts,
      priceLists: plRows.map((pl) => ({
        id: pl.id,
        brandId: pl.brandId,
        brandName: brandById.get(pl.brandId)?.name ?? 'Unknown',
        supplierId: pl.supplierId,
        supplierName: supById.get(pl.supplierId)?.name ?? 'Unknown',
        fileName: pl.fileName,
        fileType: (pl.fileType as 'xlsx' | 'csv' | 'pdf') || 'xlsx',
        fileSize: pl.fileSize,
        effectiveDate: pl.effectiveDate,
        uploadedByEmail: pl.uploadedByEmail,
        status: (pl.status as 'Pending Review' | 'Partially Approved' | 'Approved' | 'Archived') || 'Approved',
        totalRows: pl.totalRows,
        newCount: pl.newCount,
        changedCount: pl.changedCount,
        unchangedCount: pl.unchangedCount,
        flaggedCount: pl.flaggedCount,
        notes: pl.notes ?? '',
        createdAt: pl.createdAt.toISOString(),
      })),
      priceHistory: histRows.map((h) => ({
        id: h.id,
        productId: h.productId,
        productName: prodById.get(h.productId)?.productName ?? h.orderCode,
        orderCode: h.orderCode,
        brandName: h.brandName,
        supplierName: h.supplierName,
        currency: (h.currency as CurrencyCode) || 'EUR',
        previousPrice: toNum(h.previousPrice),
        newPrice: toNum(h.newPrice),
        priceDifference: toNum(h.priceDifference),
        percentChange: toNum(h.percentChange),
        changeType: (h.changeType as PimWorkspaceState['priceHistory'][number]['changeType']) || 'No Change',
        previousEffectiveDate: h.previousEffectiveDate ?? '',
        newEffectiveDate: h.newEffectiveDate,
        sourcePriceList: h.sourcePriceList ?? '',
        approvedByEmail: h.approvedByEmail ?? '',
        createdAt: h.createdAt.toISOString(),
      })),
      auditLogs: auditRows.map((a) => ({
        id: a.id,
        action: a.action as PimWorkspaceState['auditLogs'][number]['action'],
        userEmail: a.userEmail,
        userRole: (a.userRole as UserRole) || 'VIEWER',
        entityType: a.entityType,
        entityId: a.entityId ?? '',
        relatedProductCode: a.relatedProductCode ?? '',
        relatedProductName: a.relatedProductName ?? '',
        previousValue: a.previousValue ?? '',
        newValue: a.newValue ?? '',
        sourceFile: a.sourceFile ?? '',
        details: a.details ?? '',
        createdAt: a.createdAt.toISOString(),
      })),
      users: userRows.map((u) => ({
        id: u.id,
        uid: u.uid,
        email: u.email,
        displayName: u.displayName ?? u.email,
        role: (u.role as UserRole) || 'VIEWER',
        createdAt: u.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    console.error('Database workspace query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function logAudit(entry: {
  action: string;
  userEmail: string;
  userRole: UserRole;
  entityType: string;
  entityId?: string;
  relatedProductCode?: string;
  relatedProductName?: string;
  previousValue?: string;
  newValue?: string;
  sourceFile?: string;
  details?: string;
}) {
  await db.insert(auditLogs).values({
    action: entry.action,
    userEmail: entry.userEmail,
    userRole: entry.userRole,
    entityType: entry.entityType,
    entityId: entry.entityId ?? '',
    relatedProductCode: entry.relatedProductCode ?? '',
    relatedProductName: entry.relatedProductName ?? '',
    previousValue: entry.previousValue ?? '',
    newValue: entry.newValue ?? '',
    sourceFile: entry.sourceFile ?? '',
    details: entry.details ?? '',
  });
}

export async function approvePriceListImportInDb(params: {
  brandId: number;
  supplierId: number;
  fileName: string;
  fileType: 'xlsx' | 'csv' | 'pdf';
  fileSize: number;
  effectiveDate: string;
  notes: string;
  approvedItems: MatchedImportItem[];
  totalRows: number;
  flaggedCount: number;
  userEmail: string;
  userRole: UserRole;
  userUid: string;
}) {
  const [brand] = await db.select().from(brands).where(eq(brands.id, params.brandId)).limit(1);
  const [supplier] = await db.select().from(suppliers).where(eq(suppliers.id, params.supplierId)).limit(1);
  if (!brand || !supplier) {
    throw new Error('Selected brand or supplier was not found.');
  }

  let newCount = 0;
  let changedCount = 0;
  let unchangedCount = 0;

  const [plRow] = await db
    .insert(priceLists)
    .values({
      brandId: brand.id,
      supplierId: supplier.id,
      fileName: params.fileName,
      fileType: params.fileType,
      fileSize: params.fileSize,
      effectiveDate: params.effectiveDate,
      uploadedByEmail: params.userEmail,
      uploadedByUid: params.userUid,
      status: 'Approved',
      totalRows: params.totalRows,
      notes: params.notes,
    })
    .returning();

  for (const item of params.approvedItems) {
    if (!item.selected) {
      if (item.status === 'Unchanged') unchangedCount += 1;
      continue;
    }

    const cleanCode = normalizeOrderCode(item.orderCode);
    if (!cleanCode) continue;

    let targetProdId = item.manualMatchProductId || item.existingProductId;

    if (!targetProdId) {
      // Create new product record (never assume it is in stock!)
      const prodCode = `JMV-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 90 + 10)}`;
      const [created] = await db
        .insert(products)
        .values({
          productCode: prodCode,
          brandId: brand.id,
          supplierId: supplier.id,
          productName: item.productName || cleanCode,
          model: cleanCode,
          orderCode: cleanCode,
          category: item.category || 'Uncategorized',
          interfaceType: item.interfaceType || '',
          spectrum: item.spectrum || '',
          description: item.description || '',
          note: item.note || '',
          supplierProductCode: cleanCode,
          status: 'Active',
        })
        .returning();
      targetProdId = created.id;
      newCount += 1;

      await db.insert(inventory).values({
        productId: created.id,
        orderCode: cleanCode,
        warehouse: 'Singapore Main Warehouse',
        stockQuantity: 0,
        reservedQuantity: 0,
        availableQuantity: 0,
        status: 'Need to Check',
        lastStockUpdate: params.effectiveDate,
        stockSource: 'Imported from Price List (Confirm Stock)',
        remarks: 'New product from supplier price list — verify physical stock independently.',
      });
    } else if (item.status === 'Changed' || item.status === 'Flagged') {
      changedCount += 1;
    } else if (item.status === 'Unchanged') {
      unchangedCount += 1;
    }

    const pricePairs: [CurrencyCode, number | null, number | null][] = [
      ['EUR', item.prevEUR, item.newEUR],
      ['USD', item.prevUSD, item.newUSD],
      ['CNY', item.prevCNY, item.newCNY],
    ];

    for (const [curr, prevVal, nextVal] of pricePairs) {
      if (nextVal === null || nextVal === undefined) continue;
      const existingLatest = await db
        .select()
        .from(priceRecords)
        .where(
          and(
            eq(priceRecords.productId, targetProdId),
            eq(priceRecords.currency, curr),
            eq(priceRecords.isLatest, true),
          ),
        )
        .limit(1);

      const dbPrevPrice = existingLatest[0] ? toNum(existingLatest[0].listPrice) : prevVal;
      const dbPrevDate = existingLatest[0]?.effectiveDate ?? '';

      if (existingLatest[0]) {
        await db
          .update(priceRecords)
          .set({ isLatest: false, updatedAt: new Date() })
          .where(eq(priceRecords.id, existingLatest[0].id));
      }

      await db.insert(priceRecords).values({
        productId: targetProdId,
        supplierId: supplier.id,
        priceListId: plRow.id,
        currency: curr,
        listPrice: String(nextVal),
        previousPrice: dbPrevPrice !== null ? String(dbPrevPrice) : null,
        effectiveDate: params.effectiveDate,
        sourceFileName: params.fileName,
        isLatest: true,
      });

      const diff = calculatePriceDiff(dbPrevPrice, nextVal);
      await db.insert(priceHistory).values({
        productId: targetProdId,
        orderCode: cleanCode,
        brandName: brand.name,
        supplierName: supplier.name,
        currency: curr,
        previousPrice: dbPrevPrice !== null ? String(dbPrevPrice) : null,
        newPrice: String(nextVal),
        priceDifference: diff.priceDifference !== null ? String(diff.priceDifference) : null,
        percentChange: diff.percentChange !== null ? String(diff.percentChange) : null,
        changeType: item.existingProductId ? diff.changeType : 'New Product',
        previousEffectiveDate: dbPrevDate,
        newEffectiveDate: params.effectiveDate,
        sourcePriceList: params.fileName,
        approvedByEmail: params.userEmail,
      });
    }

    await db
      .update(products)
      .set({ updatedAt: new Date() })
      .where(eq(products.id, targetProdId));
  }

  await db
    .update(priceLists)
    .set({ newCount, changedCount, unchangedCount, flaggedCount: params.flaggedCount })
    .where(eq(priceLists.id, plRow.id));

  await db
    .update(brands)
    .set({
      latestPriceListName: params.fileName,
      latestPriceListEffectiveDate: params.effectiveDate,
      updatedAt: new Date(),
    })
    .where(eq(brands.id, brand.id));

  await logAudit({
    action: 'Price Comparison Approved',
    userEmail: params.userEmail,
    userRole: params.userRole,
    entityType: 'price_list',
    entityId: String(plRow.id),
    relatedProductName: `${brand.name} — ${params.fileName}`,
    previousValue: `${params.totalRows} rows reviewed`,
    newValue: `${newCount} new, ${changedCount} updated`,
    sourceFile: params.fileName,
    details: `Approved supplier price list effective ${params.effectiveDate}.`,
  });

  return { priceListId: plRow.id, newCount, changedCount, unchangedCount };
}

export async function updateInventoryInDb(
  productId: number,
  input: {
    warehouse: string;
    stockQuantity: number;
    reservedQuantity: number;
    status: string;
    stockSource: string;
    remarks: string;
  },
  userEmail: string,
  userRole: UserRole,
) {
  const availableQuantity = computeAvailableQuantity(input.stockQuantity, input.reservedQuantity);
  const [prod] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
  if (!prod) throw new Error('Product not found.');

  const [existing] = await db
    .select()
    .from(inventory)
    .where(eq(inventory.productId, productId))
    .limit(1);

  const today = new Date().toISOString().slice(0, 10);
  if (existing) {
    await db
      .update(inventory)
      .set({
        warehouse: input.warehouse,
        stockQuantity: Math.max(0, Math.floor(input.stockQuantity)),
        reservedQuantity: Math.max(0, Math.floor(input.reservedQuantity)),
        availableQuantity,
        status: input.status,
        lastStockUpdate: today,
        stockSource: input.stockSource,
        remarks: input.remarks,
        updatedAt: new Date(),
      })
      .where(eq(inventory.productId, productId));
  } else {
    await db.insert(inventory).values({
      productId,
      orderCode: prod.orderCode,
      warehouse: input.warehouse,
      stockQuantity: Math.max(0, Math.floor(input.stockQuantity)),
      reservedQuantity: Math.max(0, Math.floor(input.reservedQuantity)),
      availableQuantity,
      status: input.status,
      lastStockUpdate: today,
      stockSource: input.stockSource,
      remarks: input.remarks,
    });
  }

  await logAudit({
    action: 'Inventory Updated',
    userEmail,
    userRole,
    entityType: 'inventory',
    entityId: String(productId),
    relatedProductCode: prod.orderCode,
    relatedProductName: prod.productName,
    previousValue: existing ? `Avail: ${existing.availableQuantity} (${existing.status})` : 'None',
    newValue: `Avail: ${availableQuantity} (${input.status})`,
    sourceFile: input.stockSource || 'Manual Update',
    details: input.remarks || '',
  });
}
