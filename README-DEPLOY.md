# RankInAI — Deployment Guide

## Prerequisites

- Docker & Docker Compose v2+
- Node.js 20+ (for local development)
- PostgreSQL 16 and Redis 7 (handled by Docker Compose)

## Quick Start (Docker)

```bash
# 1. Copy env files
cp backend/.env.example .env

# 2. Set your secrets in .env
#    Required: JWT_SECRET, OPENAI_API_KEY, POSTGRES_PASSWORD

# 3. Start all services
docker compose up -d

# 4. Run database migrations
docker compose exec backend npx prisma migrate deploy

# 5. Verify
curl http://localhost:3001/health
open http://localhost:3000
```

## Production Deployment

```bash
# Use the production overlay for restart policies + resource limits
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

## Services

| Service    | Port | Description           |
|------------|------|-----------------------|
| frontend   | 3000 | Next.js application   |
| backend    | 3001 | Express API server    |
| postgres   | 5432 | PostgreSQL database   |
| redis      | 6379 | Redis (job queues)    |

## Environment Variables

See `backend/.env.example` for the full list. Key variables:

| Variable             | Required | Description                        |
|----------------------|----------|------------------------------------|
| `JWT_SECRET`         | Yes      | Random 64-char secret for auth     |
| `OPENAI_API_KEY`     | Yes      | OpenAI API key                     |
| `DATABASE_URL`       | Yes      | PostgreSQL connection string       |
| `REDIS_URL`          | Yes      | Redis connection string            |
| `GEMINI_API_KEY`     | No       | Google Gemini API key              |
| `PERPLEXITY_API_KEY` | No       | Perplexity API key                 |
| `SENTRY_DSN`         | No       | Sentry error tracking DSN          |
| `FRONTEND_URL`       | Yes      | Frontend URL for CORS              |

## CI/CD

GitHub Actions workflows are in `.github/workflows/`:

- **ci.yml** — Runs on every push to `main` and PRs: lint, typecheck, test, build
- **deploy.yml** — Runs on push to `main` after CI passes: builds Docker images, pushes to GHCR, deploys (placeholder)

### Setting up CI

1. Ensure your repo has GitHub Actions enabled
2. Database and Redis are provisioned as service containers in CI — no setup needed

### Setting up Deployment

1. Add these repository secrets:
   - `DEPLOY_HOST` — server hostname or IP
   - `DEPLOY_USER` — SSH user
   - `DEPLOY_KEY` — SSH private key
2. Update the deploy step in `.github/workflows/deploy.yml`

## Monitoring

### Sentry

Set `SENTRY_DSN` in your environment to enable error tracking. Sentry captures:
- Unhandled exceptions
- Unhandled promise rejections
- Request-level error context

### Health Checks

All Docker services have health checks configured:

```bash
# Check backend health
curl http://localhost:3001/health

# Check Docker service health
docker compose ps
```

## Database Migrations

```bash
# Create a new migration (development)
cd backend && npx prisma migrate dev --name <migration_name>

# Apply migrations (production)
docker compose exec backend npx prisma migrate deploy
```

## Building Manually

```bash
# Backend
cd backend && npm ci && npx prisma generate && npm run build

# Frontend
cd frontend && npm ci && npm run build
```
