import * as XLSX from 'xlsx';
import type {
  CurrencyCode,
  ImportedPriceRow,
  PriceHistoryRecord,
  ProductRecord,
} from '../types/pim.ts';
import {
  normalizeOrderCode,
  parsePriceNumber,
  sanitizeSpreadsheetText,
} from './pimLogic.ts';

export interface ParsedTableResult {
  fileName: string;
  fileType: 'xlsx' | 'csv' | 'pdf';
  fileSize: number;
  headers: string[];
  rawRows: Record<string, string>[];
  warnings: string[];
}

export interface ColumnMapping {
  orderCode: string;
  productName: string;
  category: string;
  interfaceType: string;
  spectrum: string;
  description: string;
  note: string;
  priceEUR: string;
  priceUSD: string;
  priceCNY: string;
}

const COLUMN_GUESS_PATTERNS: Record<keyof ColumnMapping, RegExp[]> = {
  orderCode: [/order\s*code/i, /part\s*(no|num|number)/i, /sku/i, /item\s*code/i, /article/i],
  productName: [/product\s*name/i, /^model$/i, /^name$/i, /title/i],
  category: [/^category$/i, /product\s*cat/i, /group/i],
  interfaceType: [/interface/i, /bus/i],
  spectrum: [/spectrum/i, /mono.*color/i, /sensor\s*type/i],
  description: [/description/i, /details/i, /summary/i],
  note: [/^note/i, /remark/i, /comment/i],
  priceEUR: [/eur/i, /€/, /euro/i],
  priceUSD: [/usd/i, /\$/, /dollar/i],
  priceCNY: [/cny/i, /rmb/i, /¥/, /yuan/i],
};

export function autoMapColumns(headers: string[]): ColumnMapping {
  const result: ColumnMapping = {
    orderCode: '',
    productName: '',
    category: '',
    interfaceType: '',
    spectrum: '',
    description: '',
    note: '',
    priceEUR: '',
    priceUSD: '',
    priceCNY: '',
  };

  for (const key of Object.keys(COLUMN_GUESS_PATTERNS) as (keyof ColumnMapping)[]) {
    const patterns = COLUMN_GUESS_PATTERNS[key];
    const match = headers.find((h) => patterns.some((re) => re.test(h)));
    if (match) {
      result[key] = match;
    }
  }
  return result;
}

const MAX_IMPORT_BYTES = 15 * 1024 * 1024;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeParsedRows(rows: Record<string, unknown>[]): {
  headers: string[];
  rawRows: Record<string, string>[];
} {
  const headers =
    rows.length > 0
      ? Object.keys(rows[0]).filter((h) => !UNSAFE_KEYS.has(h))
      : [];
  const rawRows = rows.map((r) => {
    const obj: Record<string, string> = {};
    for (const h of headers) {
      obj[h] = r[h] === null || r[h] === undefined ? '' : String(r[h]).trim();
    }
    return obj;
  });
  return { headers, rawRows };
}

/**
 * Parses CSV text safely preserving leading zeros in all columns as strings.
 */
export function parseCsvText(csvText: string, fileName = 'sample.csv'): ParsedTableResult {
  const wb = XLSX.read(csvText, { type: 'string', raw: true });
  const sheetName = wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });

  const { headers, rawRows } = sanitizeParsedRows(rows);

  return {
    fileName,
    fileType: 'csv',
    fileSize: new Blob([csvText]).size,
    headers,
    rawRows,
    warnings: [],
  };
}

/**
 * Parses an uploaded .xlsx, .csv, or .pdf file into structured rows.
 */
export async function parseUploadedPriceFile(file: File): Promise<ParsedTableResult> {
  if (file.size > MAX_IMPORT_BYTES) {
    throw new Error('File exceeds the 15 MB upload limit. Split large sheets before importing.');
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';

  if (ext === 'csv') {
    const text = await file.text();
    const parsed = parseCsvText(text, file.name);
    return { ...parsed, fileSize: file.size };
  }

  if (ext === 'xlsx' || ext === 'xls') {
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array', raw: false });
    const warnings: string[] = [];
    const sheetName = wb.SheetNames[0];
    if (wb.SheetNames.length > 1) {
      warnings.push(
        `Workbook contains ${wb.SheetNames.length} sheets; reading "${sheetName}" first.`,
      );
    }
    const sheet = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: '',
      raw: false,
    });
    const { headers, rawRows } = sanitizeParsedRows(rows);
    return {
      fileName: file.name,
      fileType: 'xlsx',
      fileSize: file.size,
      headers,
      rawRows,
      warnings,
    };
  }

  if (ext === 'pdf') {
    return parsePdfFile(file);
  }

  throw new Error('Unsupported file type. Please upload .xlsx, .csv, or .pdf.');
}

