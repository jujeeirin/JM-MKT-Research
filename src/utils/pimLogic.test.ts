import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePriceDiff,
  computeAvailableQuantity,
  isSafeHttpUrl,
  matchImportedPriceRows,
  normalizeOrderCode,
  orderCodeKey,
  parsePriceNumber,
  sanitizeSpreadsheetText,
  searchAndFilterProducts,
} from './pimLogic.ts';
import type { ImportedPriceRow, ProductRecord } from '../types/pim.ts';

function makeProduct(overrides: Partial<ProductRecord> = {}): ProductRecord {
  return {
    id: 1,
    productCode: 'JMV-0001',
    brandId: 1,
    brandName: 'Chromasens',
    supplierId: 1,
    supplierName: 'Allied Vision Technologies',
    productName: 'allPIXA neo 4k GigE Color',
    series: 'allPIXA neo',
    model: 'CP000110-00',
    orderCode: '00110-00',
    category: 'Line Scan Cameras',
    subcategory: 'Color Line Scan',
    description: '4k dual-line RGB color camera with 10GigE interface',
    specifications: { Resolution: '4096 x 2 px', LineRate: '90 kHz' },
    interfaceType: '10GigE',
    spectrum: 'Color',
    note: '',
    status: 'Active',
    supplierProductCode: '00110-00',
    countryOfOrigin: 'Germany',
    supplierReference: 'AV-2026',
    datasheetUrl: '',
    imageUrl: '',
    customFieldValues: {},
    isArchived: false,
    prices: {
      EUR: {
        price: 2150,
        previousPrice: 2050,
        effectiveDate: '2026-01-15',
        sourceFileName: 'AlliedVision_2026.xlsx',
        supplierId: 1,
        updatedAt: '2026-01-15T08:00:00Z',
      },
    },
    inventory: {
      productId: 1,
      orderCode: '00110-00',
      warehouse: 'Singapore Main Warehouse',
      stockQuantity: 10,
      reservedQuantity: 3,
      availableQuantity: 7,
      status: 'In Stock',
      lastStockUpdate: '2026-02-01',
      stockSource: 'ERP Manual Count',
      remarks: '',
    },
    createdAt: '2025-11-01T00:00:00Z',
    updatedAt: '2026-01-15T08:00:00Z',
    ...overrides,
  };
}

test('normalizeOrderCode and orderCodeKey preserve leading zeros and special characters', () => {
  assert.equal(normalizeOrderCode('  0014892-B/1  '), '0014892-B/1');
  assert.equal(normalizeOrderCode('00045'), '00045');
  assert.notEqual(orderCodeKey('00123'), orderCodeKey('123'));
  assert.equal(orderCodeKey('00123-a'), orderCodeKey('00123-A'));
});

test('calculatePriceDiff handles increases, decreases, unchanged, new, and discontinued', () => {
  const inc = calculatePriceDiff(1000, 1150);
  assert.equal(inc.priceDifference, 150);
  assert.equal(inc.percentChange, 15);
  assert.equal(inc.changeType, 'Increase');

  const dec = calculatePriceDiff(2000, 1800);
  assert.equal(dec.priceDifference, -200);
  assert.equal(dec.percentChange, -10);
  assert.equal(dec.changeType, 'Decrease');

  const same = calculatePriceDiff(500, 500);
  assert.equal(same.priceDifference, 0);
  assert.equal(same.percentChange, 0);
  assert.equal(same.changeType, 'No Change');

  assert.equal(calculatePriceDiff(null, 900).changeType, 'New Product');
  assert.equal(calculatePriceDiff(900, null).changeType, 'Discontinued');
});

test('computeAvailableQuantity clamps negative values to zero', () => {
  assert.equal(computeAvailableQuantity(12, 5), 7);
  assert.equal(computeAvailableQuantity(3, 8), 0);
  assert.equal(computeAvailableQuantity(-2, 1), 0);
});

test('searchAndFilterProducts matches partial case-insensitive multi-token queries', () => {
  const products = [
    makeProduct(),
    makeProduct({
      id: 2,
      productCode: 'JMV-0002',
      orderCode: '00220-01',
      model: 'CP000220-01',
      supplierProductCode: '00220-01',
      productName: 'allPIXA neo 4k Mono',
      spectrum: 'Mono',
      interfaceType: 'CXP-12',
      inventory: {
        productId: 2,
        orderCode: '00220-01',
        warehouse: 'Singapore Main Warehouse',
        stockQuantity: 0,
        reservedQuantity: 0,
        availableQuantity: 0,
        status: 'Need to Check',
        lastStockUpdate: '2026-01-20',
        stockSource: 'Manual',
        remarks: '',
      },
    }),
    makeProduct({
      id: 3,
      productCode: 'JMV-0003',
      brandName: 'Basler',
      orderCode: '108142',
      supplierProductCode: '108142',
      series: 'ace 2',
      model: 'a2A1920-160umBAS',
      description: '2.3 MP USB3 Vision monochrome camera',
      specifications: { Resolution: '1920 x 1200' },
      productName: 'ace 2 a2A1920-160umBAS',
      category: 'Area Scan Cameras',
      interfaceType: 'USB3 Vision',
      spectrum: 'Mono',
    }),
  ];

  const allpixaMatches = searchAndFilterProducts(products, 'allpixa neo 4k', {
    brand: '',
    supplier: '',
    category: '',
    currency: '',
    stockStatus: '',
    updatedAfter: '',
  });
  assert.equal(allpixaMatches.length, 2);

  const codeMatch = searchAndFilterProducts(products, '00110-00', {
    brand: '',
    supplier: '',
    category: '',
    currency: '',
    stockStatus: '',
    updatedAfter: '',
  });
  assert.equal(codeMatch.length, 1);
  assert.equal(codeMatch[0].orderCode, '00110-00');

  const filteredStock = searchAndFilterProducts(products, 'allPIXA', {
    brand: '',
    supplier: '',
    category: '',
    currency: 'EUR',
    stockStatus: 'Need to Check',
    updatedAfter: '',
  });
  assert.equal(filteredStock.length, 1);
  assert.equal(filteredStock[0].id, 2);
});

