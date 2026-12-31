import { ArrowRight, FileSpreadsheet, Search } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { NavSection, PimWorkspaceState, ProductRecord } from '../types/pim.ts';
import {
  computeDashboardStats,
  formatCurrency,
  formatPercentChange,
} from '../utils/pimLogic.ts';
import { ChangeTypeText, StockStatusText } from './StatusText.tsx';

interface DashboardViewProps {
  state: PimWorkspaceState;
  onNavigate: (section: NavSection) => void;
  onQuickSearch: (query: string) => void;
  onSelectProduct: (product: ProductRecord) => void;
}

export function DashboardView({
  state,
  onNavigate,
  onQuickSearch,
  onSelectProduct,
}: DashboardViewProps) {
  const stats = computeDashboardStats(state);

  const kpis = [
    { label: 'Total Products', value: stats.totalProducts, target: 'products' as NavSection },
    { label: 'Total Brands', value: stats.totalBrands, target: 'brands' as NavSection },
    { label: 'Total Suppliers', value: stats.totalSuppliers, target: 'suppliers' as NavSection },
    {
      label: 'Updated Prices (2026)',
      value: stats.productsWithUpdatedPrices,
      target: 'pricelists' as NavSection,
    },
    {
      label: 'Products w/ Price Changes',
      value: stats.productsWithPriceChanges,
      target: 'comparison' as NavSection,
    },
    {
      label: 'Missing Price Info',
      value: stats.productsWithoutPrices,
      target: 'products' as NavSection,
      highlight: stats.productsWithoutPrices > 0 ? 'amber' : undefined,
    },
    {
      label: 'Stock Available',
      value: stats.productsInStock,
      target: 'inventory' as NavSection,
      highlight: 'green',
    },
    {
      label: 'Need Stock Confirmation',
      value: stats.productsNeedCheck,
      target: 'inventory' as NavSection,
      highlight: stats.productsNeedCheck > 0 ? 'amber' : undefined,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Quick Search Anchor Banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Centralized Product &amp; Price Overview
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Search across {stats.totalProducts} products from {stats.totalBrands} brands and{' '}
              {stats.totalSuppliers} suppliers, or jump straight into supplier price list updates.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onQuickSearch('')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>Search Products</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pricelists')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              <span>Upload Price List</span>
            </button>
          </div>
        </div>
      </section>

      {/* 8 KPI Metrics Strip — single-level clean hairline grid */}
      <section
        aria-label="Database summary metrics"
        className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 md:grid-cols-4"
      >
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onNavigate(kpi.target)}
            className="flex flex-col items-start bg-white px-4 py-4 text-left transition-colors hover:bg-slate-50"
          >
            <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
            <span
              className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
                kpi.highlight === 'amber'
                  ? 'text-amber-700'
                  : kpi.highlight === 'green'
                    ? 'text-emerald-700'
                    : 'text-slate-900'
              }`}
            >
              {kpi.value}
            </span>
          </button>
        ))}
      </section>

      {/* Analytics Row: Brand Distribution & Supplier Activity */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Brand-wise Product Distribution
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('brands')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              <span>Manage Brands</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.brandDistribution}
                margin={{ top: 4, right: 12, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #E2E8F0',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" name="Products" fill="#1D4ED8" radius={[4, 4, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Supplier Price Update Activity
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('suppliers')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              <span>View Suppliers</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.supplierActivity.map((s) => ({
                  ...s,
                  shortName: s.name.split(' ').slice(0, 2).join(' '),
                }))}
                margin={{ top: 4, right: 12, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortName"
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #E2E8F0',
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="changes"
                  name="Price Revisions & New SKUs"
                  fill="#0F172A"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Operational Lists Row 1 */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">Latest Price Changes</h3>
            <button
              type="button"
              onClick={() => onNavigate('comparison')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              Price Comparison
            </button>
          </div>
          <div className="overflow-x-auto table-scroll">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-left text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Product / Code</th>
                  <th className="px-2.5 py-2.5 font-medium text-right">Prev</th>
                  <th className="px-2.5 py-2.5 font-medium text-right">New</th>
                  <th className="px-2.5 py-2.5 font-medium text-right">%</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.latestPriceChanges.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 max-w-[190px]">
                      <span className="font-medium text-slate-900 block truncate">
                        {h.productName}
                      </span>
                      <span className="block text-[11px] text-slate-500 truncate">
                        {h.brandName} · <span className="font-mono">{h.orderCode}</span>
                      </span>
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatCurrency(h.previousPrice, h.currency)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {formatCurrency(h.newPrice, h.currency)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatPercentChange(h.percentChange)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <ChangeTypeText type={h.changeType} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">Recently Updated Price Lists</h3>
            <button
              type="button"
              onClick={() => onNavigate('pricelists')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              View All
            </button>
          </div>
          <div className="overflow-x-auto table-scroll">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-left text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Brand / File</th>
                  <th className="px-3 py-2.5 font-medium">Effective</th>
                  <th className="px-3 py-2.5 font-medium text-right">Rows</th>
                  <th className="px-3 py-2.5 font-medium text-right">Changes</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.recentPriceLists.map((pl) => (
                  <tr key={pl.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 max-w-[210px] truncate">
                      <span className="font-medium text-slate-900">{pl.brandName}</span>
                      <span className="block text-[11px] text-slate-500 truncate">
                        {pl.fileName}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {pl.effectiveDate}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {pl.totalRows}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {pl.changedCount + pl.newCount}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`text-xs font-medium whitespace-nowrap ${
                          pl.status === 'Approved'
                            ? 'text-emerald-700'
                            : pl.status === 'Pending Review'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {pl.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Operational Lists Row 2 */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">Products Requiring Attention</h3>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Inventory
            </button>
          </div>
          <div className="overflow-x-auto table-scroll">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-left text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Product</th>
                  <th className="px-3 py-2.5 font-medium">Order Code</th>
                  <th className="px-3 py-2.5 font-medium">Pricing</th>
                  <th className="px-4 py-2.5 font-medium">Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.attentionProducts.map((p) => {
                  const hasPrice =
                    p.prices.EUR?.price != null ||
                    p.prices.USD?.price != null ||
                    p.prices.CNY?.price != null;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => onSelectProduct(p)}
                          className="text-left font-medium text-slate-900 hover:text-blue-700"
                        >
                          {p.productName}
                        </button>
                        <span className="block text-[11px] text-slate-500">{p.brandName}</span>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                        {p.orderCode}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {hasPrice ? (
                          <span className="font-mono tabular-nums text-slate-700">
                            {p.prices.EUR?.price != null
                              ? formatCurrency(p.prices.EUR.price, 'EUR')
                              : formatCurrency(p.prices.USD?.price, 'USD')}
                          </span>
                        ) : (
                          <span className="font-medium text-amber-700">Missing Price</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <StockStatusText status={p.inventory.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">Recently Added Products</h3>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Product Master
            </button>
          </div>
          <div className="overflow-x-auto table-scroll">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-left text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Product</th>
                  <th className="px-3 py-2.5 font-medium">Order Code</th>
                  <th className="px-3 py-2.5 font-medium">Category</th>
                  <th className="px-4 py-2.5 font-medium text-right">Added</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.recentlyAddedProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(p)}
                        className="text-left font-medium text-slate-900 hover:text-blue-700"
                      >
                        {p.productName}
                      </button>
                      <span className="block text-[11px] text-slate-500">{p.brandName}</span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                      {p.orderCode}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{p.category}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {p.createdAt.slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