async function parsePdfFile(file: File): Promise<ParsedTableResult> {
  const warnings: string[] = [
    'PDF extraction uses text-layer heuristics. Every extracted record is flagged for manual review before approval.',
  ];
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

  const buffer = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buffer }).promise;
  const rawRows: Record<string, string>[] = [];

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const page = await doc.getPage(pageNum);
    const content = await page.getTextContent();
    const linesMap = new Map<number, { x: number; text: string }[]>();

    for (const item of content.items) {
      if ('str' in item && item.str.trim()) {
        const y = Math.round(item.transform[5] / 4) * 4;
        const x = item.transform[4];
        const bucket = linesMap.get(y) ?? [];
        bucket.push({ x, text: item.str.trim() });
        linesMap.set(y, bucket);
      }
    }

    const sortedYs = Array.from(linesMap.keys()).sort((a, b) => b - a);
    for (const y of sortedYs) {
      const cells = (linesMap.get(y) ?? []).sort((a, b) => a.x - b.x).map((c) => c.text);
      const lineText = cells.join('  ');
      const codeMatch = lineText.match(/\b([0-9]{4,7}(?:-[A-Z0-9]{1,4})?)\b/i);
      const priceMatches = lineText.match(/(?:€|\$|¥|EUR|USD|CNY)?\s*\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})/g);
      if (codeMatch && priceMatches && priceMatches.length > 0) {
        rawRows.push({
          'Order Code': codeMatch[1],
          'Product Name': lineText.slice(0, 80),
          Category: 'PDF Extracted',
          Interface: '',
          Spectrum: '',
          Description: `Page ${pageNum}: ${lineText}`,
          Note: 'Extracted from PDF — manual verification required',
          'List Price EUR': priceMatches[0] ?? '',
          'List Price USD': priceMatches[1] ?? '',
          'List Price CNY': priceMatches[2] ?? '',
          __confidence: 'low',
        });
      }
    }
  }

  if (rawRows.length === 0) {
    warnings.push(
      'No machine-readable order code and price rows could be detected (file may be scanned). Upload a CSV/XLSX version or add entries manually.',
    );
  }

  return {
    fileName: file.name,
    fileType: 'pdf',
    fileSize: file.size,
    headers: [
      'Order Code',
      'Product Name',
      'Category',
      'Interface',
      'Spectrum',
      'Description',
      'Note',
      'List Price EUR',
      'List Price USD',
      'List Price CNY',
    ],
    rawRows,
    warnings,
  };
}

export function mapRowsToImportedPrices(
  parsed: ParsedTableResult,
  mapping: ColumnMapping,
): ImportedPriceRow[] {
  return parsed.rawRows.map((row, idx) => {
    const isLowConf = parsed.fileType === 'pdf' || row.__confidence === 'low';
    return {
      rowId: `imp-${idx + 1}`,
      orderCode: mapping.orderCode ? normalizeOrderCode(row[mapping.orderCode]) : '',
      productName: mapping.productName ? (row[mapping.productName] ?? '').trim() : '',
      category: mapping.category ? (row[mapping.category] ?? '').trim() : '',
      interfaceType: mapping.interfaceType ? (row[mapping.interfaceType] ?? '').trim() : '',
      spectrum: mapping.spectrum ? (row[mapping.spectrum] ?? '').trim() : '',
      description: mapping.description ? (row[mapping.description] ?? '').trim() : '',
      note: mapping.note ? (row[mapping.note] ?? '').trim() : '',
      priceEUR: mapping.priceEUR ? parsePriceNumber(row[mapping.priceEUR]) : null,
      priceUSD: mapping.priceUSD ? parsePriceNumber(row[mapping.priceUSD]) : null,
      priceCNY: mapping.priceCNY ? parsePriceNumber(row[mapping.priceCNY]) : null,
      confidence: isLowConf ? 'low' : 'high',
      flaggedReason: isLowConf ? 'Extracted from PDF — manual verification required' : undefined,
    };
  });
}

export interface ExportColumnDef {
  key: string;
  label: string;
  getValue: (p: ProductRecord) => string | number | null;
  type: 'text' | 'number' | 'code';
  width: number;
}

