import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ErrorAlert } from '../components/ErrorAlert';
import { Spinner } from '../components/Spinner';
import { StatusBadge } from '../components/StatusBadge';
import { useJobsStore } from '../store/useJobsStore';
import { JobSummary } from '../types/job';

const finalStatuses = ['completed', 'cancelled', 'failed'];

const formatDate = (iso: string): string =>
  new Date(iso).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

const cardClass =
  'rounded-2xl border border-slate-200 bg-white/90 shadow-[0_14px_40px_-24px_rgba(15,23,42,0.45)] backdrop-blur';

export function DashboardPage(): JSX.Element {
  const [urlsInput, setUrlsInput] = useState('');

  const {
    jobs,
    jobsLoading,
    jobsError,
    activeJobId,
    activeJobDetails,
    activeJobLoading,
    activeJobError,
    isCreatingJob,
    isCancellingJob,
    loadJobs,
    createJob,
    selectActiveJob,
    cancelActiveJob,
    stopPollingActiveJob,
  } = useJobsStore();

  const activeJobIsFinal =
    activeJobDetails?.status && finalStatuses.includes(activeJobDetails.status);

  useEffect(() => {
    void loadJobs();

    const refresh = window.setInterval(() => {
      void loadJobs();
    }, 6000);

    return () => {
      window.clearInterval(refresh);
      stopPollingActiveJob();
    };
  }, [loadJobs, stopPollingActiveJob]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const urls = urlsInput
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    if (urls.length === 0) {
      return;
    }

    await createJob(urls);
    setUrlsInput('');
  };

  const sortedJobs = useMemo(
    () => [...jobs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [jobs],
  );

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-6 px-4 py-8 text-slate-900 md:px-6 xl:grid-cols-[360px_1fr]">
      <div className="space-y-6">
        <section className={`${cardClass} animate-fadeInUp p-5`}>
          <h2 className="text-lg font-semibold">Create Job</h2>
          <p className="mt-1 text-sm text-slate-500">One URL per line</p>

          <form className="mt-4 space-y-4" onSubmit={onSubmit}>
            <textarea
              value={urlsInput}
              onChange={(event) => setUrlsInput(event.target.value)}
              className="h-48 w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none ring-cyan-500 transition focus:ring"
              placeholder="https://example.com&#10;https://openai.com"
            />
            <button
              type="submit"
              disabled={isCreatingJob}
              className="inline-flex w-full items-center justify-center rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:bg-cyan-300"
            >
              {isCreatingJob ? 'Starting...' : 'Start check'}
            </button>
          </form>
        </section>

        <section className={`${cardClass} animate-fadeInUp p-5`}>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Jobs List</h2>
            {jobsLoading && <Spinner />}
          </div>

          {jobsError && <ErrorAlert message={jobsError} />}

          <div className="space-y-2">
            {sortedJobs.map((job) => (
              <JobListItem
                key={job.id}
                job={job}
                isActive={job.id === activeJobId}
                onSelect={selectActiveJob}
              />
            ))}

            {!jobsLoading && sortedJobs.length === 0 && (
              <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
                No jobs yet.
              </p>
            )}
          </div>
        </section>
      </div>

      <section className={`${cardClass} animate-fadeInUp p-5`}>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Active Job Details</h2>
          {activeJobDetails && <StatusBadge status={activeJobDetails.status} />}
        </div>

        {activeJobError && <ErrorAlert message={activeJobError} />}

        {!activeJobId && (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">
            Select a job from the list to inspect details.
          </p>
        )}

        {activeJobId && activeJobLoading && !activeJobDetails && (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Spinner />
            Loading job details...
          </div>
        )}

        {activeJobDetails && (
          <>
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Job ID</p>
                <p className="mt-1 break-all font-mono text-sm">{activeJobDetails.id}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Created</p>
                <p className="mt-1 text-sm">{formatDate(activeJobDetails.createdAt)}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Progress</p>
                <p className="mt-1 text-sm font-medium">
                  {activeJobDetails.progress.processedCount} /{' '}
                  {activeJobDetails.progress.totalCount} processed
                </p>
              </div>
              <div>
                <button
                  type="button"
                  disabled={Boolean(activeJobIsFinal) || isCancellingJob}
                  onClick={() => {
                    void cancelActiveJob();
                  }}
                  className="inline-flex items-center rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isCancellingJob ? 'Cancelling...' : 'Cancel job'}
                </button>
              </div>
            </div>

            <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">URL</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">HTTP</th>
                    <th className="px-3 py-2">Error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {activeJobDetails.urls.map((item, index) => (
                    <tr key={`${item.url}-${index}`}>
                      <td className="max-w-[360px] truncate px-3 py-2 font-mono text-xs sm:text-sm">
                        {item.url}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="px-3 py-2">{item.httpStatusCode ?? '-'}</td>
                      <td className="max-w-[340px] truncate px-3 py-2 text-rose-700">
                        {item.errorMessage ?? '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

interface JobListItemProps {
  job: JobSummary;
  isActive: boolean;
  onSelect: (jobId: string) => Promise<void>;
}

function JobListItem({ job, isActive, onSelect }: JobListItemProps): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => {
        void onSelect(job.id);
      }}
      className={`w-full rounded-xl border p-3 text-left transition ${
        isActive
          ? 'border-cyan-300 bg-cyan-50'
          : 'border-slate-200 bg-white hover:border-cyan-200'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="max-w-[200px] truncate font-mono text-xs text-slate-600 sm:text-sm">
          {job.id}
        </p>
        <StatusBadge status={job.status} />
      </div>
      <p className="mt-2 text-xs text-slate-500">{formatDate(job.createdAt)}</p>
      <p className="mt-1 text-xs font-medium text-slate-600">
        Success: {job.stats.successCount} | Error: {job.stats.errorCount}
      </p>
    </button>
  );
}
