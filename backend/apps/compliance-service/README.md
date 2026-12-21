# compliance-service

DealPulse Compliance microservice (NestJS) — matrices, requirements, evidence, reviews, and sign-offs.

## Local setup

1. Copy `apps/compliance-service/.env.example` to **`apps/compliance-service/.env`** and set the local MySQL values for **`compliance_db`** (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=compliance_db`, `DB_SSL_MODE=DISABLED`). Resolution is cwd-independent (`backend/apps/compliance-service/.env` only; no fallback to root or document `.env`).
2. Deploy schema: see `src/database/README.md` — after approval, `npm run migration:compliance:run` from `backend/` (targets `compliance_db` only).
3. Migrations CLI uses `apps/compliance-service/src/database/data-source.ts`; `synchronize` remains **false**.
4. Start: `npm run start:compliance` (from `backend/`)
5. Swagger: http://localhost:3008/api/docs

## Auth integration

Every request needs the identity signed by the API Gateway (or another DealPulse service). Pre-Sales edits, reviews and signs off assessments and matrices; only an administrator changes the library (frameworks, requirements, configurations); everyone signed in can read.

## Health

`GET /api/v1/health`