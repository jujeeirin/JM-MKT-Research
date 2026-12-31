import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  Clock,
  HelpCircle,
  Minus,
  PackageX,
  Plus,
  Truck,
} from 'lucide-react';
import type {
  ImportDiffStatus,
  InventoryStatus,
  PriceChangeType,
} from '../types/pim.ts';
import { isSafeHttpUrl } from '../utils/pimLogic.ts';

export function StockStatusText({ status }: { status: InventoryStatus }) {
  const styles: Record<InventoryStatus, { cls: string; Icon: typeof CheckCircle2 }> = {
    'In Stock': { cls: 'text-emerald-700', Icon: CheckCircle2 },
    'Low Stock': { cls: 'text-amber-700', Icon: AlertTriangle },
    'Out of Stock': { cls: 'text-red-700', Icon: PackageX },
    'On Order': { cls: 'text-blue-700', Icon: Truck },
    'Supplier Stock': { cls: 'text-slate-700', Icon: Clock },
    'Need to Check': { cls: 'text-amber-700', Icon: HelpCircle },
    Discontinued: { cls: 'text-slate-500', Icon: Minus },
  };
  const cfg = styles[status] ?? styles['Need to Check'];
  const Icon = cfg.Icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${cfg.cls}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function ChangeTypeText({ type }: { type: PriceChangeType }) {
  if (type === 'Increase') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 whitespace-nowrap">
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Increase</span>
      </span>
    );
  }
  if (type === 'Decrease') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <ArrowDownRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Decrease</span>
      </span>
    );
  }
  if (type === 'New Product') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 whitespace-nowrap">
        <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>New Product</span>
      </span>
    );
  }
  if (type === 'Discontinued') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 whitespace-nowrap">
        <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Discontinued</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 whitespace-nowrap">
      <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>No Change</span>
    </span>
  );
}

export function ImportStatusText({ status }: { status: ImportDiffStatus }) {
  const map: Record<ImportDiffStatus, string> = {
    New: 'text-blue-700 font-semibold',
    Changed: 'text-amber-700 font-semibold',
    Unchanged: 'text-slate-600 font-medium',
    Removed: 'text-red-700 font-semibold',
    Duplicate: 'text-red-700 font-semibold',
    'Missing Info': 'text-amber-800 font-semibold',
    Flagged: 'text-red-800 font-semibold',
  };
  return <span className={`text-xs whitespace-nowrap ${map[status]}`}>{status}</span>;
}

export function ProductImage({
  src,
  alt,
  className = 'h-10 w-12 rounded-md object-cover',
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const validSrc = src && isSafeHttpUrl(src) ? src : '';

  if (!validSrc || failed) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-slate-100 text-slate-400 border border-slate-200 shrink-0`}
        aria-label={alt}
      >
        <Camera className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={validSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} border border-slate-200 bg-slate-100 shrink-0`}
    />
  );
}
