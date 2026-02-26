import { apiClient } from './client';
import { CreateJobRequest, CreateJobResponse, JobDetails, JobSummary } from '../types/job';

export const jobsApi = {
  createJob: async (payload: CreateJobRequest): Promise<CreateJobResponse> => {
    const { data } = await apiClient.post<CreateJobResponse>('/jobs', payload);
    return data;
  },

  getJobs: async (): Promise<JobSummary[]> => {
    const { data } = await apiClient.get<JobSummary[]>('/jobs');
    return data;
  },

  getJobById: async (id: string, signal?: AbortSignal): Promise<JobDetails> => {
    const { data } = await apiClient.get<JobDetails>(`/jobs/${id}`, { signal });
    return data;
  },

  cancelJob: async (id: string): Promise<void> => {
    await apiClient.delete(`/jobs/${id}`);
  },
};
