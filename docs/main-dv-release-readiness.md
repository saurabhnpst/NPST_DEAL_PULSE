# DealPulse readiness report (19 December 2026)

## Verdict

**The sales workflow, lead to Closed Won, works end to end on the local MySQL 8.4 database, for an RFP deal and a non-RFP deal.** All checks below ran on the final code, on databases rebuilt from nothing.
LLM extraction has not been started and stays switched off.

The file keeps its old name; the former cloud database is gone, and local MySQL is now the main database.

## Results

| Step | Result |
|---|---|
| Seven databases rebuilt from `docker/mysql/init-databases.sql` and all 29 migrations | PASS |
| `npm run verify` (frontend build, backend build, type-check, main tests) | PASS, 347/347 |
| RFP tests | PASS, 184; the live OpenRouter test is skipped on purpose |
| RFP database tests | PASS, 5; the 2 in the document upload suite are skipped, and the workflow run below covers upload |
| Gateway tests; frontend tests | PASS, 24/24; 41/41 |
| Type-check of the whole backend | PASS |
| Settings check; smoke test with real sign-in | PASS |
| Starter compliance lines and placeholder Tech Leads, loaded and reloaded | PASS |
| Workflow through the API | PASS, 101/101 |
| Sales to Pre-Sales support request, in the portal | PASS, 24/24 |
| RFP deal to Closed Won, in the portal | PASS, 66/66 |
| Non-RFP deal to Closed Won, in the portal | PASS, 66/66 |
| Sales picks the Pre-Sales person, Pre-Sales accepts, in the portal | PASS, 16/16 |
| Who may do what, all roles | PASS, 171/171 |
| Ownership, with two Sales users | PASS, 22/22 |
| Warnings and Retry when a page fails to load | PASS, 13/13 |
| RFP Service stopped | PASS: clear 502/503, the rest keeps working, normal after a restart |

| Deal | PO | Date | Value | Shown as |
|---|---|---|---|---|
| `OPP-2026-00001`, RFP | `ZZ-DP-SYNTH-20261219-PO` | 19-12-2026 | ₹95,00,000 | ₹0.95 Cr |
| `OPP-2026-00002`, non-RFP | `ZZ-DP-SYNTH-20261219-PO-2` | 19-12-2026 | ₹50,00,000 | ₹0.50 Cr |

The dashboard shows 2 Closed Won deals, ₹1.45 Cr, the sum of the PO values. All records are synthetic.

Only checked by unit tests: changing a deal from one Pre-Sales person to another (there is one local Pre-Sales user), and two people accepting the same synopsis at the same moment.

## Rules in place

`permission-matrix.md` lists who may do what, and `workflow-states.md` the On Hold flow. In short:

- A held deal reopens only after its owning Sales user asks and the P&L Head approves. Only that Sales user can close it.
- Sales chooses the Pre-Sales person; Pre-Sales cannot change the name.
- A plain edit can no longer change a deal's stage or PO; it returns an error that says what to use instead.

## Found and fixed in the final run

- **Dates one day early.** A submission date of 31-03-2027 came back as 30-03-2027 and became the deal's close date. Fixed in the portal and the services, with tests.
- **Vague errors.** The portal showed "Validation failed"; it now shows the reason.
- **RFP database tests never ran on their own.** They now run as part of `npm run test:rfp`.

## Open

**Needs a decision**
- Who may complete or cancel a support request. Any signed-in user can today, through the API; the portal has no button for it.
- Whether Sales may change a deal's owner while it is On Hold. They can today, which gets around the owner-only closing rule.
- Who may add activity notes, upload non-RFP documents and rename documents. Any signed-in user can today.

**Known limits**
- Existing compliance library lines cannot be edited or removed through the gateway: `/requirements/:id` goes to the Assignment Service. Adding lines works.
- Team, territory and product-vertical limits are not enforced.
- Lists refresh when a page opens or the window regains focus; there are no live updates (kept by decision).
- The executive dashboard uses made-up data and is switched off (left out by decision).

**Needs someone else**
- Real Tech Lead names in `backend/apps/assignment-service/config/tech-leads.json`.
- Approved compliance content; the five lines are a starter template.
- Microsoft 365 credentials from IT for sign-in, Teams and email. Sign-in uses local users, and notifications are simulated.
- LLM provider, privacy approval and budget.

## Running the checks

- Run the tests with the stack stopped: together they use up 16 GB.
- `npm run verify` does not include the RFP, gateway or frontend tests.
- Use `gateway-smoke.mjs`. The older `npm run smoke` does not sign in, so it fails.
- Workflow scripts are in `backend/scripts/workflow-validation/`. They create synthetic records, so use them on a test database only.
