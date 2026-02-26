# url-checker-fullstack

Production-style fullstack monorepo for asynchronous URL health checks.

## Stack

- Backend: NestJS + TypeScript + BullMQ + Redis + Swagger
- Frontend: React + TypeScript + Zustand + Axios + Tailwind CSS
- DevOps: Dockerfiles (backend/frontend) + docker-compose


## Quick Start (Docker)

1. Copy env examples if you want to customize values:
   - `cp .env.example .env`
   - `cp backend/.env.example backend/.env`
   - `cp frontend/.env.example frontend/.env`
2. Run everything:

```bash
docker compose up --build
```

## Services

- Frontend: http://localhost:5173
- Backend API: http://localhost:3000
- Swagger: http://localhost:3000/api/docs
- Redis: `localhost:6379`

## API Endpoints

### POST `/api/jobs`

Create a new async URL-check job.

Request:

```json
{
  "urls": ["https://example.com", "https://openai.com"]
}
```

Response:

```json
{
  "jobId": "2cdf9ef4-f5c4-4d0b-8b83-4a9607ca3620"
}
```

### GET `/api/jobs`

List all jobs with aggregated stats.

### GET `/api/jobs/:id`

Get full job details and per-URL states.

### DELETE `/api/jobs/:id`

Cancel pending URLs of a job. URLs already in progress can finish, but no new URLs start.

## Backend Notes

- Uses BullMQ + Redis queue (`url-check-queue`)
- Per-job URL processing concurrency is capped to 5
- Each URL check performs HTTP `HEAD`
- Adds artificial random delay `0-10s` before result persistence
- State is managed in memory (`Map`) for jobs + URL items
- Validation via global `ValidationPipe`

## Frontend Notes

- Zustand store slices include:
  - jobs list + loading/error
  - active job id
  - active job details + loading/error
  - polling and request cancellation
- Active job polling every 2 seconds while job is not final
- Polling and in-flight requests are safely stopped on job changes and unmount

## Local Development Without Docker

### Backend

```bash
cd backend
npm install
npm run start:dev
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Set frontend API base URL via `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:3000/api
```