export const ALL_EXPORT_COLUMNS: ExportColumnDef[] = [
  { key: 'productCode', label: 'Product ID', getValue: (p) => p.productCode, type: 'code', width: 14 },
  { key: 'brandName', label: 'Brand', getValue: (p) => p.brandName, type: 'text', width: 18 },
  { key: 'supplierName', label: 'Supplier', getValue: (p) => p.supplierName, type: 'text', width: 28 },
  { key: 'productName', label: 'Product Name', getValue: (p) => p.productName, type: 'text', width: 32 },
  { key: 'series', label: 'Product Series', getValue: (p) => p.series, type: 'text', width: 18 },
  { key: 'model', label: 'Model', getValue: (p) => p.model, type: 'code', width: 18 },
  { key: 'orderCode', label: 'Order Code', getValue: (p) => p.orderCode, type: 'code', width: 18 },
  { key: 'category', label: 'Category', getValue: (p) => p.category, type: 'text', width: 22 },
  { key: 'interfaceType', label: 'Interface', getValue: (p) => p.interfaceType, type: 'text', width: 16 },
  { key: 'spectrum', label: 'Spectrum', getValue: (p) => p.spectrum, type: 'text', width: 14 },
  { key: 'description', label: 'Description', getValue: (p) => p.description, type: 'text', width: 42 },
  { key: 'priceEUR', label: 'List Price EUR', getValue: (p) => p.prices.EUR?.price ?? null, type: 'number', width: 16 },
  { key: 'priceUSD', label: 'List Price USD', getValue: (p) => p.prices.USD?.price ?? null, type: 'number', width: 16 },
  { key: 'priceCNY', label: 'List Price CNY', getValue: (p) => p.prices.CNY?.price ?? null, type: 'number', width: 16 },
  {
    key: 'effectiveDate',
    label: 'Price Effective Date',
    getValue: (p) => p.prices.EUR?.effectiveDate || p.prices.USD?.effectiveDate || p.prices.CNY?.effectiveDate || '',
    type: 'text',
    width: 18,
  },
  {
    key: 'sourcePriceList',
    label: 'Source Price List',
    getValue: (p) => p.prices.EUR?.sourceFileName || p.prices.USD?.sourceFileName || p.prices.CNY?.sourceFileName || '',
    type: 'text',
    width: 30,
  },
  { key: 'stockStatus', label: 'Stock Status', getValue: (p) => p.inventory.status, type: 'text', width: 18 },
  { key: 'availableQty', label: 'Available Qty', getValue: (p) => p.inventory.availableQuantity, type: 'number', width: 14 },
  { key: 'warehouse', label: 'Warehouse', getValue: (p) => p.inventory.warehouse, type: 'text', width: 24 },
  { key: 'countryOfOrigin', label: 'Country of Origin', getValue: (p) => p.countryOfOrigin, type: 'text', width: 18 },
  { key: 'status', label: 'Product Status', getValue: (p) => p.status, type: 'text', width: 14 },
  { key: 'note', label: 'Note', getValue: (p) => p.note, type: 'text', width: 32 },
];

