# DealPulse — run and check the end-to-end flow (local MySQL)

This guide starts the whole stack against the local MySQL databases configured in each service's `.env`,
then walks through the complete Scope 1 flow — lead → approval → opportunity → stages → P&L decision →
compliance → Closed Won (PO receipt) — with what you should see at each step and how to confirm it in the database.

> Every step below writes real rows. Use clearly named test data (e.g. company `E2E Test Bank <date>`)
> so it is easy to find and clean up afterwards.

---

## 1. Prerequisites

| Need | Check |
|---|---|
| Node.js 20+ | `node -v` |
| Dependencies installed | `npm install` in `backend/` and `frontend/` |
| MySQL 8.4 set up | `docs/local-application-startup-guide.md`; `node scripts/database-env-check.mjs` from `backend/` prints 0 failures |
| MySQL client (optional, for DB checks) | `mysql --version` (or MySQL Workbench) |
| MinIO (only for uploads: proposal / PO files, RFP PDF) | started automatically by `start:all` (`scripts/ensure-minio.mjs`) |
| Frontend env | `frontend/.env` → `VITE_API_BASE_URL=/api/v1`, `VITE_AUTH_BASE_URL=` (empty) |

Local sign-in users come from `backend/apps/auth-service/.env` → `AUTH_LOCAL_USERS`:

| Login | Role | Business user id | Approval actor |
|---|---|---|---|
| `sales@dealpulse.demo` | Sales | 1 | `actor-sales-manager` |
| `plhead@dealpulse.demo` | P&L Head | 2 | `actor-pnl-head` |
| `solution@dealpulse.demo` | Pre-Sales / Solution | 3 | — |

(Passwords are in that `.env`. Authentication will later come from the Common Module team.)

---

## 2. Apply database migrations (once per change)

From `backend/`. Migrations are additive; already-applied ones are skipped.

```bash
cd backend
npm run migration:lead:run                 # lead_db
npm run migration:run:approval             # approval_db
npm run opp:migrate                        # opportunity_db  (includes 1796300000013 No Bid reason)
npm run migration:run:rfp                  # rfp_db
npm run migration:run                      # document_db
npm run asg:migrate                        # assignment_db
npm run migration:compliance:run           # compliance_db
```

Confirm the new opportunity migration is applied:

```bash
npm run opp:migrate:show        # [X] OpportunityNoBidReason1796300000013
```

```sql
-- opportunity_db
SHOW COLUMNS FROM opportunities LIKE 'no_bid_reason';
SHOW COLUMNS FROM opportunity_stage_history LIKE 'no_bid_reason';
```

---

## 3. Start everything

Terminal 1 (repo root):

```bash
npm run start:backend          # MinIO + auth + gateway (:3010) + all services
```

Terminal 2 — seed the compliance standard lines (once; safe to repeat):

```bash
npm --prefix backend run seed:compliance
```

Terminal 3 (repo root):

```bash
npm run start:frontend         # http://localhost:5173
```

Health checks:

| URL | Expected |
|---|---|
| http://localhost:3010/health | `status: ok` |
| http://localhost:3010/health/ready | every upstream `ok: true` |
| http://localhost:3010/api/docs | Swagger with all service groups |

Optional quick probe: `npm run smoke` (repo root).

Stop with `npm run stop:backend`.

---

## 4. Verify the build before a demo

```bash
npm --prefix frontend run build
npm --prefix backend run typecheck
npm --prefix backend test -- --passWithNoTests
cd backend && npx jest --config jest.rfp.config.js
cd ../frontend && npm run test:datetime
```

All must pass.

---

## 5. End-to-end walkthrough

Each step: **do** → **expect in the UI** → **confirm in the DB**. Database names are per service
(`lead_db`, `approval_db`, `opportunity_db`, `rfp_db`, `compliance_db`, `document_db`).

### Flow A — non-RFP lead → opportunity → Closed Won