test('matchImportedPriceRows detects Changed, New, Duplicate, Missing Info, Flagged, and Removed', () => {
  const existing = [
    makeProduct({ id: 1, brandId: 1, orderCode: '00110-00' }),
    makeProduct({ id: 2, brandId: 1, orderCode: '00999-99', productName: 'Legacy Cam' }),
  ];

  const incoming: ImportedPriceRow[] = [
    {
      rowId: 'r1',
      orderCode: '00110-00',
      productName: 'allPIXA neo 4k GigE Color',
      category: 'Line Scan Cameras',
      interfaceType: '10GigE',
      spectrum: 'Color',
      description: '',
      note: '',
      priceEUR: 2290,
      priceUSD: null,
      priceCNY: null,
    },
    {
      rowId: 'r2',
      orderCode: '00555-00',
      productName: 'allPIXA neo 8k',
      category: 'Line Scan Cameras',
      interfaceType: 'CXP-12',
      spectrum: 'Color',
      description: '',
      note: '',
      priceEUR: 3400,
      priceUSD: null,
      priceCNY: null,
    },
    {
      rowId: 'r3',
      orderCode: '00777-00',
      productName: 'Dup Model A',
      category: 'Cameras',
      interfaceType: '',
      spectrum: '',
      description: '',
      note: '',
      priceEUR: 100,
      priceUSD: null,
      priceCNY: null,
    },
    {
      rowId: 'r4',
      orderCode: '00777-00',
      productName: 'Dup Model B',
      category: 'Cameras',
      interfaceType: '',
      spectrum: '',
      description: '',
      note: '',
      priceEUR: 120,
      priceUSD: null,
      priceCNY: null,
    },
    {
      rowId: 'r5',
      orderCode: '00888-00',
      productName: 'No Price Cam',
      category: 'Cameras',
      interfaceType: '',
      spectrum: '',
      description: '',
      note: '',
      priceEUR: null,
      priceUSD: null,
      priceCNY: null,
    },
    {
      rowId: 'r6',
      orderCode: '00889-00',
      productName: 'Low Conf PDF Row',
      category: 'Cameras',
      interfaceType: '',
      spectrum: '',
      description: '',
      note: '',
      priceEUR: 500,
      priceUSD: null,
      priceCNY: null,
      confidence: 'low',
      flaggedReason: 'Unclear PDF column alignment',
    },
  ];

  const results = matchImportedPriceRows(incoming, existing, 1);
  const byRow = new Map(results.map((r) => [r.rowId, r]));

  assert.equal(byRow.get('r1')?.status, 'Changed');
  assert.equal(byRow.get('r1')?.selected, true);
  assert.equal(byRow.get('r2')?.status, 'New');
  assert.equal(byRow.get('r2')?.selected, true);
  assert.equal(byRow.get('r3')?.status, 'Duplicate');
  assert.equal(byRow.get('r3')?.selected, false);
  assert.equal(byRow.get('r5')?.status, 'Missing Info');
  assert.equal(byRow.get('r6')?.status, 'Flagged');
  assert.equal(byRow.get('removed-2')?.status, 'Removed');
});

test('parsePriceNumber handles currency symbols and European/US separators', () => {
  assert.equal(parsePriceNumber('€2,150.50'), 2150.5);
  assert.equal(parsePriceNumber('1.450,00'), 1450);
  assert.equal(parsePriceNumber('¥16,800'), 16800);
  assert.equal(parsePriceNumber('N/A'), null);
  assert.equal(parsePriceNumber(''), null);
});

test('sanitizeSpreadsheetText and isSafeHttpUrl block dangerous inputs', () => {
  assert.equal(sanitizeSpreadsheetText('=CMD("calc")'), "'=CMD(\"calc\")");
  assert.equal(sanitizeSpreadsheetText('0014892-B'), '0014892-B');
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('https://example.com/spec.pdf'), true);
  assert.equal(isSafeHttpUrl('/src/assets/images/cam.jpg'), true);
});
