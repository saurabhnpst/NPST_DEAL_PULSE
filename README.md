# DealPulse

Project scaffold with the uploaded React demo preserved and a NestJS microservices monorepo starter.

## Layout
- `frontend/` — existing Vite/React demo and target feature-module folders.
- `backend/` — NestJS monorepo: API Gateway and 11 service application starters.
- `infrastructure/` — local infrastructure configuration.
- `docs/` — architecture, API catalogue and database ownership notes. Product catalogue and AI-assisted RFP mapping (OpenRouter): `docs/ai-rfp-requirement-mapping.md`.
- `docker-compose.yml` — local MySQL, RabbitMQ, Redis and MinIO.

## Prerequisites
Node.js 22, npm, MySQL Community Server 8.4 and Redis (Memurai on Windows). ClamAV for virus scanning. Docker is optional.

## First-time setup
On Ubuntu, follow `RUN.md`. On Windows, follow `docs/local-application-startup-guide.md`: install, `.env` files, local MySQL databases and migrations.

Optional, with Docker: `docker compose up -d` starts MySQL, RabbitMQ, Redis and MinIO from `docker-compose.yml`.

## Start frontend
```bash
cd frontend
npm install
npm run dev
```
The original demo source is preserved. It currently uses JavaScript/JSX and demo state management; migrate to TypeScript and API integration incrementally.

## Start backend
```bash
cd backend
npm install
npm run start:gateway
```
Start other services in separate terminals, e.g. `npm run start:leads`. Each application currently has a basic `GET /api/v1/health` endpoint. Assign and review final ports before running all services simultaneously.

## Database
Local MySQL 8.4 is the main database: seven databases, one per service, app user `dealpulse`. Copy `backend/apps/<service>/.env.example` to `.env` and set the password; never commit credentials. Verified status and open items: `docs/main-dv-release-readiness.md`.

## Important
Services own their databases; do not cross-query another service's schema. TypeORM: `synchronize=false`, migrations are run by hand, never at startup. Never commit real secrets.
