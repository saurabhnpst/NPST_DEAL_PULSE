# Document database consolidation (2026-11-25)

## Outcome

| Item | Result |
|------|--------|
| Primary database | **`document_db`** |
| Removed database | Legacy document schema (dropped from Aiven MySQL after merge) |
| Backups | `backend/backups/document-db-consolidation-2026-11-25T06-23-35-858Z/` |

## Historical MySQL identifiers (pre–Deal Pulse product name)

These are **infrastructure identifiers only** (not current product branding). They appear on consolidated hosts and in backup artifacts:

| Role | Literal name |
|------|----------------|
| Removed source schema | `dealplus_documents` |
| Source backup JSON | `dealplus_documents.json` |

## Final row counts (`document_db`)

| Table | Count | Notes |
|-------|------:|-------|
| `documents` | 9 | 6 existing + 3 migrated |
| `document_versions` | 9 | 6 existing + 3 migrated |
| `document_attachments` | 4 | 1 pre-existing + 3 migrated (audit had shown 0 attachments earlier) |
| `migrations` | 2 | Unchanged |

Foreign keys: **no orphan** versions or attachments after merge.

## MinIO

All **9** `storageKey` values were **not present** on the configured endpoint (`http://localhost:9000`, bucket `dealpulse-documents`, LocalStack). Metadata was merged and the legacy document schema dropped per approved consolidation; **blob restore** must use team backups or re-upload if downloads are required.

## Configuration updates

- `DB_NAME=document_db` in Document Service env templates and `backend/.env.documents.local`
- Legacy document schema removed from `docker/mysql/init-databases.sql`
- Legacy schema references removed from project docs (except this archive, backup artifacts, and `consolidate-document-databases.mjs`)

## Rollback (emergency)

1. Restore the legacy document schema from `dealplus_documents.json` in the backup folder (manual SQL or tooling).
2. Re-import any `document_db` rows from `document_db.json` snapshot taken **before** merge if needed.
3. Point `DB_NAME` back only if a restored database exists.

Do not run rollback without DBA approval.