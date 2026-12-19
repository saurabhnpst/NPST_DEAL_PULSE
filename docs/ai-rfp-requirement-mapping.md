# Configurable Product Catalogue and AI-Assisted RFP Requirement Mapping

> The catalogue is configurable, the LLM suggests, and the Sales Manager decides.

This document covers the enhancement as built: what was reused, what was added,
how to configure and deploy it, and what is still open.

## 1. Repository assessment (what already existed)

| Area | Existing component | How this feature uses it |
|---|---|---|
| Product master | `assignment-service` → `product_tech_leads` (product, vertical, default Tech Lead), audited in `assignment_history` | Extended into the catalogue (description, P&L owner, modules). No second product master was created. |
| PDF / OCR | `rfp-service` PDF processing: pdf.js text, Poppler rasterising, Tesseract OCR, BullMQ worker, `rfp_pdf_page_text` | Reused as is. Requirement extraction reads the stored page text; it never re-runs OCR. |
| RFP field extraction | `rfp-service` information extraction (rule-based candidates, review, confirmation, amendments) | Unchanged. An optional LLM field extractor adds candidates ahead of the rules (rules remain the fallback). |
| Lead creation | Frontend `Leads.jsx` → `lead-service` `POST /leads`; the RFP is linked to the lead (`rfpService.linkToLead`) | Unchanged. The review panel only fills empty lead-form fields; the Sales Manager still clicks Save. |
| Identity | API Gateway forwards requests; services read `x-user-id`; Assignment Service resolves roles from Auth Service (`AUTH_SERVICE_URL`, mock users otherwise) | Catalogue writes need the existing `admin` role. No new permission system. |
| Technical assignment | `assignment-service` Product → Tech Lead proposals with Solution Manager review | Untouched. The AI product mapping does **not** feed it and adds no approval stage. |

### Conflicts with the PRD (documented, not silently resolved)

- **PRD §RFP technical ownership (lines ~98, 357–380, 1001)** describes requirement-to-product mapping followed by
  *Solution Manager review*. This brief says no Solution Manager approval for AI product/module mapping. Resolution as built:
  the AI mapping and Sales Manager decisions live in `rfp-service` and need no approval. The existing Solution Manager review of
  **Tech Lead assignments** in `assignment-service` is unchanged and remains a separate, later step.
- **PRD lists RFP extraction / technical ownership as Scope 2.** This feature puts AI-assisted requirement mapping in the lead
  workflow at the business's request. It stays advisory and never blocks lead creation, so Scope 1 behaviour is unchanged
  when AI is off.
- **Products/modules (AGENTS.md: BBPS, UPI, ODR, CBDC, EFRM, ERP; lead form: 39 products)** differ from the 10 seeded catalogue
  products. Decision taken: the lead form picklists stay as they are. A catalogue product or module that is not in the lead form
  list is **flagged** to the Sales Manager when applying decisions, never forced in.
- **PRD open question 17 / 33: who maintains the product master.** Built with the existing `admin` role; P&L ownership is a label
  only and grants no rights.

## 2. Data model and migrations

### assignment_db (`1796500000000-ProductCatalogue`)

- `product_tech_leads` gains `description TEXT NULL` and `pnl_owner VARCHAR(255) NULL` (label only).
- New `product_modules` (`product_id` FK → `product_tech_leads`, `name` unique per product, `description`, `active`,
  `updated_by_user_id`, timestamps). `ON DELETE RESTRICT`: modules are deactivated, never deleted, so old suggestions and
  decisions keep valid ids.
- Every product/module create, update, activate and deactivate writes `assignment_history`
  (`PRODUCT_TECH_LEAD` / `PRODUCT_MODULE`) with actor and snapshot.
- **Seed:** the 10 products below, with P&L owners exactly as supplied. **No modules are seeded.** Existing rows with
  the same name keep their data and only get a P&L owner if they had none. The seed is recorded in history as `SEEDED`.
- `down` refuses to run while `product_modules` has data, and keeps product rows.

| Product | P&L owner | Product | P&L owner |
|---|---|---|---|
| MMS | Prashant | BBPS | Ben & Pavan |
| TMS | Prashant | RIDP | Prashant |
| UPI | Rajiv | Qynx | Prashant |
| IMPS | Rajiv | Evok | Prashant |
| Superapp | Rajiv | ONDC | Pavan |

