import { JobStatus, UrlStatus } from '../types/job';

interface StatusBadgeProps {
  status: JobStatus | UrlStatus;
}

const badgeClassByStatus: Record<JobStatus | UrlStatus, string> = {
  pending: 'bg-slate-100 text-slate-700 border-slate-200',
  in_progress: 'bg-amber-100 text-amber-700 border-amber-200',
  completed: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  cancelled: 'bg-zinc-200 text-zinc-700 border-zinc-300',
  failed: 'bg-rose-100 text-rose-700 border-rose-200',
  success: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  error: 'bg-rose-100 text-rose-700 border-rose-200',
};

const labelByStatus: Record<JobStatus | UrlStatus, string> = {
  pending: 'Pending',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  failed: 'Failed',
  success: 'Success',
  error: 'Error',
};

export function StatusBadge({ status }: StatusBadgeProps): JSX.Element {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-1 text-xs font-semibold ${badgeClassByStatus[status]}`}
    >
      {labelByStatus[status]}
    </span>
  );
}
