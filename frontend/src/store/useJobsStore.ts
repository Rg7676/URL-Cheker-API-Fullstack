import axios from 'axios';
import { create } from 'zustand';
import { jobsApi } from '../api/jobs';
import { JobDetails, JobStatus, JobSummary } from '../types/job';

const finalStatuses: JobStatus[] = ['completed', 'cancelled', 'failed'];

const getErrorMessage = (error: unknown): string => {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.message ?? error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'Unexpected error';
};

interface LoadDetailsOptions {
  silent?: boolean;
}

interface JobsStore {
  jobs: JobSummary[];
  jobsLoading: boolean;
  jobsError: string | null;

  activeJobId: string | null;
  activeJobDetails: JobDetails | null;
  activeJobLoading: boolean;
  activeJobError: string | null;

  isCreatingJob: boolean;
  isCancellingJob: boolean;

  pollingTimerId: number | null;
  detailsAbortController: AbortController | null;
  detailsRequestId: number;

  loadJobs: () => Promise<void>;
  createJob: (urls: string[]) => Promise<string>;
  selectActiveJob: (jobId: string) => Promise<void>;
  loadActiveJobDetails: (
    jobId?: string,
    options?: LoadDetailsOptions,
  ) => Promise<void>;
  startPollingActiveJob: () => void;
  stopPollingActiveJob: () => void;
  cancelActiveJob: () => Promise<void>;
}

export const useJobsStore = create<JobsStore>((set, get) => ({
  jobs: [],
  jobsLoading: false,
  jobsError: null,

  activeJobId: null,
  activeJobDetails: null,
  activeJobLoading: false,
  activeJobError: null,

  isCreatingJob: false,
  isCancellingJob: false,

  pollingTimerId: null,
  detailsAbortController: null,
  detailsRequestId: 0,

  loadJobs: async () => {
    set({ jobsLoading: true, jobsError: null });

    try {
      const jobs = await jobsApi.getJobs();
      set({ jobs, jobsLoading: false });
    } catch (error) {
      set({ jobsError: getErrorMessage(error), jobsLoading: false });
    }
  },

  createJob: async (urls: string[]) => {
    set({ isCreatingJob: true, activeJobError: null });

    try {
      const { jobId } = await jobsApi.createJob({ urls });
      set({
        activeJobId: jobId,
        activeJobDetails: null,
        activeJobError: null,
        isCreatingJob: false,
      });

      await Promise.all([
        get().loadJobs(),
        get().loadActiveJobDetails(jobId, { silent: false }),
      ]);
      get().startPollingActiveJob();
      return jobId;
    } catch (error) {
      set({ isCreatingJob: false, activeJobError: getErrorMessage(error) });
      throw error;
    }
  },

  selectActiveJob: async (jobId: string) => {
    if (jobId === get().activeJobId) {
      return;
    }

    get().stopPollingActiveJob();
    set({
      activeJobId: jobId,
      activeJobDetails: null,
      activeJobError: null,
    });

    await get().loadActiveJobDetails(jobId, { silent: false });
    get().startPollingActiveJob();
  },

  loadActiveJobDetails: async (jobId, options) => {
    const targetJobId = jobId ?? get().activeJobId;
    if (!targetJobId) {
      return;
    }

    const previousController = get().detailsAbortController;
    if (previousController) {
      previousController.abort();
    }

    const requestId = get().detailsRequestId + 1;
    const controller = new AbortController();

    set({
      detailsRequestId: requestId,
      detailsAbortController: controller,
      activeJobError: null,
      activeJobLoading: options?.silent ? get().activeJobLoading : true,
    });

    try {
      const details = await jobsApi.getJobById(targetJobId, controller.signal);
      const state = get();

      if (
        state.detailsRequestId !== requestId ||
        state.activeJobId !== targetJobId
      ) {
        return;
      }

      set((currentState) => ({
        activeJobDetails: details,
        activeJobLoading: false,
        jobs: currentState.jobs.map((jobSummary) =>
          jobSummary.id === details.id
            ? {
                ...jobSummary,
                status: details.status,
                stats: {
                  successCount: details.urls.filter(
                    (item) => item.status === 'success',
                  ).length,
                  errorCount: details.urls.filter((item) => item.status === 'error')
                    .length,
                  pendingCount: details.urls.filter(
                    (item) => item.status === 'pending',
                  ).length,
                  inProgressCount: details.urls.filter(
                    (item) => item.status === 'in_progress',
                  ).length,
                  cancelledCount: details.urls.filter(
                    (item) => item.status === 'cancelled',
                  ).length,
                },
              }
            : jobSummary,
        ),
      }));
    } catch (error) {
      if (axios.isAxiosError(error) && error.code === 'ERR_CANCELED') {
        return;
      }

      const state = get();
      if (
        state.detailsRequestId !== requestId ||
        state.activeJobId !== targetJobId
      ) {
        return;
      }

      set({ activeJobError: getErrorMessage(error), activeJobLoading: false });
    }
  },

  startPollingActiveJob: () => {
    get().stopPollingActiveJob();

    const scheduleNext = () => {
      const timer = window.setTimeout(async () => {
        const stateBefore = get();
        const jobId = stateBefore.activeJobId;

        if (!jobId) {
          return;
        }

        await get().loadActiveJobDetails(jobId, { silent: true });

        const stateAfter = get();
        const sameJob = stateAfter.activeJobId === jobId;
        const status = stateAfter.activeJobDetails?.status;
        const isFinal = status ? finalStatuses.includes(status) : false;

        if (sameJob && !isFinal) {
          scheduleNext();
        }
      }, 2000);

      set({ pollingTimerId: timer });
    };

    scheduleNext();
  },

  stopPollingActiveJob: () => {
    const timer = get().pollingTimerId;
    if (timer) {
      window.clearTimeout(timer);
    }

    const controller = get().detailsAbortController;
    if (controller) {
      controller.abort();
    }

    set({
      pollingTimerId: null,
      detailsAbortController: null,
    });
  },

  cancelActiveJob: async () => {
    const jobId = get().activeJobId;
    if (!jobId) {
      return;
    }

    set({ isCancellingJob: true, activeJobError: null });

    try {
      await jobsApi.cancelJob(jobId);
      await Promise.all([
        get().loadActiveJobDetails(jobId, { silent: false }),
        get().loadJobs(),
      ]);
      get().stopPollingActiveJob();
    } catch (error) {
      set({ activeJobError: getErrorMessage(error) });
      throw error;
    } finally {
      set({ isCancellingJob: false });
    }
  },
}));
