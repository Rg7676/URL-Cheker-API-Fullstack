import { ApiProperty } from '@nestjs/swagger';
import { JobStatus } from '../common/enums/job-status.enum';
import { UrlStatus } from '../common/enums/url-status.enum';

export interface StoredUrlItem {
  url: string;
  status: UrlStatus;
  httpStatusCode: number | null;
  errorMessage: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
}

export interface StoredJob {
  id: string;
  createdAt: string;
  status: JobStatus;
  cancelRequested: boolean;
  urls: StoredUrlItem[];
}

export interface UrlCheckQueuePayload {
  jobId: string;
  urlIndex: number;
  url: string;
}

export class JobStatsDto {
  @ApiProperty()
  successCount!: number;

  @ApiProperty()
  errorCount!: number;

  @ApiProperty()
  pendingCount!: number;

  @ApiProperty()
  inProgressCount!: number;

  @ApiProperty()
  cancelledCount!: number;
}

export class JobSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty({ enum: JobStatus })
  status!: JobStatus;

  @ApiProperty()
  urlsCount!: number;

  @ApiProperty({ type: JobStatsDto })
  stats!: JobStatsDto;
}

export class UrlItemDto {
  @ApiProperty()
  url!: string;

  @ApiProperty({ enum: UrlStatus })
  status!: UrlStatus;

  @ApiProperty({ nullable: true })
  httpStatusCode!: number | null;

  @ApiProperty({ nullable: true })
  errorMessage!: string | null;

  @ApiProperty({ nullable: true })
  startedAt!: string | null;

  @ApiProperty({ nullable: true })
  finishedAt!: string | null;

  @ApiProperty({ nullable: true })
  durationMs!: number | null;
}

export class ProgressDto {
  @ApiProperty()
  processedCount!: number;

  @ApiProperty()
  totalCount!: number;
}

export class JobDetailsDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty({ enum: JobStatus })
  status!: JobStatus;

  @ApiProperty({ type: UrlItemDto, isArray: true })
  urls!: UrlItemDto[];

  @ApiProperty({ type: ProgressDto })
  progress!: ProgressDto;
}
