import { Module } from '@nestjs/common';
import { Queue } from 'bullmq';
import {
  REDIS_CONNECTION,
  URL_CHECK_QUEUE,
  URL_CHECK_QUEUE_NAME,
} from './constants';
import { JobsController } from './jobs.controller';
import { JobsProcessor } from './jobs.processor';
import { JobsService } from './jobs.service';
import { UrlCheckQueuePayload } from './jobs.types';

const toNumber = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const buildRedisConnection = (): {
  host: string;
  port: number;
  password?: string;
} => ({
  host: process.env.REDIS_HOST ?? 'redis',
  port: toNumber(process.env.REDIS_PORT, 6379),
  password: process.env.REDIS_PASSWORD || undefined,
});

@Module({
  controllers: [JobsController],
  providers: [
    {
      provide: REDIS_CONNECTION,
      useFactory: buildRedisConnection,
    },
    {
      provide: URL_CHECK_QUEUE,
      inject: [REDIS_CONNECTION],
      useFactory: (connection: { host: string; port: number; password?: string }) =>
        new Queue<UrlCheckQueuePayload>(URL_CHECK_QUEUE_NAME, {
          connection,
          defaultJobOptions: {
            removeOnComplete: true,
            removeOnFail: 100,
          },
        }),
    },
    JobsService,
    JobsProcessor,
  ],
})
export class JobsModule {}
