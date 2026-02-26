export type JobStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'failed';

export type UrlStatus =
  | 'pending'
  | 'in_progress'
  | 'success'
  | 'error'
  | 'cancelled';

export interface JobStats {
  successCount: number;
  errorCount: number;
  pendingCount: number;
  inProgressCount: number;
  cancelledCount: number;
}

export interface JobSummary {
  id: string;
  createdAt: string;
  status: JobStatus;
  urlsCount: number;
  stats: JobStats;
}

export interface UrlJobItem {
  url: string;
  status: UrlStatus;
  httpStatusCode: number | null;
  errorMessage: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
}

export interface JobDetails {
  id: string;
  createdAt: string;
  status: JobStatus;
  urls: UrlJobItem[];
  progress: {
    processedCount: number;
    totalCount: number;
  };
}

export interface CreateJobRequest {
  urls: string[];
}

export interface CreateJobResponse {
  jobId: string;
}
