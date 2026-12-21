# Run DealPulse on the Ubuntu laptop

How to install, start, test and stop DealPulse, and how to look inside its database.
Commands are for Ubuntu. They have **not been run on an Ubuntu machine yet**; more detail is in `docs/ubuntu-laptop-setup.md`.

- First time on this laptop: do parts 1 to 4 once.
- Every other day: go straight to part 5.
- To send the code to GitHub: part 10.

## 1. Install the software (once)

Get your company's approval before installing software.

```bash
sudo apt update
sudo apt install git curl unzip openssl redis-server clamav-daemon clamav-freshclam
```

| Also needed | Where from | Check |
|---|---|---|
| Node.js 22 | nodejs.org or the NodeSource repository | `node --version` shows v22 |
| MySQL 8.4 LTS | MySQL APT repository (dev.mysql.com), then `sudo apt install mysql-server` | `mysql --version` shows 8.4 |
| Chrome or Edge | Their websites | |

MinIO (file storage) downloads itself on the first start, so github.com must be reachable. Docker is not needed.

Make MySQL reachable from this laptop only. Open `/etc/mysql/mysql.conf.d/mysqld.cnf` and add under `[mysqld]`:

```
bind-address = 127.0.0.1
mysqlx-bind-address = 127.0.0.1
```

Make the virus scanner listen on a local port. Add to the end of `/etc/clamav/clamd.conf`:

```
TCPSocket 3310
TCPAddr 127.0.0.1
StreamMaxLength 100M
```

Then apply both:

```bash
sudo timedatectl set-timezone Asia/Kolkata
sudo systemctl stop clamav-freshclam && sudo freshclam && sudo systemctl start clamav-freshclam
sudo systemctl restart mysql clamav-daemon
sudo systemctl enable --now redis-server
ss -ltn | grep -E '3306|6379|3310'     # all three, on 127.0.0.1
```

If 3310 is missing, run `sudo systemctl disable --now clamav-daemon.socket` and `sudo systemctl restart clamav-daemon`.

## 2. Unzip and install the packages (once)

```bash
cd ~ && unzip ~/Downloads/NPST_DEAL_PULSE.zip
cd NPST_DEAL_PULSE
npm --prefix backend ci && npm --prefix frontend ci
```

Don't run `npm ci` in the top folder: it has no packages, and it fails on a missing tool (husky).
Never copy `node_modules` from Windows; it does not work on Linux.

## 3. Create the settings files (once)

Run this from the `NPST_DEAL_PULSE` folder. It asks for two passwords that you choose: one for the database, one for signing in to the portal.
**Use letters and digits only**, at least 8 characters.

```bash
read -rsp 'Database password: ' DB_PASS; echo
read -rsp 'Portal login password: ' LOGIN_PASS; echo
for f in backend/apps/*/.env.example frontend/.env.example; do cp -n "$f" "${f%.example}"; done
sed -i "s/^INTERNAL_AUTH_SECRET=$/INTERNAL_AUTH_SECRET=$(openssl rand -hex 32)/; s/^DB_PASSWORD=change_me$/DB_PASSWORD=$DB_PASS/" backend/apps/*/.env
sed -i "s/REPLACE_ME/$LOGIN_PASS/g" backend/apps/auth-service/.env
sed -i "s/^MINIO_SECRET_KEY=change_me_minio$/MINIO_SECRET_KEY=$(openssl rand -hex 16)/" backend/apps/document-service/.env
chmod 600 backend/apps/*/.env frontend/.env
```

Keep this terminal open for part 4; it still needs `DB_PASS`.

**To use AI**, open `backend/apps/rfp-service/.env` and put your OpenRouter key after `OPENROUTER_API_KEY=`. Without it, text rules fill fewer fields.

Never commit, email or chat a filled-in `.env` file.

## 4. Create the database (once)

In the same terminal, from the `NPST_DEAL_PULSE` folder:

```bash
sudo mysql -e "CREATE USER 'dealpulse'@'%' IDENTIFIED BY '$DB_PASS'"
sudo mysql < docker/mysql/init-databases.sql
cd backend
node scripts/database-env-check.mjs    # must print "failures": 0
npm run migration:lead:run
npm run migration:run:rfp
npm run opp:migrate
npm run migration:run:approval
npm run asg:migrate
npm run migration:run
npm run migration:compliance:run
```

If MySQL asked you to set a root password, use `mysql -u root -p` instead of `sudo mysql`.

## 5. Start it (every time)

Use two terminals, both in the `NPST_DEAL_PULSE` folder.

```bash
# terminal 1: the services. AI is off:
cd backend && npm run start:all
# or, with AI on for this run:
cd backend && OPENROUTER_SYNTHETIC_E2E_ENABLED=true npm run start:all
```

```bash
# terminal 2: the portal
cd frontend && npm run dev
```

Wait about a minute, then open **http://localhost:5173**.

**The first time only**, load the starter data in a third terminal once the services are up:

```bash
cd backend && npm run seed:compliance && npm run seed:tech-leads
```

**Check:** `cd backend && node scripts/gateway-smoke.mjs` should show `ok: true`.

**Stop:** press `Ctrl+C` in both terminals.

If you change anything in an `.env` file, stop and start the services again.

## 6. Sign in and test

| Role | Username |
|---|---|
| Sales | `sales@dealpulse.demo` |
| P&L Head | `plhead@dealpulse.demo` |
| Solution (Pre-Sales) | `solution@dealpulse.demo` |

The password is the one you chose in part 3. It is stored in `backend/apps/auth-service/.env`, in `AUTH_LOCAL_USERS`.

1. **Sales:** Leads → **+ New lead** → choose `backend/scripts/fixtures/04_synthetic_rfp_with_scanned_page.pdf` → **Extract from RFP**. Accept or clear each value and each product, then **Save**. Open the lead → **Submit for approval**.
2. **P&L Head:** open the lead → **Approval** → **Approve lead** → **Confirm approval**.
3. **Sales:** open the lead → **Write synopsis**. The RFP's details are already filled; accept or clear them, add the deal size, client context and Pre-Sales person → **Submit to Pre-Sales**.
4. **Solution:** RFP synopsis → **Accept and create opportunity**. Click **Edit**, fill the fields marked *, then **Save & proceed** until the deal is at Proposal.
5. **Sales:** Proposal & decision → **Yes, proceed** → **Send to P&L Head**.
6. **P&L Head:** P&L decisions → **Proceed**. **Solution:** move the deal to Negotiation.
7. **Sales:** Commercials & PO → add a price line and the PO number. Then **Close deal** → Closed Won, with the PO date and value.

The app recognises a file it already has. To repeat the test, make a new copy first:

```bash
cp backend/scripts/fixtures/04_synthetic_rfp_with_scanned_page.pdf ~/test-rfp-2.pdf && echo "% copy $(date)" >> ~/test-rfp-2.pdf
```

**Do not upload real RFPs.** AI is blocked for them, and using them with an AI service needs NPST's approval.

## 7. Look inside the database

Each part of the app has its own database:

| Database | What it holds | Main tables |
|---|---|---|
| `lead_db` | Leads and their history | `leads`, `lead_history` |
| `rfp_db` | RFPs, extracted fields, requirements, product mapping | `rfps`, `rfp_extracted_fields`, `rfp_requirements`, `rfp_requirement_decisions` |
| `opportunity_db` | Deals, stages, prices, P&L decisions | `opportunities`, `opportunity_products`, `opportunity_stage_history` |
| `approval_db` | Lead approvals | `approval_requests`, `decisions` |
| `document_db` | File details (not the files) | `documents`, `document_attachments` |
| `assignment_db` | Pre-Sales handoffs, Tech Leads | `presales_handoffs`, `technical_assignments` |
| `compliance_db` | Compliance checks | `compliance_assessments`, `compliance_requirements` |

### Make a view-only user (once)

It can look but not change anything, so a wrong command does no harm. Choose its password when asked:

```bash
read -rsp 'Password for the view-only user: ' VIEW_PASS; echo
sudo mysql -e "CREATE USER 'dealpulse_view'@'localhost' IDENTIFIED BY '$VIEW_PASS'"
for d in lead rfp opportunity approval document assignment compliance; do sudo mysql -e "GRANT SELECT ON ${d}_db.* TO 'dealpulse_view'@'localhost'"; done
```

### Open it in the terminal

```bash
mysql -u dealpulse_view -p
```

| Type this | To see |
|---|---|
| `SHOW DATABASES;` | All databases |
| `USE lead_db;` then `SHOW TABLES;` | The tables in one database |
| `DESCRIBE leads;` | The columns of a table |
| `SELECT * FROM leads LIMIT 1\G` | One full record, one column per line |
| `exit` | Leave |

### Useful queries

Newest leads:

```sql
SELECT company, first_name, last_name, status, product_tsp, product_tsp_2, converted_opportunity_id, created_at
FROM lead_db.leads ORDER BY created_at DESC LIMIT 10;
```

What was extracted from the newest RFP, and what Sales decided. `provider` shows whether AI or text rules found it:

```sql
SELECT f.display_name, f.extracted_value, f.corrected_value, f.review_status, f.page_number,
       JSON_UNQUOTE(JSON_EXTRACT(f.metadata_json, '$.provider')) AS provider
FROM rfp_db.rfp_extracted_fields f
WHERE f.extraction_job_id = (SELECT id FROM rfp_db.rfp_information_extraction_jobs ORDER BY created_at DESC LIMIT 1)
ORDER BY f.page_number, f.display_name;
```

Which product each requirement was matched to:

```sql
SELECT r.seq, LEFT(r.requirement_text, 60) AS requirement, s.product_name AS suggested, d.action AS sales_decision, d.product_name AS chosen
FROM rfp_db.rfp_requirements r
LEFT JOIN rfp_db.rfp_requirement_suggestions s ON s.requirement_id = r.id
LEFT JOIN rfp_db.rfp_requirement_decisions d ON d.requirement_id = r.id AND d.superseded_at IS NULL
WHERE r.job_id = (SELECT id FROM rfp_db.rfp_requirement_mapping_jobs ORDER BY created_at DESC LIMIT 1)
ORDER BY r.seq;
```

Deals with their products:

```sql
SELECT o.public_id, o.name, o.stage, o.one_time, o.po_number, o.po_date, o.po_value,
       GROUP_CONCAT(p.product_tsp ORDER BY p.product_slot) AS products
FROM opportunity_db.opportunities o
LEFT JOIN opportunity_db.opportunity_products p ON p.opportunity_id = o.id
GROUP BY o.id ORDER BY o.id DESC LIMIT 10;
```

One deal from lead to RFP to opportunity:

```sql
SELECT l.company, l.status AS lead_status, r.title AS rfp, r.synopsis_status, o.public_id, o.stage
FROM lead_db.leads l
LEFT JOIN rfp_db.rfps r ON r.lead_id = l.id
LEFT JOIN opportunity_db.opportunities o ON o.public_id = l.converted_opportunity_id
ORDER BY l.created_at DESC LIMIT 10;
```

Every stage move. User 1 is Sales, 2 is P&L Head, 3 is Solution:

```sql
SELECT o.public_id, h.from_stage, h.to_stage, h.changed_by_user_id, h.changed_at
FROM opportunity_db.opportunity_stage_history h
JOIN opportunity_db.opportunities o ON o.id = h.opportunity_id
ORDER BY h.id DESC LIMIT 20;
```

### Open it in a window instead

Install **DBeaver Community** (dbeaver.io) if your company allows it, then New connection → MySQL:

| Setting | Value |
|---|---|
| Server host | `localhost` |
| Port | `3306` |
| Username | `dealpulse_view` |
| Driver properties | `allowPublicKeyRetrieval` = `true` |

### See the uploaded files

The PDFs are in MinIO, not in MySQL. With the services running, open http://localhost:9001.
Sign in with `MINIO_ACCESS_KEY` and `MINIO_SECRET_KEY` from `backend/apps/document-service/.env`. Only look; deleting a file there breaks its record in the app.

### Rules for the database

- Don't change or delete rows by hand. Use the portal, so that history stays correct.
- Back up with: `mysqldump -u dealpulse -p --single-transaction --no-tablespaces --databases lead_db rfp_db opportunity_db approval_db document_db assignment_db compliance_db > ~/dealpulse-backup.sql`. Keep a copy of `backend/.local/minio-data` with it.

## 8. The AI model

DealPulse uses **ScaleDown Toolcall** (`scaledown/toolcall:free`) through OpenRouter. If it is busy, OpenRouter uses the smaller `scaledown/toolcall-fast:free`.

| Why this one | |
|---|---|
| Free | Costs $0; the code refuses any OpenRouter model that does not end in `:free` |
| Fits the job | It only fills in a form we give it, so it returns lead fields and not free text |
| Available | It answered when GLM-5.3 and Gemma 4 refused almost every request |
| Privacy | OpenRouter is told to use only hosts that keep nothing and do not train on the text |
| Light | It runs online, so nothing heavy runs on the laptop |
| Accurate enough | 40 of 42 fields right on the five made-up test RFPs (20 December 2026); expect less on real RFPs |

The AI only suggests: each value must be written in the RFP, and Sales accepts or clears it.
The limit is about 50 requests a day, and one RFP uses about 3. To change the model, see `docs/llm-provider-setup.md`.

## 9. If something goes wrong

| Problem | Do this |
|---|---|
| A port is already in use | Stop the old run: `cd backend && npm run stop:all` |
| Sign-in is refused | Check the password in `backend/apps/auth-service/.env`, then restart the services |
| A service stops at once, about the database | `sudo systemctl status mysql`, then `node scripts/database-env-check.mjs` in `backend/` |
| Upload fails | Check the virus scanner: `ss -ltn \| grep 3310` |
| "AI is switched off" | Start the services with AI on (part 5) and check the key (part 3) |
| "Request limit" or "AI busy" | Wait and try again; the free limit is about 16 RFPs a day |
| A field on a deal won't take text | Click **Edit** first; only the role that owns the stage can edit |

## 10. Send the code to GitHub

The zip holds the Git history on the `integration` branch. Its `origin` is `https://github.com/saurabhnpst/NPST_DEAL_PULSE`.

```bash
cd ~/NPST_DEAL_PULSE
git remote -v                   # must show saurabhnpst/NPST_DEAL_PULSE
git status --short              # must show nothing; .env files are ignored
git log --oneline -14           # the newest DealPulse commits
git push origin integration
```

If the push is rejected, someone else has changed the branch. Stop there and don't force it.
Then open the pull request: https://github.com/saurabhnpst/NPST_DEAL_PULSE/compare/main...integration?expand=1