#### A1. Create a lead (Sales)
- **Do:** sign in as `sales@…` → Leads → *+ New lead*. Company `E2E Test Bank <date>`, product `UPI`, a UPI module, *RFP* unticked → Save.
- **Expect:** lead in the list, status **New**.
- **DB:**
  ```sql
  SELECT id, company, status, approval_stage, owner_id, rfp_involved FROM lead_db.leads WHERE company LIKE 'E2E Test Bank%';
  -- status = New, approval_stage = None/NULL, owner_id = 1, rfp_involved = 0
  ```

#### A2. Submit for approval (Sales)
- **Do:** open the lead → *Submit for approval* → need = Yes, pick **P&L Head User** → Submit.
- **Expect:** Approval tab **Pending**, "Waiting for P&L Head User". The status bar no longer changes status (locked while pending).
- **DB:**
  ```sql
  SELECT status, approval_stage FROM lead_db.leads WHERE id = '<leadId>';                 -- Working / Pending
  SELECT status, current_approver_id, submission_idempotency_key FROM approval_db.approval_requests WHERE lead_id = '<leadId>';
  -- PENDING, actor-pnl-head, key submit-<leadId>-1
  ```
- **Negative checks (rules that must hold):**
  - Clicking a status (e.g. Unqualified) while pending does nothing; through the API it is refused:
    `PATCH /api/v1/leads/<leadId> {"status":"Unqualified"}` → **400** "pending approval".
  - `PATCH /api/v1/leads/<leadId> {"status":"Qualified"}` → **400** (Qualified only through approval).
  - `PATCH /api/v1/leads/<leadId> {"approvalStage":"Approved"}` → field ignored; lead stays Pending.

#### A3. Approve (P&L Head)
- **Do:** sign in as `plhead@…` → Dashboard → the lead → Approval tab → *Approve lead* → Confirm.
- **Expect:** redirected to the new opportunity `OPP-YYYY-NNNNN`, stage **Qualification (10%)**. Products and the UPI module from the lead are carried over.
- **DB:**
  ```sql
  SELECT status, approval_stage, converted_opportunity_id FROM lead_db.leads WHERE id = '<leadId>';   -- Qualified / Approved / OPP-…
  SELECT id, public_id, stage, owner_user_id FROM opportunity_db.opportunities WHERE public_id = '<OPP id>';
  SELECT product_slot, product_tsp, modules FROM opportunity_db.opportunity_products WHERE opportunity_id = <opp numeric id>;
  ```
- **Negative check (no duplicate opportunities):** `POST /api/v1/leads/<leadId>/working` → **400** "already approved or converted".
- **If the lead update failed after approving** (lead-service down): the Approval tab shows "decision is recorded, but the lead was not updated yet" with **Retry updating the lead** for the approver. Retry once the service is up — no second decision is created.

#### A4. Work the stages (Sales)
- **Do:** Opportunity → Edit → fill Qualification fields. Enter **ARR = 0** and **One Time = 1500000** → *Save & proceed*.
- **Expect:** moves to **Needs Analysis (35%)**. ARR or One Time may be 0, but not both:
  with ARR = 0 and One Time = 0 the page shows "Deal size (ARR + One Time Fees must be greater than 0)" and the API refuses
  `POST /opportunities/<id>/stages/Qualification/proceed` with that message.
- Continue: Needs Analysis → **Impact Analysis (50%)** → **Proposal (60%)** → **Negotiation (90%)**.
- **DB:**
  ```sql
  SELECT from_stage, to_stage, narrative, changed_at FROM opportunity_db.opportunity_stage_history
   WHERE opportunity_id = <id> ORDER BY changed_at;
  ```

