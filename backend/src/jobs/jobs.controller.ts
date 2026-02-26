import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { JobsService } from './jobs.service';
import { CreateJobDto } from './dto/create-job.dto';
import { JobDetailsDto, JobSummaryDto } from './jobs.types';

class CreateJobResponseDto {
  jobId!: string;
}

@ApiTags('Jobs')
@Controller('api/jobs')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a URL check job' })
  @ApiBody({ type: CreateJobDto })
  @ApiCreatedResponse({ type: CreateJobResponseDto })
  createJob(@Body() dto: CreateJobDto): Promise<{ jobId: string }> {
    return this.jobsService.createJob(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all jobs with stats' })
  @ApiOkResponse({ type: JobSummaryDto, isArray: true })
  getJobs(): JobSummaryDto[] {
    return this.jobsService.listJobs();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get full details for a specific job' })
  @ApiParam({ name: 'id', required: true })
  @ApiOkResponse({ type: JobDetailsDto })
  getJob(@Param('id') id: string): JobDetailsDto {
    return this.jobsService.getJobDetails(id);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Cancel a running/pending job' })
  @ApiParam({ name: 'id', required: true })
  @ApiNoContentResponse()
  cancelJob(@Param('id') id: string): void {
    this.jobsService.cancelJob(id);
  }
}
