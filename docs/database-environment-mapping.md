# Database Environment Mapping

**Date:** 2026-11-25 (updated 2026-12-19: local MySQL is the main database) · **Method:** Read TypeORM configs, `.env.example`, migrations; no passwords recorded.

## Main database: local MySQL 8.4

The former shared cloud database no longer exists. All seven services use MySQL on the same machine (`127.0.0.1:3306`) with one
app user, `dealpulse`, and one database each: `lead_db`, `rfp_db`, `opportunity_db`, `approval_db`, `assignment_db`, `document_db`, `compliance_db`.

- **Setup:** `docs/local-application-startup-guide.md`
- **Templates:** `backend/apps/<service>/.env.example`
- **Check:** `node scripts/database-env-check.mjs` from `backend/`

## Server databases you reported

| Name on server | Assessment |
|----------------|------------|
| `lead_db` | **Active** — Lead Service |
| `opportunity_db` | **Active** — Opportunity Service |
| `rfp_db` | **Active** — RFP Service |
| `document_db` | **Active** — Document Service (canonical) |
| `approval_db` | **Active** — Approval migrations / intended runtime DB |
| `assignment_db` | **Active** — Assignment Service |
| `compliance_db` | **Active** — Compliance Service |
| Legacy document schema (pre-consolidation) | **Retired** — see `docs/database/document-db-consolidation.md`; **do not** point Document Service here |
| `approval-service` | **Unrelated / legacy** — not referenced in Nest config (likely old catalog or typo) |
| `delivery_db`, `reporting_db` | **Legacy / out of scope** — no active Nest app in Phase 1 |
| `defaultdb` | **Infrastructure default** — not used by DealPulse services |

## Service → database matrix

| Microservice | Configured `DB_NAME` (code) | Expected on server | Status | Required action |
|--------------|----------------------------|--------------------|--------|-----------------|
| Lead Service | `lead_db` | `lead_db` | **Aligned** | Use existing DB; run `npm run migration:lead:run` if pending |
| Opportunity Service | `opportunity_db` | `opportunity_db` | **Aligned** | Use existing; `npm run opp:migrate` |
| RFP Service | `rfp_db` | `rfp_db` | **Aligned** | Use existing; `npm run migration:run:rfp` |
| Document Service | `document_db` | `document_db` | **Aligned** | **Not** the legacy document schema |
| Approval Service | `approval_db` | `approval_db` | **Aligned** | `TypeOrmApprovalRepository` → `approval_db`; runtime user `dealpulse` |
| Assignment Service | `assignment_db` | `assignment_db` | **Aligned** | `ASSIGNMENT_DB_NAME` or `assignment_db`; `npm run asg:migrate` |
| Compliance Service | `compliance_db` | `compliance_db` | **Aligned** | `npm run migration:compliance:run` |
| API Gateway | — | — | N/A | No database |

## TLS configuration (Phase 1 fix)

| Setting | Local dev | A server that needs TLS |
|---------|-----------|---------------------------|
| `DB_SSL_MODE` | `DISABLED` | `VERIFY_CA` or `REQUIRED` |
| `DB_SSL_CA` | Omit | `./ca.pem` under `backend/` |
| `DB_SSL_REJECT_UNAUTHORIZED` | Omit | `true` when CA present |

Shared helper: `backend/libs/service-config/src/mysql-ssl.ts` (used by Compliance, Lead/RFP migrations alignment).

## Document Service database proof

| Source | Value |
|--------|--------|
| `apps/document-service/.env.example` | `DB_NAME=document_db` |
| `apps/document-service/src/app.module.ts` | `config.getOrThrow('DB_NAME')` |
| Consolidation doc | `document_db` replaces the legacy document schema |

**Action:** Keep Document Service on **`document_db`**. Do not drop or migrate away from a legacy document schema without an explicit data migration project.

## Approval persistence

| Artifact | Uses DB? |
|----------|----------|
| `approval-service/src/database/migrations/` | Yes |
| `approval-service/src/app.module.ts` | **Yes** — `TypeOrmApprovalRepository` |
| Events | Still in-process (`InMemoryApprovalEventPublisher`) until message bus wired |

**Action:** Use `approval_db`.