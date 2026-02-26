import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import axios from 'axios';
import { Job, Worker } from 'bullmq';
import { REDIS_CONNECTION, URL_CHECK_QUEUE_NAME } from './constants';
import { JobsService } from './jobs.service';
import { UrlCheckQueuePayload } from './jobs.types';

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const randomDelayMs = (): number => Math.floor(Math.random() * 10_001);

const toNumber = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

@Injectable()
export class JobsProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsProcessor.name);
  private worker?: Worker<UrlCheckQueuePayload>;

  constructor(
    private readonly jobsService: JobsService,
    @Inject(REDIS_CONNECTION)
    private readonly redisConnection: { host: string; port: number; password?: string },
  ) {}

  onModuleInit(): void {
    this.worker = new Worker<UrlCheckQueuePayload>(
      URL_CHECK_QUEUE_NAME,
      async (job) => this.process(job),
      {
        connection: this.redisConnection,
        concurrency: 100,
      },
    );

    this.worker.on('failed', (job, error) => {
      const id = job?.id ?? 'unknown';
      this.logger.error(`Queue job ${id} failed: ${error.message}`);
    });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
    }
  }

  private async process(job: Job<UrlCheckQueuePayload>): Promise<void> {
    const { jobId, urlIndex } = job.data;
    const started = await this.jobsService.tryStartUrlCheck(jobId, urlIndex);

    if (!started) {
      return;
    }

    const requestTimeoutMs = toNumber(process.env.REQUEST_TIMEOUT_MS, 10_000);

    try {
      const response = await axios.head(started.url, {
        timeout: requestTimeoutMs,
        maxRedirects: 5,
        validateStatus: () => true,
      });

      await wait(randomDelayMs());
      this.jobsService.completeUrlCheckSuccess(jobId, urlIndex, response.status);
    } catch (error) {
      await wait(randomDelayMs());

      if (axios.isAxiosError(error)) {
        const statusCode = error.response?.status;
        this.jobsService.completeUrlCheckError(
          jobId,
          urlIndex,
          error.message,
          statusCode,
        );
        return;
      }

      this.jobsService.completeUrlCheckError(
        jobId,
        urlIndex,
        'Unexpected error while checking URL.',
      );
    }
  }
}