### rfp_db (`1796500000100-RfpRequirementMapping`, `1796500000200-RfpRequirementCollation`)

| Table | Purpose |
|---|---|
| `rfp_requirement_mapping_jobs` | One run per document version: status, suggestion outcome, model id, **catalogue snapshot** (ids + names the AI was given), counts, error code. |
| `rfp_requirements` | One row per requirement: verbatim text, category, source document/version, page, clause, evidence, extraction method (`LLM`/`RULES`), `VERIFIED`/`UNVERIFIED` text status. |
| `rfp_requirement_suggestions` | The AI suggestion, **never edited**: product/module id + name, confidence (0–1), rationale, evidence, ambiguous flag, status (`SUGGESTED`, `UNCLASSIFIED`, `DISCARDED_INVALID`, `NOT_AVAILABLE`), discarded invalid reference, model. |
| `rfp_requirement_decisions` | Sales Manager decisions, **append-only**: `ACCEPTED`, `CHANGED`, `MANUAL`, `REJECTED`, `CLEARED`, chosen product/module, note, `decided_by`, `decided_at`, link to the suggestion. A generated column + unique index allows exactly one current decision per requirement; earlier ones get `superseded_at`. |

No `lead_db` change. The lead references the RFP; the RFP's decisions show which products came from AI acceptance and which were
changed or entered by hand.

## 3. Configuration (`backend/apps/rfp-service/.env`)

| Variable | Default | Notes |
|---|---|---|
| `OPENROUTER_API_KEY` | — | Secret. Backend only; never logged or sent to the browser. |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` | Client posts to `{base}/chat/completions`. |
| `OPENROUTER_MODEL` | — | Any OpenRouter model id with JSON output. |
| `OPENROUTER_SYNTHETIC_E2E_ENABLED` | `false` | **Non-production:** must be `true` for any LLM call (key+model alone are not enough). Use synthetic PDFs and `*_db_e2e` only. |
| `OPENROUTER_HTTP_REFERER` | — | Optional non-secret OpenRouter attribution URL. |
| `OPENROUTER_X_TITLE` | — | Optional non-secret app title sent to OpenRouter. |
| `OPENROUTER_TIMEOUT` | `60000` | Milliseconds per attempt (max 300000). |
| `OPENROUTER_MAX_RETRIES` | `2` | Retries on timeout, network error, 408/409/425/429/5xx (max 5), exponential backoff. 4xx rejections are not retried. |
| `OPENROUTER_DATA_COLLECTION` | `deny` | Sent as `provider.data_collection`. `deny` = only providers that do not collect user data. `allow` only after a privacy review. |
| `OPENROUTER_ZDR` | `false` | `true` sends `provider.zdr: true` (Zero Data Retention endpoints only; fewer models). |
| `OPENROUTER_PRIVACY_REVIEWED` | `false` | **Production safeguard.** With `NODE_ENV=production`, AI stays off until this is `true` (section 10). |
| `AUTH_SERVICE_URL` | — | Auth Service origin for the Sales Manager check (also in lead-service). Unset: not checked in development, refused in production. |
| `SALES_MANAGER_ROLES` | `sales` | Auth Service roles that count as Sales Manager (also in lead-service). |
| `RFP_LLM_FIELD_MAX_CHARS` | `60000` | RFP text sent for lead-field autofill. |
| `ASSIGNMENT_SERVICE_URL` | `http://localhost:3007` | Catalogue owner, read live on every run and every decision. |
| `RFP_REQ_CHUNK_CHARS` | `12000` | Page text per extraction call. |
| `RFP_REQ_MAX_REQUIREMENTS` | `300` | Cap per run (large RFPs). |
| `RFP_REQ_SUGGEST_BATCH` | `20` | Requirements per suggestion call. |
| `RFP_REQ_QUEUE_RETRY_ATTEMPTS` / `RFP_REQ_QUEUE_RETRY_BACKOFF_MS` | `2` / `10000` | BullMQ job retries. |

With AI off (default, or without `OPENROUTER_SYNTHETIC_E2E_ENABLED=true` in local dev), everything still works: requirements are
found by text rules, and every requirement shows "No AI suggestion" for manual completion.

## 4. Behaviour

