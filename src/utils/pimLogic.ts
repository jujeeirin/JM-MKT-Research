import type {
  CurrencyCode,
  ImportDiffStatus,
  ImportedPriceRow,
  MatchedImportItem,
  PimWorkspaceState,
  PriceChangeType,
  ProductRecord,
  SearchFilters,
} from '../types/pim.ts';

/**
 * Preserves leading zeros and special characters in order codes.
 * Only trims outer whitespace and normalizes non-breaking spaces.
 */
export function normalizeOrderCode(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/\u00a0/g, ' ')
    .trim();
}

/**
 * Produces a case-insensitive exact string key preserving leading zeros.
 * "00123" and "123" intentionally produce DIFFERENT keys.
 */
export function orderCodeKey(raw: string | number | null | undefined): string {
  return normalizeOrderCode(raw).toUpperCase();
}

/**
 * Computes Price Difference = New Price - Previous Price
 * and Percentage Change = (Price Difference / Previous Price) * 100.
 */
export function calculatePriceDiff(
  previousPrice: number | null | undefined,
  newPrice: number | null | undefined,
): {
  priceDifference: number | null;
  percentChange: number | null;
  changeType: PriceChangeType;
} {
  const prev = previousPrice === undefined ? null : previousPrice;
  const next = newPrice === undefined ? null : newPrice;

  if (prev === null && next !== null) {
    return { priceDifference: null, percentChange: null, changeType: 'New Product' };
  }
  if (prev !== null && next === null) {
    return { priceDifference: null, percentChange: null, changeType: 'Discontinued' };
  }
  if (prev === null && next === null) {
    return { priceDifference: null, percentChange: null, changeType: 'No Change' };
  }

  const diff = Number(((next as number) - (prev as number)).toFixed(2));
  if (Math.abs(diff) < 0.005) {
    return { priceDifference: 0, percentChange: 0, changeType: 'No Change' };
  }

  const pct =
    (prev as number) !== 0
      ? Number(((diff / (prev as number)) * 100).toFixed(2))
      : null;

  return {
    priceDifference: diff,
    percentChange: pct,
    changeType: diff > 0 ? 'Increase' : 'Decrease',
  };
}

/**
 * Available Quantity = max(0, Stock Quantity - Reserved Quantity).
 */
export function computeAvailableQuantity(stockQuantity: number, reservedQuantity: number): number {
  const stock = Number.isFinite(stockQuantity) ? Math.max(0, Math.floor(stockQuantity)) : 0;
  const reserved = Number.isFinite(reservedQuantity)
    ? Math.max(0, Math.floor(reservedQuantity))
    : 0;
  return Math.max(0, stock - reserved);
}

/**
 * Formats a price value strictly in its original currency with zero auto-conversion.
 */
export function formatCurrency(value: number | null | undefined, currency: CurrencyCode): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  if (currency === 'EUR') return `€${formatted}`;
  if (currency === 'USD') return `$${formatted}`;
  return `¥${formatted}`;
}

