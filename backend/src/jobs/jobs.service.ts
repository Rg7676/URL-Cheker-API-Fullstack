import {
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  OnModuleDestroy,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import { randomUUID } from 'crypto';
import { JobStatus } from '../common/enums/job-status.enum';
import { UrlStatus } from '../common/enums/url-status.enum';
import {
  MAX_URL_CONCURRENCY_PER_JOB,
  URL_CHECK_JOB_NAME,
  URL_CHECK_QUEUE,
} from './constants';
import { CreateJobDto } from './dto/create-job.dto';
import {
  JobDetailsDto,
  JobSummaryDto,
  StoredJob,
  StoredUrlItem,
  UrlCheckQueuePayload,
} from './jobs.types';

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const isFinalUrlStatus = (status: UrlStatus): boolean =>
  status === UrlStatus.Success ||
  status === UrlStatus.Error ||
  status === UrlStatus.Cancelled;

@Injectable()
export class JobsService implements OnModuleDestroy {
  private readonly jobs = new Map<string, StoredJob>();
  private readonly activeChecksByJob = new Map<string, number>();

  constructor(
    @Inject(URL_CHECK_QUEUE)
    private readonly queue: Queue<UrlCheckQueuePayload>,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }

  async createJob(dto: CreateJobDto): Promise<{ jobId: string }> {
    const id = randomUUID();
    const now = new Date().toISOString();

    const job: StoredJob = {
      id,
      createdAt: now,
      status: JobStatus.Pending,
      cancelRequested: false,
      urls: dto.urls.map((url) => ({
        url,
        status: UrlStatus.Pending,
        httpStatusCode: null,
        errorMessage: null,
        startedAt: null,
        finishedAt: null,
        durationMs: null,
      })),
    };

    this.jobs.set(id, job);

    try {
      await this.queue.addBulk(
        job.urls.map((urlItem, index) => ({
          name: URL_CHECK_JOB_NAME,
          data: {
            jobId: id,
            urlIndex: index,
            url: urlItem.url,
          },
        })),
      );
    } catch (error) {
      this.jobs.delete(id);
      throw new InternalServerErrorException(
        'Failed to enqueue URL checks for this job.',
      );
    }

    return { jobId: id };
  }

  listJobs(): JobSummaryDto[] {
    return Array.from(this.jobs.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((job) => ({
        id: job.id,
        createdAt: job.createdAt,
        status: job.status,
        urlsCount: job.urls.length,
        stats: this.getStats(job),
      }));
  }

  getJobDetails(id: string): JobDetailsDto {
    const job = this.getJobOrThrow(id);
    const processedCount = job.urls.filter((item) =>
      isFinalUrlStatus(item.status),
    ).length;

    return {
      id: job.id,
      createdAt: job.createdAt,
      status: job.status,
      urls: job.urls.map((item) => ({ ...item })),
      progress: {
        processedCount,
        totalCount: job.urls.length,
      },
    };
  }

  cancelJob(id: string): void {
    const job = this.getJobOrThrow(id);

    if (
      job.status === JobStatus.Completed ||
      job.status === JobStatus.Cancelled ||
      job.status === JobStatus.Failed
    ) {
      return;
    }

    job.cancelRequested = true;
    job.status = JobStatus.Cancelled;

    for (const item of job.urls) {
      if (item.status === UrlStatus.Pending) {
        item.status = UrlStatus.Cancelled;
        item.finishedAt = new Date().toISOString();
      }
    }

    this.refreshJobStatus(job);
  }

  async tryStartUrlCheck(
    jobId: string,
    urlIndex: number,
  ): Promise<{ url: string } | null> {
    const job = this.jobs.get(jobId);
    if (!job) {
      return null;
    }

    const item = job.urls[urlIndex];
    if (!item || item.status !== UrlStatus.Pending) {
      return null;
    }

    const acquired = await this.acquireJobSlot(jobId);
    if (!acquired) {
      return null;
    }

    if (job.cancelRequested || item.status !== UrlStatus.Pending) {
      this.releaseJobSlot(jobId);
      return null;
    }

    item.status = UrlStatus.InProgress;
    item.startedAt = new Date().toISOString();

    if (job.status === JobStatus.Pending) {
      job.status = JobStatus.InProgress;
    }

    return { url: item.url };
  }

  completeUrlCheckSuccess(
    jobId: string,
    urlIndex: number,
    httpStatusCode: number,
  ): void {
    const job = this.jobs.get(jobId);
    const item = job?.urls[urlIndex];

    if (!job || !item || item.status !== UrlStatus.InProgress) {
      this.releaseJobSlot(jobId);
      return;
    }

    this.finalizeUrlItem(item, UrlStatus.Success, null, httpStatusCode);
    this.releaseJobSlot(jobId);
    this.refreshJobStatus(job);
  }

  completeUrlCheckError(
    jobId: string,
    urlIndex: number,
    errorMessage: string,
    httpStatusCode?: number,
  ): void {
    const job = this.jobs.get(jobId);
    const item = job?.urls[urlIndex];

    if (!job || !item || item.status !== UrlStatus.InProgress) {
      this.releaseJobSlot(jobId);
      return;
    }

    this.finalizeUrlItem(
      item,
      UrlStatus.Error,
      errorMessage,
      httpStatusCode ?? null,
    );
    this.releaseJobSlot(jobId);
    this.refreshJobStatus(job);
  }

  private finalizeUrlItem(
    item: StoredUrlItem,
    nextStatus: UrlStatus.Success | UrlStatus.Error,
    errorMessage: string | null,
    httpStatusCode: number | null,
  ): void {
    const finishedAt = new Date();
    item.status = nextStatus;
    item.httpStatusCode = httpStatusCode;
    item.errorMessage = errorMessage;
    item.finishedAt = finishedAt.toISOString();

    if (item.startedAt) {
      item.durationMs = finishedAt.getTime() - new Date(item.startedAt).getTime();
    } else {
      item.durationMs = null;
    }
  }

  private refreshJobStatus(job: StoredJob): void {
    if (job.status === JobStatus.Failed) {
      return;
    }

    const hasPending = job.urls.some((item) => item.status === UrlStatus.Pending);
    const hasInProgress = job.urls.some(
      (item) => item.status === UrlStatus.InProgress,
    );

    if (job.cancelRequested) {
      job.status = JobStatus.Cancelled;
      return;
    }

    if (!hasPending && !hasInProgress) {
      job.status = JobStatus.Completed;
      return;
    }

    const hasProcessed = job.urls.some((item) => isFinalUrlStatus(item.status));
    job.status = hasProcessed || hasInProgress ? JobStatus.InProgress : JobStatus.Pending;
  }

  private getStats(job: StoredJob): {
    successCount: number;
    errorCount: number;
    pendingCount: number;
    inProgressCount: number;
    cancelledCount: number;
  } {
    return job.urls.reduce(
      (acc, item) => {
        switch (item.status) {
          case UrlStatus.Success:
            acc.successCount += 1;
            break;
          case UrlStatus.Error:
            acc.errorCount += 1;
            break;
          case UrlStatus.Pending:
            acc.pendingCount += 1;
            break;
          case UrlStatus.InProgress:
            acc.inProgressCount += 1;
            break;
          case UrlStatus.Cancelled:
            acc.cancelledCount += 1;
            break;
          default:
            break;
        }

        return acc;
      },
      {
        successCount: 0,
        errorCount: 0,
        pendingCount: 0,
        inProgressCount: 0,
        cancelledCount: 0,
      },
    );
  }

  private getJobOrThrow(id: string): StoredJob {
    const job = this.jobs.get(id);
    if (!job) {
      throw new NotFoundException(`Job ${id} not found.`);
    }

    return job;
  }

  private async acquireJobSlot(jobId: string): Promise<boolean> {
    while (true) {
      const job = this.jobs.get(jobId);

      if (
        !job ||
        job.cancelRequested ||
        job.status === JobStatus.Cancelled ||
        job.status === JobStatus.Failed
      ) {
        return false;
      }

      const current = this.activeChecksByJob.get(jobId) ?? 0;
      if (current < MAX_URL_CONCURRENCY_PER_JOB) {
        this.activeChecksByJob.set(jobId, current + 1);
        return true;
      }

      await sleep(100);
    }
  }

  private releaseJobSlot(jobId: string): void {
    const current = this.activeChecksByJob.get(jobId) ?? 0;
    const next = Math.max(0, current - 1);

    if (next === 0) {
      this.activeChecksByJob.delete(jobId);
      return;
    }

    this.activeChecksByJob.set(jobId, next);
  }
}