function writeSheetWithTextCodes(
  rows: Record<string, string | number | null>[],
  columns: { label: string; type: 'text' | 'number' | 'code'; width: number }[],
): XLSX.WorkSheet {
  const aoa: (string | number)[][] = [columns.map((c) => c.label)];
  for (const row of rows) {
    aoa.push(
      columns.map((c) => {
        const v = row[c.label];
        if (v === null || v === undefined) return '';
        if (c.type === 'number') return typeof v === 'number' ? v : '';
        return sanitizeSpreadsheetText(String(v));
      }),
    );
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = columns.map((c) => ({ wch: c.width }));
  if (aoa.length > 0 && columns.length > 0) {
    const lastCol = XLSX.utils.encode_col(columns.length - 1);
    ws['!autofilter'] = { ref: `A1:${lastCol}${aoa.length}` };
  }

  // Enforce explicit string cell format ('@') for Order Codes & IDs so Excel keeps leading zeros
  for (let r = 1; r < aoa.length; r++) {
    for (let c = 0; c < columns.length; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      if (!cell) continue;
      if (columns[c].type === 'code') {
        cell.t = 's';
        cell.z = '@';
        cell.v = String(cell.v ?? '');
      } else if (columns[c].type === 'number' && typeof cell.v === 'number') {
        cell.t = 'n';
        cell.z = '#,##0.00';
      }
    }
  }
  return ws;
}

export function exportProductsWorkbook(
  fileName: string,
  products: ProductRecord[],
  selectedColumnKeys: string[],
  includeHistory?: PriceHistoryRecord[],
): void {
  const cols = ALL_EXPORT_COLUMNS.filter((c) => selectedColumnKeys.includes(c.key));
  const activeCols = cols.length > 0 ? cols : ALL_EXPORT_COLUMNS.slice(0, 14);

  const wb = XLSX.utils.book_new();
  const productRows = products.map((p) => {
    const obj: Record<string, string | number | null> = {};
    for (const c of activeCols) {
      obj[c.label] = c.getValue(p);
    }
    return obj;
  });

  const wsProducts = writeSheetWithTextCodes(productRows, activeCols);
  XLSX.utils.book_append_sheet(wb, wsProducts, 'Products');

  // Optional secondary sheet for Price History / Comparison
  if (includeHistory && includeHistory.length > 0) {
    const histCols: { label: string; type: 'text' | 'number' | 'code'; width: number }[] = [
      { label: 'Brand', type: 'text', width: 16 },
      { label: 'Product Name', type: 'text', width: 30 },
      { label: 'Order Code', type: 'code', width: 18 },
      { label: 'Currency', type: 'text', width: 10 },
      { label: 'Previous Price', type: 'number', width: 15 },
      { label: 'New Price', type: 'number', width: 15 },
      { label: 'Price Difference', type: 'number', width: 16 },
      { label: 'Percent Change (%)', type: 'number', width: 18 },
      { label: 'Change Type', type: 'text', width: 16 },
      { label: 'Previous Effective Date', type: 'text', width: 20 },
      { label: 'New Effective Date', type: 'text', width: 18 },
      { label: 'Source Price List', type: 'text', width: 30 },
    ];
    const histRows = includeHistory.map((h) => ({
      Brand: h.brandName,
      'Product Name': h.productName,
      'Order Code': h.orderCode,
      Currency: h.currency,
      'Previous Price': h.previousPrice,
      'New Price': h.newPrice,
      'Price Difference': h.priceDifference,
      'Percent Change (%)': h.percentChange,
      'Change Type': h.changeType,
      'Previous Effective Date': h.previousEffectiveDate,
      'New Effective Date': h.newEffectiveDate,
      'Source Price List': h.sourcePriceList,
    }));
    const wsHist = writeSheetWithTextCodes(histRows, histCols);
    XLSX.utils.book_append_sheet(wb, wsHist, 'Price History');
  }

  XLSX.writeFile(wb, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
}

export function exportPriceHistoryWorkbook(
  fileName: string,
  history: PriceHistoryRecord[],
  sheetTitle = 'Price Comparison',
): void {
  const wb = XLSX.utils.book_new();
  const cols: { label: string; type: 'text' | 'number' | 'code'; width: number }[] = [
    { label: 'Brand', type: 'text', width: 16 },
    { label: 'Supplier', type: 'text', width: 26 },
    { label: 'Product Name', type: 'text', width: 30 },
    { label: 'Order Code', type: 'code', width: 18 },
    { label: 'Currency', type: 'text', width: 10 },
    { label: 'Previous Price', type: 'number', width: 15 },
    { label: 'New Price', type: 'number', width: 15 },
    { label: 'Price Difference', type: 'number', width: 16 },
    { label: 'Percent Change (%)', type: 'number', width: 18 },
    { label: 'Change Status', type: 'text', width: 16 },
    { label: 'Previous Effective Date', type: 'text', width: 20 },
    { label: 'New Effective Date', type: 'text', width: 18 },
    { label: 'Source Price List', type: 'text', width: 30 },
    { label: 'Approved By', type: 'text', width: 24 },
  ];
  const rows = history.map((h) => ({
    Brand: h.brandName,
    Supplier: h.supplierName,
    'Product Name': h.productName,
    'Order Code': h.orderCode,
    Currency: h.currency,
    'Previous Price': h.previousPrice,
    'New Price': h.newPrice,
    'Price Difference': h.priceDifference,
    'Percent Change (%)': h.percentChange,
    'Change Status': h.changeType,
    'Previous Effective Date': h.previousEffectiveDate,
    'New Effective Date': h.newEffectiveDate,
    'Source Price List': h.sourcePriceList,
    'Approved By': h.approvedByEmail,
  }));
  const ws = writeSheetWithTextCodes(rows, cols);
  XLSX.utils.book_append_sheet(wb, ws, sheetTitle);
  XLSX.writeFile(wb, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
}

export function getExportPriceCurrencies(product: ProductRecord): CurrencyCode[] {
  return (['EUR', 'USD', 'CNY'] as CurrencyCode[]).filter(
    (c) => product.prices[c]?.price !== null && product.prices[c]?.price !== undefined,
  );
}