export function formatPercentChange(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return '—';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

export function getLatestUpdateDate(product: ProductRecord): string {
  const dates = [
    product.prices.EUR?.updatedAt,
    product.prices.USD?.updatedAt,
    product.prices.CNY?.updatedAt,
    product.updatedAt,
  ].filter((d): d is string => Boolean(d));
  if (dates.length === 0) return '';
  return dates.sort().slice(-1)[0].slice(0, 10);
}

/**
 * Partial, case-insensitive multi-field universal search supporting
 * Product Name, Brand, Model, Order Code, Category, Description,
 * Technical Specifications, Interface, Spectrum, and Supplier.
 */
export function searchAndFilterProducts(
  products: ProductRecord[],
  query: string,
  filters: SearchFilters,
): ProductRecord[] {
  const tokens = query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  return products.filter((p) => {
    if (!filters.includeArchived && p.isArchived) return false;
    if (filters.brand && p.brandName !== filters.brand) return false;
    if (filters.supplier && p.supplierName !== filters.supplier) return false;
    if (filters.category && p.category !== filters.category) return false;
    if (filters.stockStatus && p.inventory.status !== filters.stockStatus) return false;

    if (filters.currency) {
      const priceObj = p.prices[filters.currency];
      if (!priceObj || priceObj.price === null || priceObj.price === undefined) {
        return false;
      }
    }

    if (filters.updatedAfter) {
      const latestDate = getLatestUpdateDate(p);
      if (!latestDate || latestDate < filters.updatedAfter) return false;
    }

    if (tokens.length === 0) return true;

    const specsBlob = Object.entries(p.specifications || {})
      .map(([k, v]) => `${k} ${v}`)
      .join(' ');
    const customBlob = Object.entries(p.customFieldValues || {})
      .map(([k, v]) => `${k} ${v}`)
      .join(' ');

    const haystack = [
      p.productCode,
      p.brandName,
      p.supplierName,
      p.productName,
      p.series,
      p.model,
      p.orderCode,
      p.supplierProductCode,
      p.category,
      p.subcategory,
      p.description,
      p.interfaceType,
      p.spectrum,
      p.note,
      specsBlob,
      customBlob,
    ]
      .join(' ')
      .toLowerCase();

    return tokens.every((tok) => haystack.includes(tok));
  });
}

/**
 * Matches imported price list rows against existing products for the selected
 * brand/supplier using exact Order Code (preserving leading zeros) as primary key.
 */
export function matchImportedPriceRows(
  incomingRows: ImportedPriceRow[],
  existingProducts: ProductRecord[],
  scopeBrandId: number,
): MatchedImportItem[] {
  const brandProducts = existingProducts.filter((p) => p.brandId === scopeBrandId && !p.isArchived);
  const allByCode = new Map<string, ProductRecord>();
  for (const p of existingProducts) {
    if (!p.isArchived) {
      allByCode.set(orderCodeKey(p.orderCode), p);
    }
  }

  const counts = new Map<string, number>();
  for (const row of incomingRows) {
    const key = orderCodeKey(row.orderCode);
    if (key) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  const seenIncomingKeys = new Set<string>();
  const matched: MatchedImportItem[] = [];

  for (const row of incomingRows) {
    const cleanCode = normalizeOrderCode(row.orderCode);
    const key = orderCodeKey(cleanCode);
    if (key) seenIncomingKeys.add(key);

    const issues: string[] = [];
    const existing = key ? allByCode.get(key) : undefined;
    const isDuplicate = Boolean(key && (counts.get(key) ?? 0) > 1);
    const missingPrices =
      row.priceEUR === null && row.priceUSD === null && row.priceCNY === null;

    if (!cleanCode) issues.push('Missing Order Code');
    if (!row.productName.trim()) issues.push('Missing Product Name');
    if (missingPrices) issues.push('No price in EUR, USD, or CNY');
    if (isDuplicate) issues.push('Duplicate Order Code in uploaded file');
    if (row.flaggedReason) issues.push(row.flaggedReason);

    const prevEUR = existing?.prices.EUR?.price ?? null;
    const prevUSD = existing?.prices.USD?.price ?? null;
    const prevCNY = existing?.prices.CNY?.price ?? null;

    const eurDiff = calculatePriceDiff(prevEUR, row.priceEUR ?? prevEUR);
    const usdDiff = calculatePriceDiff(prevUSD, row.priceUSD ?? prevUSD);
    const cnyDiff = calculatePriceDiff(prevCNY, row.priceCNY ?? prevCNY);

    let status: ImportDiffStatus = 'Unchanged';
    if (row.confidence === 'low' || row.flaggedReason) {
      status = 'Flagged';
    } else if (isDuplicate) {
      status = 'Duplicate';
    } else if (!cleanCode || !row.productName.trim() || missingPrices) {
      status = 'Missing Info';
    } else if (!existing) {
      status = 'New';
    } else {
      const hasChange =
        (row.priceEUR !== null && eurDiff.changeType !== 'No Change') ||
        (row.priceUSD !== null && usdDiff.changeType !== 'No Change') ||
        (row.priceCNY !== null && cnyDiff.changeType !== 'No Change');
      status = hasChange ? 'Changed' : 'Unchanged';
    }

    const defaultSelected = status === 'New' || status === 'Changed';

    matched.push({
      rowId: row.rowId,
      status,
      selected: defaultSelected,
      existingProductId: existing?.id ?? null,
      existingProductName: existing?.productName ?? '',
      orderCode: cleanCode,
      productName: row.productName.trim() || existing?.productName || '',
      category: row.category.trim() || existing?.category || 'Uncategorized',
      interfaceType: row.interfaceType.trim() || existing?.interfaceType || '',
      spectrum: row.spectrum.trim() || existing?.spectrum || '',
      description: row.description.trim() || existing?.description || '',
      note: row.note.trim() || '',
      prevEUR,
      newEUR: row.priceEUR,
      prevUSD,
      newUSD: row.priceUSD,
      prevCNY,
      newCNY: row.priceCNY,
      diffPercentEUR: row.priceEUR !== null ? eurDiff.percentChange : null,
      diffPercentUSD: row.priceUSD !== null ? usdDiff.percentChange : null,
      diffPercentCNY: row.priceCNY !== null ? cnyDiff.percentChange : null,
      issues,
    });
  }

  for (const prod of brandProducts) {
    const key = orderCodeKey(prod.orderCode);
    if (!seenIncomingKeys.has(key)) {
      matched.push({
        rowId: `removed-${prod.id}`,
        status: 'Removed',
        selected: false,
        existingProductId: prod.id,
        existingProductName: prod.productName,
        orderCode: prod.orderCode,
        productName: prod.productName,
        category: prod.category,
        interfaceType: prod.interfaceType,
        spectrum: prod.spectrum,
        description: prod.description,
        note: 'Not present in uploaded price list',
        prevEUR: prod.prices.EUR?.price ?? null,
        newEUR: null,
        prevUSD: prod.prices.USD?.price ?? null,
        newUSD: null,
        prevCNY: prod.prices.CNY?.price ?? null,
        newCNY: null,
        diffPercentEUR: null,
        diffPercentUSD: null,
        diffPercentCNY: null,
        issues: ['Product missing from new supplier price list'],
      });
    }
  }

  return matched;
}

/**
 * Computes all real dashboard metrics strictly from database records.
 */
export function computeDashboardStats(state: PimWorkspaceState) {
  const activeProducts = state.products.filter((p) => !p.isArchived);
  const changedProductIds = new Set(
    state.priceHistory
      .filter((h) => h.changeType === 'Increase' || h.changeType === 'Decrease')
      .map((h) => h.productId),
  );

  const productsWithPrices = activeProducts.filter(
    (p) =>
      p.prices.EUR?.price !== null && p.prices.EUR?.price !== undefined ||
      p.prices.USD?.price !== null && p.prices.USD?.price !== undefined ||
      p.prices.CNY?.price !== null && p.prices.CNY?.price !== undefined,
  );

  const productsWithoutPrices = activeProducts.filter(
    (p) =>
      (p.prices.EUR?.price === null || p.prices.EUR?.price === undefined) &&
      (p.prices.USD?.price === null || p.prices.USD?.price === undefined) &&
      (p.prices.CNY?.price === null || p.prices.CNY?.price === undefined),
  );

  const productsWithUpdatedPrices = activeProducts.filter((p) => {
    const updated = getLatestUpdateDate(p);
    return updated >= '2026-01-01';
  });

  const productsInStock = activeProducts.filter(
    (p) => p.inventory.status === 'In Stock' && p.inventory.availableQuantity > 0,
  );

  const productsNeedCheck = activeProducts.filter(
    (p) =>
      p.inventory.status === 'Need to Check' ||
      p.inventory.status === 'Low Stock' ||
      p.inventory.status === 'Out of Stock',
  );

  const attentionProducts = activeProducts.filter(
    (p) =>
      productsWithoutPrices.some((np) => np.id === p.id) ||
      p.inventory.status === 'Need to Check' ||
      p.inventory.status === 'Low Stock' ||
      p.inventory.status === 'Out of Stock',
  );

  const brandMap = new Map<string, number>();
  for (const b of state.brands) {
    brandMap.set(b.name, 0);
  }
  for (const p of activeProducts) {
    brandMap.set(p.brandName, (brandMap.get(p.brandName) ?? 0) + 1);
  }
  const brandDistribution = Array.from(brandMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const supplierMap = new Map<string, { name: string; priceLists: number; changes: number }>();
  for (const s of state.suppliers) {
    supplierMap.set(s.name, { name: s.name, priceLists: 0, changes: 0 });
  }
  for (const pl of state.priceLists) {
    const entry = supplierMap.get(pl.supplierName) ?? {
      name: pl.supplierName,
      priceLists: 0,
      changes: 0,
    };
    entry.priceLists += 1;
    entry.changes += pl.changedCount + pl.newCount;
    supplierMap.set(pl.supplierName, entry);
  }
  const supplierActivity = Array.from(supplierMap.values()).sort(
    (a, b) => b.changes - a.changes,
  );

  return {
    totalProducts: activeProducts.length,
    totalBrands: state.brands.length,
    totalSuppliers: state.suppliers.length,
    productsWithUpdatedPrices: productsWithUpdatedPrices.length,
    productsWithPriceChanges: changedProductIds.size,
    productsWithoutPrices: productsWithoutPrices.length,
    productsWithPrices: productsWithPrices.length,
    productsInStock: productsInStock.length,
    productsNeedCheck: productsNeedCheck.length,
    recentPriceLists: [...state.priceLists]
      .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))
      .slice(0, 5),
    latestPriceChanges: [...state.priceHistory]
      .sort((a, b) => b.newEffectiveDate.localeCompare(a.newEffectiveDate) || b.id - a.id)
      .slice(0, 6),
    recentlyAddedProducts: [...activeProducts]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
      .slice(0, 5),
    attentionProducts: attentionProducts.slice(0, 6),
    brandDistribution,
    supplierActivity,
  };
}

/**
 * Prevents spreadsheet formula injection when exporting untrusted text strings
 * while leaving valid numbers untouched.
 */
export function sanitizeSpreadsheetText(value: string | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Parses a loose price string like "€1,450.00", "2.350,00", "1450" into a number or null.
 */
export function parsePriceNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Number(raw.toFixed(2)) : null;
  }
  let cleaned = String(raw).replace(/[€$¥£\sA-Za-z]/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '—' || cleaned.toLowerCase() === 'n/a') {
    return null;
  }
  // Handle European decimal format (e.g. "1.450,00")
  if (/^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else {
    cleaned = cleaned.replace(/,/g, '');
  }
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? Number(num.toFixed(2)) : null;
}

/**
 * Safe URL check blocking javascript: and data: URI schemes for links/images.
 */
export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