#### A5. Commercials (Sales)
- **Do:** Commercials & PO → *+ Add line*. Change a price **without** clicking *Save changes*, then *+ Save new version*.
- **Expect:** a new version column whose prices include the edit you just made (unsaved edits are no longer lost).
- **DB:**
  ```sql
  SELECT version_label, line_items FROM opportunity_db.opportunity_commercial_history WHERE opportunity_id = <id>;
  ```

#### A6. Proposal upload + P&L decision
- **Do (Sales):** Proposal & decision → *+ Upload version* → choose a file → Upload.
- **Expect:** the file appears under **Documents** (it is stored in document-service). Without a file the Upload button stays disabled.
- **Do (Sales):** Step 1 → Yes + synopsis → *Send to P&L Head*.
- **Do (P&L Head):** P&L decisions → the deal → *Proceed* (or *Reject* with a note).
- **Expect:** decision shown with name and time. A second decision on the same recommendation → **409 Already decided** (also when two people click at the same moment).
- **DB:**
  ```sql
  SELECT recommendation, decision, decided_by_user_id, decided_at FROM opportunity_db.opportunity_decisions WHERE opportunity_id = <id>;
  SELECT documentId, entityType, relationshipType FROM document_db.document_attachments WHERE entityId = '<OPP id>';   -- relationshipType = Proposal
  ```

#### A7. PO number (optional, before closing)
- **Do:** Commercials & PO → PO number `PO/E2E/001` → *Save PO number* (attach the PO file if you have it).
- **Expect:** PO number saved; **PO received: No**. PO date and value are read-only — they are recorded when closing as Won.
- **DB:** `SELECT po_number, po_received, po_date, po_value FROM opportunity_db.opportunities WHERE id = <id>;` → `PO/E2E/001, NULL, NULL, NULL`.
- **Negative check:** `PATCH /opportunities/<id> {"poReceived":"Yes","poDate":"2026-12-01","poValue":100}` → those fields are ignored.

#### A8. Close as Won = PO received (Sales)
- **Do:** *Close deal* → Outcome **Closed Won** → PO date + PO value (> 0) → Confirm.
- **Expect:** stage **Closed Won (100%)**, PO status **Received**; the deal appears on **PO receipt** (PO register) with its PO value. Closed Won without PO date/value is not possible.
- **DB:**
  ```sql
  SELECT stage, po_received, po_date, po_value, closed_value FROM opportunity_db.opportunities WHERE id = <id>;  -- Closed Won / Yes / …
  SELECT event_type, occurred_at FROM opportunity_db.opportunity_domain_events WHERE opportunity_id = <id> ORDER BY occurred_at DESC LIMIT 3;
  -- includes OpportunityStageChanged and OpportunityPoReceived
  ```

### Flow B — RFP lead → synopsis → opportunity

#### B1. RFP lead and approval
- Repeat A1–A3 with **RFP** ticked. After approval the lead is **Qualified** with **no** opportunity yet.

#### B2. Write the synopsis (Sales)
- **Do:** lead → *Write synopsis*. The form starts **empty** — deal size, dates, EMD and PBG are not pre-filled.
  Fill scope, context, deal size, submission date, EMD, PBG, and products e.g. `UPI; BBPS` → *Submit to Pre-Sales*.
- **Expect:** submit is refused until scope, context, deal size and submission date are filled. EMD/PBG show exactly what is saved.
- **DB:** `SELECT synopsis_status, deal_size, emd_required, pbg_required, pbg_details FROM rfp_db.rfps WHERE lead_id = '<leadId>';` → `Submitted`.

#### B3. Return or accept (Pre-Sales)
- **Return:** sign in as `solution@…` → RFP synopsis → *Return* with a note → status **Returned**; Sales edits and resubmits.
- **Accept:** choose the Solutions owner → *Accept*.
- **Expect:** a new opportunity, tender **RFP**, **ARR 0 / One Time = deal size**, product slots `UPI`, `BBPS` (every synopsis product, up to 4); the lead shows the opportunity id.
- **DB:**
  ```sql
  SELECT synopsis_status, opportunity_id FROM rfp_db.rfps WHERE id = '<rfpId>';                     -- Accepted / OPP-…
  SELECT converted_opportunity_id FROM lead_db.leads WHERE id = '<leadId>';                        -- same OPP-…
  ```