1. **Extraction.** `POST /rfps/:rfpId/requirements/extraction` queues a run (BullMQ queue `rfp-requirement-mapping`; a second
   request for a version already queued/processing returns the same run). The worker loads page text from the latest
   completed/partial PDF processing job, and sends it to the LLM chunk by chunk. A chunk whose call fails falls back to the rule
   splitter. LLM text not found verbatim on the cited page is kept but marked `UNVERIFIED`; cited pages that do not exist are dropped.
2. **Suggestions.** The live **active** catalogue (active products, active modules only) is sent with each batch. The backend
   validates every returned id: an unknown product id becomes `DISCARDED_INVALID` (kept for audit, never shown as a product); a
   module not under the chosen product is dropped; no product means `UNCLASSIFIED`. Names in place of ids count as invented.
   Confidence is clamped to 0–1 and stored, but **never** used to accept, reject or block anything.
3. **Failures never block.** No key → `AI_NOT_CONFIGURED`; catalogue down → `CATALOGUE_UNAVAILABLE` (no AI call); some batches
   fail → `PARTIAL`; all fail → `AI_FAILED`. Affected requirements get `NOT_AVAILABLE` and stay open for manual mapping.
4. **Review (lead drawer, after RFP upload).** Columns keep the **AI suggestion (advisory)** visually separate from **Your decision**.
   The Sales Manager can Accept, Change (choose another product/module), Reject, Choose product (manual, when the AI gave nothing),
   or Clear; or do nothing. Low confidence (< 50%) is highlighted only. Choices are re-checked against the live catalogue, so
   nothing outside it is saved. "Run again" asks first when decisions exist, because a new run starts a new list.
5. **Lead.** "Apply my decisions to the lead form" reads only the Sales Manager's selections (`ACCEPTED`/`CHANGED`/`MANUAL`;
   AI-only suggestions are ignored), fills **empty** Product TSP 1–4 / Module fields where the name exists in the lead picklists,
   and flags the rest. The Sales Manager edits freely and decides when to Save; existing lead validation, approval and downstream
   flows are unchanged. Nothing creates a lead automatically.

## 5. API

All paths are under `/api/v1` through the API Gateway.

**Catalogue (assignment-service).** Reads are open to signed-in users. Writes need the `admin` role (`x-user-id` → Auth Service).

| Method | Path | Purpose |
|---|---|---|
| GET | `/product-verticals/catalogue?q=&status=active\|inactive\|all` | Products with modules; search name, description, P&L owner, module. `active` hides inactive modules. |
| GET | `/product-verticals[?activeOnly=true]`, `/product-verticals/:id` | Product master (existing). |
| POST | `/product-verticals` | Create product (`productTsp`, `description`, `pnlOwner`, `vertical`, `techLeadUserId`, `active`). |
| PATCH | `/product-verticals/:id` | Edit description, P&L owner, vertical, Tech Lead, activate/deactivate. Name is fixed once created. |
| GET / POST | `/product-verticals/:id/modules` | List / add module. |
| PATCH | `/product-verticals/:id/modules/:moduleId` | Rename, describe, activate/deactivate module. |
| GET | `/product-verticals/:id/history` | Product + module change history, newest first. |

**Requirements (rfp-service).** Starting a run and deciding need a signed-in Sales Manager (section 10); reads need an identity header.

| Method | Path | Purpose |
|---|---|---|
| POST | `/rfps/:rfpId/requirements/extraction` | Queue extraction + suggestions (`{ versionId? }`, latest version by default). 202. |
| GET | `/rfps/:rfpId/requirements[?versionId=]` | Latest run: `{ job, items: [{ requirement, suggestion, decision }] }`. |
| PUT | `/rfps/:rfpId/requirements/:requirementId/decision` | `{ action: ACCEPT\|SELECT\|REJECT\|CLEAR, productId?, moduleId?, note? }`. Server derives ACCEPTED/CHANGED/MANUAL. 409 outside the catalogue or with nothing to accept/reject; 503 if the catalogue is unreachable. |
| GET | `/rfps/:rfpId/requirements/:requirementId/history` | Every decision on the requirement, newest first. |
| GET | `/rfps/:rfpId/requirements/final-selections` | Sales Manager's chosen products/modules (for the lead form). |
| GET | `/rfp/opportunities/:opportunityId/requirements` | Sales Manager–reviewed requirements for Assignment Service pull (`productTsp` from decisions only; ids, evidence, page, clause, decision state preserved). |

## 6. Deployment and migration

