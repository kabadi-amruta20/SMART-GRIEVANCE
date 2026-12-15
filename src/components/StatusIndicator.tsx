import {
  CheckCircle2,
  Clock,
  Eye,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { ComplaintStatus, StatusHistoryItem } from '../types/grievance';

const STATUS_META: Record<
  ComplaintStatus,
  { colorClass: string; Icon: typeof Clock; stepIndex: number }
> = {
  Submitted: { colorClass: 'text-slate-700', Icon: Clock, stepIndex: 0 },
  'Under Review': { colorClass: 'text-amber-700', Icon: Eye, stepIndex: 1 },
  'In Progress': { colorClass: 'text-blue-700', Icon: Wrench, stepIndex: 2 },
  Resolved: { colorClass: 'text-emerald-700', Icon: CheckCircle2, stepIndex: 3 },
  Rejected: { colorClass: 'text-red-700', Icon: XCircle, stepIndex: 3 },
};

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function StatusIndicator({ status }: { status: ComplaintStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.Submitted;
  const Icon = meta.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap ${meta.colorClass}`}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function StatusProgressRail({ status }: { status: ComplaintStatus }) {
  const isRejected = status === 'Rejected';
  const steps: ComplaintStatus[] = isRejected
    ? ['Submitted', 'Under Review', 'Rejected']
    : ['Submitted', 'Under Review', 'In Progress', 'Resolved'];

  const activeIdx = isRejected
    ? 2
    : STATUS_META[status]?.stepIndex ?? 0;

  return (
    <div className="w-full" aria-label="Complaint progress stages">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {steps.map((step, index) => {
          const completed = index < activeIdx;
          const current = index === activeIdx;
          const barClass =
            isRejected && current
              ? 'bg-red-600'
              : completed || current
                ? 'bg-blue-700'
                : 'bg-slate-200';

          const textClass =
            isRejected && current
              ? 'text-red-700 font-semibold'
              : current
                ? 'text-slate-900 font-semibold'
                : completed
                  ? 'text-slate-700 font-medium'
                  : 'text-slate-400';

          return (
            <div key={step} className="space-y-2">
              <div className={`h-1.5 w-full rounded-sm transition-colors ${barClass}`} />
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className={textClass}>
                  0{index + 1}. {step}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function StatusHistoryTimeline({ items }: { items: StatusHistoryItem[] }) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        No status updates recorded yet.
      </p>
    );
  }

  return (
    <ol className="divide-y divide-slate-200 border-t border-b border-slate-200">
      {items.map((item) => (
        <li key={item.id} className="py-4 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-6">
          <div className="sm:w-44 shrink-0">
            <StatusIndicator status={item.status} />
            <div className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
              {formatDateTime(item.createdAt)}
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm text-slate-800 leading-relaxed">{item.remarks}</p>
            <p className="mt-1 text-xs text-slate-500">
              Recorded by {item.updatedByName}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