- **Negative checks:** `PATCH /api/v1/rfps/<rfpId> {"synopsisStatus":"Draft"}` → **409**. Accepting again creates no new opportunity
  (it only re-tries the lead link if that had failed).
- The new RFP opportunity can leave Qualification because ARR 0 + One Time > 0 is valid.

#### B4. Compliance matrix (Pre-Sales)
- **Do:** Compliance → the RFP deal → *Start with standard lines*.
- **Expect:** toast names the standard used, e.g. "Matrix started from the UPI standard". For a product without its own standard (e.g. CBDC)
  it says "(default — CBDC has no own standard)". Configure this in `frontend/src/config/complianceConfig.js` (see `docs/compliance-standard-config.md`).
- **Do:** answer every row (Full / Partial / No / N/A) and approve every row → *Sign off matrix*.
- **Expect:** sign-off is allowed with **Partial** or **No** answers; it is blocked only while a row is still "Awaiting response" (the page says how many).
- **DB:**
  ```sql
  SELECT status FROM compliance_db.compliance_assessments WHERE opportunity_id = '<OPP id>';
  SELECT compliance_status, review_status FROM compliance_db.compliance_assessment_lines WHERE assessment_id = '<assessmentId>';
  SELECT decision FROM compliance_db.compliance_assessment_signoffs WHERE assessment_id = '<assessmentId>';   -- SIGNED_OFF
  ```

### Flow C — other outcomes

| Do | Expect | DB |
|---|---|---|
| *Close deal* → **No Bid** | a **No Bid Reason** is required (Confirm disabled while empty; API → 400 `noBidReason is required`) | `opportunities.no_bid_reason`, `opportunity_stage_history.no_bid_reason`; narrative `Stage: X → No Bid (<reason>)` |
| *Close deal* → **Closed Lost** | Lost Reason required | `lost_reason`, `lost_reason_remark` |
| *Put on hold* → Sales *Request re-evaluation* → P&L Head *Approve and reopen* | reopen is refused without a request; it defaults to the stage it was held from; *Decline* needs a comment | `hold_from_stage`, `hold_fallbacks` |
| PO number on a Closed Lost / No Bid deal | refused (400) | — |
| Approver chooses *More work needed* | lead back to Sales in Working; *Resubmit* creates a new request (`submit-<leadId>-2`) | `approval_requests` second row |

---

## 6. Dashboards

- Role dashboards (`/`) are calculated in the browser from the lists above; "PO received" counts Closed Won deals.
- Demo executive dashboards (`/executive`, mock data, enabled with `VITE_ENABLE_EXECUTIVE_DASHBOARD=true`):
  "First-Year Deal Size" = ARR + One Time for every deal.
- Weighted pipeline uses the PRD probabilities: Qualification 10 · Needs Analysis 35 · Impact Analysis 50 · Proposal 60 · Negotiation 90 · Closed Won 100.

---

## 7. Clean up test data

Leads, RFPs and opportunities cannot be deleted in DealPulse. Keep test data clearly named, or rebuild the local databases from scratch.

## 8. Troubleshooting

| Symptom | Fix |
|---|---|
| `/health/ready` shows a service down | check that service's terminal; the DB settings in its `.env` |
| "No active compliance configuration "DealPulse standard — …"" | `npm --prefix backend run seed:compliance` |
| Close as No Bid → 500 / unknown column `no_bid_reason` | run `npm --prefix backend run opp:migrate` |
| Upload fails | MinIO not running on :9000 → `npm --prefix backend run minio` |
| Browser "Failed to fetch" | restart Vite; add `localhost,127.0.0.1` to NO_PROXY |