1. Back up `assignment_db` and `rfp_db`.
2. Run the migrations from `backend/`:
   ```bash
   npm run asg:migrate          # assignment_db: catalogue columns, product_modules, 10-product seed
   npm run migration:run:rfp    # rfp_db: requirement, suggestion, decision and job tables
   ```
3. Configure `backend/apps/rfp-service/.env` (section 3). Set `OPENROUTER_API_KEY` from your secret store, never in git.
   In production also set `AUTH_SERVICE_URL` in **both** `rfp-service` and `lead-service` (otherwise lead creation and
   mapping decisions are refused with 503), and `OPENROUTER_PRIVACY_REVIEWED=true` only after the review in section 10.
4. Restart `assignment-service`, `rfp-service` (API + worker; Redis must be up for BullMQ) and the frontend.
5. As an `admin` user, open **Product catalogue**, add descriptions (they improve matching), and add verified modules.
6. Optional check: `npm run verify` from the repository root.

Rollback: `npm run asg:migrate:revert` (refuses while modules exist; product rows are kept). For rfp_db there is no npm script:
`npx typeorm-ts-node-commonjs migration:revert -d apps/rfp-service/src/database/data-source.ts` (run twice: collation, then tables).
With AI env vars removed, the feature falls back to rules and manual mapping without a code change.

## 7. Tests

| Command | Result (2026-12-11) |
|---|---|
| `npm --prefix backend test -- --passWithNoTests` | 35 suites, 224 tests passed (includes lead, opportunity, approval, assignment regression) |
| `npx jest --config jest.rfp.config.js` (in `backend/`) | 24 suites, 117 tests passed |
| `node --test frontend/src/mappers/*.test.mjs` | 12 tests passed |
| `npm --prefix backend run build`, `npm --prefix backend run typecheck`, `npm --prefix frontend run build` | Pass |

Feature tests: `assignment-service/src/product-verticals/product-catalogue.service.spec.ts` (product/module create/update,
admin-only writes, duplicates, P&L owner, activation, id kept on rename/deactivate, active view, search),
`assignment-service/test/routes.integration.spec.ts` (catalogue routes),
`rfp-service/src/llm/openrouter.client.spec.ts` (config gating, retries, timeouts, rejection, invalid JSON),
`rfp-service/src/requirements/extraction-and-suggestion.spec.ts` (rule and LLM extraction, chunking, catalogue validation,
invented ids, confidence), `rfp-service/src/requirements/review-and-decisions.spec.ts` (accept, change, manual, reject, clear,
catalogue checks, outage, partial AI failure, final selections without accepting everything),
`rfp-service/src/field-mapping/llm-field-extractor.service.spec.ts`, `frontend/src/mappers/requirementSelectionMapper.test.mjs`.
`rfp-service/src/requirements/sales-manager.guard.spec.ts` and `lead-service/src/leads/lead-create-authorization.spec.ts`
(Sales Manager role, spoofed headers, expired session, Auth Service down, production fail-closed).
Test data uses fictional module names only. No test called the live OpenRouter API.

## 8. Changed files

**assignment-service:** `migrations/1796500000000-ProductCatalogue.ts`, `entities/product-module.entity.ts`,
`entities/product-tech-lead.entity.ts`, `entities/index.ts`, `product-verticals/{catalogue-access.service, product-catalogue.service,
product-catalogue.service.spec, product-verticals.controller, product-verticals.dto, product-verticals.service}.ts`,
`common/{lookup.service, statuses}.ts`, `integrations/users.client.ts`, `app.module.ts`, `test/routes.integration.spec.ts`.

**rfp-service:** `llm/*` (OpenRouter client, config, errors, evidence checks, module), `requirements/*`,
`clients/catalogue.client.ts`, `config/requirement-mapping.config.ts`, `common/constants/rfp-requirement.constants.ts`,
`entities/rfp-requirement{,-suggestion,-decision,-mapping-job}.entity.ts`, `workers/requirement-mapping.processor.ts`,
`database/migrations/1796500000100-RfpRequirementMapping.ts`, `database/migrations/1796500000200-RfpRequirementCollation.ts`,
`database/data-source.ts`, `rfps/rfps.module.ts`, `field-mapping/{field-mapping.module, llm-field-extractor.service, llm-field-extractor.service.spec}.ts`,
`information-extraction/rfp-extraction-execution.service{,.spec}.ts`, `.env.example`,
`requirements/sales-manager.guard.spec.ts`.

