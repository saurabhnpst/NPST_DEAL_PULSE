# DealPulse on Ubuntu

From a GitHub clone to a running app, with everything on the one laptop. These steps have **not been run on Ubuntu yet**: they come from the code and the working Windows setup.
Get your company's approval before installing software.

Run the stack or the tests, not both at once, on 16 GB of memory.

## 1. Install the software

| Software | Version | Why |
|---|---|---|
| Node.js and npm | 22 and 10 | Runs everything |
| MySQL Community Server | 8.4 | Main database |
| Redis | 6.2 or later | RFP queues |
| ClamAV | Ubuntu package | Virus scan on upload |
| Chrome or Edge | Current | Portal and portal checks |
| `poppler-utils`, `tesseract-ocr` | Ubuntu package | Only for scanned RFPs |

MinIO (file storage) downloads itself on first start, checked against its published checksum; this needs access to github.com. Docker and RabbitMQ are not needed.

```bash
sudo apt update
sudo apt install git curl redis-server clamav-daemon clamav-freshclam poppler-utils tesseract-ocr
```

- **Node.js 22:** install it from nodejs.org or the NodeSource repository. Check with `node --version`.
- **MySQL 8.4:** Ubuntu's own package can be a different version. Add the MySQL APT repository from dev.mysql.com, choose **8.4 LTS**, then `sudo apt install mysql-server`. Check with `mysql --version`.

MySQL's package listens on every network address. Under `[mysqld]` in `/etc/mysql/mysql.conf.d/mysqld.cnf`, add:

```
bind-address = 127.0.0.1
mysqlx-bind-address = 127.0.0.1
```

Use a laptop set to India time, because MySQL and the services store times in the machine's own time zone:

```bash
sudo timedatectl set-timezone Asia/Kolkata
sudo systemctl restart mysql
```

## 2. Get the code

```bash
git clone https://github.com/saurabhnpst/NPST_DEAL_PULSE && cd NPST_DEAL_PULSE
git switch integration        # until the pull request is merged; then use main
npm ci && npm --prefix backend ci && npm --prefix frontend ci
```

Never copy `node_modules` from Windows.

## 3. Create the settings files

```bash
for f in backend/apps/*/.env.example frontend/.env.example; do cp -n "$f" "${f%.example}"; done
chmod 600 backend/apps/*/.env frontend/.env
```

Then fill in these values. Keep the rest as they are.

| File | Value |
|---|---|
| All nine `backend/apps/*/.env` | `INTERNAL_AUTH_SECRET`: one long random value, the same in all nine (`openssl rand -hex 32`) |
| The seven with `DB_PASSWORD` | Your password for the `dealpulse` database user. Services refuse to start with `change_me` |
| `auth-service/.env` | A password for each person in `AUTH_LOCAL_USERS` |
| `document-service/.env` | `MINIO_SECRET_KEY`: your own value, at least 8 characters |

Leave every `*_DB_MIGRATE=false` and `OPENROUTER_SYNTHETIC_E2E_ENABLED=false`.

Never send a filled-in `.env` file by email or chat, and never commit one.

## 4. Create the database

From the repository root. Put your own password in the first command; create the user before running the SQL file.

```bash
sudo mysql -e "CREATE USER 'dealpulse'@'%' IDENTIFIED BY '<your password>'"
sudo mysql < docker/mysql/init-databases.sql
```

If MySQL asked you to set a root password during installation, use `mysql -u root -p` instead of `sudo mysql`.

Check the settings, then create the tables. All of this is safe to repeat.

```bash
cd backend
node scripts/database-env-check.mjs   # must print "failures": 0
npm run migration:lead:run
npm run migration:run:rfp
npm run opp:migrate
npm run migration:run:approval
npm run asg:migrate
npm run migration:run                 # documents
npm run migration:compliance:run
```

## 5. Set up the virus scanner and Redis

Ubuntu's ClamAV listens on a socket file; DealPulse needs a local port. Add to `/etc/clamav/clamd.conf`:

```
TCPSocket 3310
TCPAddr 127.0.0.1
StreamMaxLength 100M
```

```bash
sudo systemctl stop clamav-freshclam && sudo freshclam && sudo systemctl start clamav-freshclam
sudo systemctl enable --now redis-server
sudo systemctl restart clamav-daemon
ss -ltn | grep -E '3306|6379|3310'    # MySQL, Redis and ClamAV, all on 127.0.0.1
```

If 3310 is missing, Ubuntu is starting ClamAV through its socket unit: run `sudo systemctl disable --now clamav-daemon.socket`, then restart `clamav-daemon`.

## 6. Start and load the starter data

```bash
# terminal 1, in backend/
npm run start:all
# terminal 2, in frontend/
npm run dev
# terminal 3, in backend/, once the services are up
npm run seed:compliance
npm run seed:tech-leads
```

Open http://localhost:5173.

The compliance lines are a starter template, not approved regulatory content. The Tech Leads are placeholders; `local-application-startup-guide.md` explains how to replace them.

## 7. Check it works

| Step | Command (in `backend/`) | Expect |
|---|---|---|
| Smoke test with real sign-in | `node scripts/gateway-smoke.mjs` | `ok: true` |
| Ports | `ss -ltn` | 3001–3008 on 127.0.0.1 only |
| Build and tests, stack stopped | `npm run verify` in the repository root | Exit 0 |
| RFP, gateway and portal tests | `npm run test:rfp`, `npm run test:gateway`, `npm test` in `frontend/` | All pass |
| One deal by hand | Lead, RFP, synopsis, deal, decision, PO in the portal | Reaches Closed Won |

The portal check scripts need `BROWSER_PATH=/usr/bin/google-chrome`. `rfp-outage.mjs` is Windows-only.

The gateway (3010) and MinIO (9000) listen on all network addresses, so block both:

```bash
sudo ufw allow OpenSSH    # only if you use SSH to reach this laptop
sudo ufw deny 3010/tcp && sudo ufw deny 9000/tcp && sudo ufw enable
```

## Bringing over existing data (optional)

The steps above start with empty databases. The Windows laptop holds test deals only, so nothing needs copying.
If that changes, move the MySQL databases and `backend/.local/minio-data` together: files will not open if only one is copied. After that, the two laptops do not stay in step.