**shared / lead-service (authorization):** `libs/common/src/auth/sales-manager.guard.ts` (new),
`apps/lead-service/src/leads/leads.controller.ts` (guard on `POST /leads`), `apps/lead-service/src/leads/lead-create-authorization.spec.ts`,
`apps/lead-service/.env.example`.

**frontend:** `pages/ProductCatalogue.jsx`, `components/RequirementReview.jsx`, `services/{catalogueService, requirementService}.js`,
`mappers/requirementSelectionMapper{.js,.test.mjs}`, `api/endpoints.js`, `pages/Leads.jsx`, `components/Layout.jsx`, `App.jsx`.

**docs:** this file, `README.md` (link).

## 9. Known limitations and outstanding decisions

- **Who is a Sales Manager** (section 10): default Auth Service role `sales`. Whether `admin` (or a future `sales_head`) may also
  decide mappings and create leads is a business decision (`SALES_MANAGER_ROLES`). Team / territory / RFP-owner restrictions are
  not enforced; the PRD leaves them open.
- **Other endpoints still trust headers.** The gateway does not verify tokens; apart from the guarded routes, services trust
  `x-user-id` (existing architecture). Catalogue admin checks in assignment-service use its users client: with no
  `AUTH_SERVICE_URL` it uses built-in demo users; with one set it calls the Auth Service's internal `GET /api/v1/users/:id`
  (not routed by the gateway).
- **Catalogue vs lead picklists** (section 11): TMS and ONDC have no lead-form product; MMS, RIDP and Evok fit only the first
  Product TSP slot.
- **Modules.** None seeded. AI module suggestions appear only once admins add verified modules.
- **P&L owner** is a free-text label, not a user reference; it grants no rights.
- **Re-runs** start a new requirement list. Earlier decisions are kept in history but are not carried over (matching old to new
  requirements automatically could misattribute decisions).
- **One product per requirement.** Multi-product mapping for a single requirement is PRD open question 17.
- **OpenRouter privacy is not yet approved** (section 12). AI is off in production until `OPENROUTER_PRIVACY_REVIEWED=true`.
- **Quality depends on catalogue descriptions.** Products without descriptions are matched on name alone.

## 10. Sales Manager authorization

**Existing mechanisms found.** The Auth Service signs users in and sets an httpOnly `session_id` cookie (`path=/`). The browser
sends it on every gateway call (`credentials: 'include'`), and the gateway forwards it to services unchanged. `GET /api/me`
resolves the cookie to the user, with `id` (the numeric business id the frontend sends as `x-user-id`) and `roles` from the
identity store (`sales`, `pl_head`, `presales`, `admin`). The `sales` user is the approval actor `actor-sales-manager`, and the
frontend gives only the `sales` role the lead-creation screens. The Command Module `SessionAuthGuard` carries IAM permissions
only (`dealpulse.access`), which cannot tell a Sales Manager apart, so it is not used here.

**Change (smallest safe one).** `libs/common/src/auth/sales-manager.guard.ts`, applied to `POST /rfps/:rfpId/requirements/extraction`,
`PUT /rfps/:rfpId/requirements/:requirementId/decision` and `POST /leads`:

1. No session cookie → 401. A header alone is never enough.
2. `GET {AUTH_SERVICE_URL}/api/me` with the cookie: 401/403 → 401; unreachable or error → 503 (fails closed).
3. The user must hold a role in `SALES_MANAGER_ROLES` (default `sales`), otherwise 403.
4. Any `x-user-id`, `x-changed-by` or `x-reviewer-id` the caller sends must equal the verified id (else 403). The verified id is
   then what the service records as decider or lead creator.
5. `AUTH_SERVICE_URL` unset: development keeps the old header behaviour (a warning is logged once); `NODE_ENV=production` refuses (503).

Reads (review list, history, leads list) are unchanged. Other lead actions (approve, reject, send back, edit) are outside this
remediation and remain header-trusted.

**Business decisions needed:** which roles count as Sales Manager (is `admin` allowed?), and whether decisions and lead creation
must also be limited to the RFP owner, team or territory.

## 11. Catalogue and lead form reconciliation

**Flow.** AI suggestion (catalogue id + name, `rfp_requirement_suggestions`) → Sales Manager decision (catalogue id + name, re-checked
against the live catalogue, `rfp_requirement_decisions`) → `GET …/final-selections` (decided products only) → "Apply my decisions"
in the lead drawer (`applySelectionsToLead`) → lead form Product TSP 1–4 / Module fields (lead picklist values) → Sales Manager
saves → `lead_db`. The lead stores the lead-form value. The catalogue choice stays on the RFP linked to the lead, so the original
AI suggestion and the human choice remain traceable.

**Matching rule (unchanged, no guessing).** Same name ignoring case, spaces and punctuation, or the picklist entry without its
bracketed description. Neither list is edited, merged or deleted.

| Catalogue product | Lead form value | Slots |
|---|---|---|
| UPI, IMPS, BBPS | same name | 1–4 |
| Superapp | Super App | 1–4 |
| Qynx | QYNX | 1–4 |
| MMS | MMS (Merchant Management Suite) | 1 only |
| RIDP, Evok | same name | 1 only |
| **TMS, ONDC** | **none** | — |

**Manual resolution.** Only empty slots are filled; nothing the Sales Manager typed is overwritten. Every product or module that
cannot be placed is listed under "Not applied" with a reason the Sales Manager can act on. A product missing from the lead list
should be resolved by choosing the closest lead product (or "Others"). A first-slot-only product goes in Product TSP 1 by a swap.
A full form means replacing a product. The fix this round: the first-slot case used to say "all slots are filled" even when slots 2–4 were empty.

**Recommended strategy (needs a business decision, not built).** Add an admin-maintained "lead form product" field to each catalogue
product (e.g. TMS → a lead value the business chooses), shown in the catalogue UI and used before name matching. Alternatively,
add TMS and ONDC to the lead picklists. Both change master data that downstream reports use, so neither is done without approval.

## 12. OpenRouter: data sent externally and privacy

**Current configuration (local).** `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` are empty, so AI is off and **no model is selected**.
No live OpenRouter call has been made or tested.

**What leaves NPST when AI is on** (`POST {OPENROUTER_BASE_URL}/chat/completions`, `Authorization: Bearer` key):

| Call | Content sent |
|---|---|
| Lead field autofill | RFP page text, up to `RFP_LLM_FIELD_MAX_CHARS` (60,000) characters, with page numbers and the field list. |
| Requirement extraction | **The full text of every usable RFP page** (pdf.js/OCR output), in chunks of `RFP_REQ_CHUNK_CHARS` (12,000). |
| Product suggestions | Requirement texts (verbatim RFP excerpts) and categories, plus active catalogue product/module ids, names and descriptions. P&L owners are not sent. |

No user names, emails, lead contact details, file names or document ids are sent. The RFP text itself can contain customer names
and commercial terms.

**Request-level safeguards (as built).** `temperature 0`, JSON mode, and `provider.data_collection: "deny"` by default (OpenRouter:
"use only providers which do not collect user data"; OpenRouter's default is `allow`). `provider.zdr: true` is sent when
`OPENROUTER_ZDR=true` (OpenRouter: routes only to ZDR endpoints). OpenRouter's docs do not state what error is returned when no
provider meets these constraints. Any non-retryable error leaves requirements for manual mapping. Sources:
openrouter.ai/docs/features/provider-routing, /privacy-and-logging, /zdr (read 2026-12-11).

**Logs.** Only status codes, attempt numbers, durations, error codes and page numbers are logged. The API key, prompts, RFP text
and completions are never logged (covered by a test). Stored job errors contain error codes and short messages, not content.

**Production safeguard.** With `NODE_ENV=production`, AI stays off (manual mapping and rule extraction only) until
`OPENROUTER_PRIVACY_REVIEWED=true`. Set it only after these are verified and recorded:

1. OpenRouter account privacy settings: training on prompts disabled for paid and free models, data-policy filtering, and ZDR
   enforcement per model group (Safety Retention vs "ZDR only"; self-serve accounts allow Safety Retention by default).
2. Whether OpenRouter prompt logging is off for the account (not stated in the docs read).
3. The chosen model's provider endpoints: retention, training, region. Regional endpoints (`eu.`/`us.openrouter.ai`) need a Business/Enterprise plan.
4. NPST's confidentiality obligations in customer RFPs and NDAs, and DPDP Act requirements, for sending RFP text to a third party.
5. Key management: key stored in the secret store, spending limit set, rotation owner named.

**No compliance is claimed.** None of the above has been verified for NPST.
