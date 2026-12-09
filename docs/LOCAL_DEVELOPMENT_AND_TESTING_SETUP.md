# HiddenStage local development and testing setup

This is the safe local workflow for Batch 05B.2A. It uses only loopback services and synthetic local accounts. It must never load `.env.neon`, production PostgreSQL, Neon, or remote Redis.

## Prerequisites

- Windows PowerShell, Python, the backend virtual environment, Node.js/npm, and installed frontend dependencies.
- An owner-authorized local PostgreSQL 16+ service bound to `127.0.0.1` only.
- An owner-authorized local Redis service bound to `127.0.0.1` only.
- Chromium installed by Playwright.

Docker Desktop + Linux engine is supported, but was unavailable in the recorded environment. Do not install an unofficial Windows Redis distribution.

## PostgreSQL configuration

Use a dedicated non-superuser role and databases. The canonical project names are `hiddenstage_local_dev` for the application database and `hiddenstage_local_test` for the dedicated test database. The existing backend Compose file retains legacy `hiddenstage` defaults and is not the canonical local-runtime configuration; do not start it until its environment is explicitly overridden with the canonical names and loopback-only bindings. Do not overwrite existing databases; choose unused names after inspecting the local server.

Recommended owner action from an elevated local `psql` session:

```sql
CREATE ROLE hiddenstage_local LOGIN PASSWORD '<set-out-of-band>' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE DATABASE hiddenstage_local_dev OWNER hiddenstage_local;
CREATE DATABASE hiddenstage_local_test OWNER hiddenstage_local;
```

If a role or database already exists, stop and inspect it rather than replacing it. No application process should use a superuser.

Local target values:

```text
POSTGRES_HOST=127.0.0.1
POSTGRES_PORT=5432
POSTGRES_DB=hiddenstage_local_dev
POSTGRES_USER=hiddenstage_local
TEST_DATABASE_URL=<set to the dedicated loopback test database in an untracked secret store>
```

The password is supplied out of band in an untracked local secret store. Never commit it or paste it into chat.

Before every database-dependent command:

```powershell
$env:DJANGO_ENV_FILE = ''
$env:HIDDENSTAGE_LOCAL_RUNTIME = '1'
$env:DATABASE_URL = ''
$env:DATABASE_URL_UNPOOLED = ''
$env:POSTGRES_HOST = '127.0.0.1'
$env:POSTGRES_PORT = '5432'
$env:POSTGRES_DB = 'hiddenstage_local_dev'
$env:POSTGRES_USER = 'hiddenstage_local'
$env:POSTGRES_PASSWORD = '<set-out-of-band>'
```

Verify engine, host, port, and database name without printing a URL or password:

```powershell
Set-Location hiddenstage-backend
& .\venv\Scripts\python.exe -c "import os; os.environ['DJANGO_ENV_FILE']=''; os.environ['HIDDENSTAGE_LOCAL_RUNTIME']='1'; import django; django.setup(); from django.conf import settings; d=settings.DATABASES['default']; print({k:d.get(k) for k in ('ENGINE','HOST','PORT','NAME')})"
```

Then run fresh isolated migrations and checks:

```powershell
& .\venv\Scripts\python.exe manage.py migrate --noinput
& .\venv\Scripts\python.exe manage.py check
$env:TEST_DATABASE_URL = '<set from the untracked local secret store>'
& .\venv\Scripts\python.exe manage.py test apps.network.test_batch05b1_messaging apps.core.test_database_url --keepdb
```

Never set `ALLOW_REMOTE_TEST_DB=1` in local development.

## Redis configuration

Use Redis in Docker or WSL. Use database 15 and publish only to loopback:

```powershell
docker run --name hiddenstage-redis-local --restart unless-stopped -p 127.0.0.1:6379:6379 -d redis:7-alpine redis-server --save '' --appendonly no
```

The setting is `HIDDENSTAGE_REDIS_URL=redis://127.0.0.1:6379/15`. The pinned Python client is `redis==5.2.1`; existing adapter timeouts remain bounded. Local runtime rejects non-loopback Redis before the client is constructed.

Check without exposing credentials:

```powershell
docker exec hiddenstage-redis-local redis-cli -n 15 PING
```

## Environment and secret management

`DJANGO_ENV_FILE` must be empty for local commands. Keep `.env` and local secret files untracked. Never place passwords, database URLs, Redis URLs with credentials, staff credentials, or customer data in committed source. `HIDDENSTAGE_LOCAL_MESSAGING_TEST` is for synthetic local messaging tests only; the public release flag remains disabled by default.

The currently verified frontend regression command is:

```powershell
.\node_modules\.bin\vitest.cmd run --reporter=dot --pool=forks --maxWorkers=1 --fileParallelism=false
```

It runs the 13 discovered files sequentially in a bounded single-worker configuration. Do not replace it with an unbounded or parallel invocation when reproducing the verified local baseline.

## Startup

From the application root:

```powershell
.\scripts\start-local.ps1
.\scripts\start-local.ps1 -StartBackend -StartFrontend
```

The script configures loopback-only targets, clears `DJANGO_ENV_FILE`, reports expected ports, and never terminates unrelated processes. Start PostgreSQL and Redis manually first. The backend listens on `127.0.0.1:8000`; Vite listens on `127.0.0.1:5200`.

## Playwright and independent contexts

Playwright is already a frontend development dependency:

```powershell
Set-Location hiddenstage-frontend
npx playwright install chromium
```

The infrastructure spec creates separate `browser.newContext()` instances for customer, manager, unrelated customer, unrelated manager, and reviewer. It reads synthetic account credentials only from process environment variables:

```powershell
$env:HS_E2E_CUSTOMER_EMAIL = 'synthetic-customer@example.test'
$env:HS_E2E_CUSTOMER_PASSWORD = '<out-of-band secret>'
$env:HS_E2E_MANAGER_EMAIL = 'synthetic-manager@example.test'
$env:HS_E2E_MANAGER_PASSWORD = '<out-of-band secret>'
# Also set OTHER_CUSTOMER, OTHER_MANAGER, and REVIEWER pairs.
npm run test:e2e -- infrastructure-context-isolation.spec.ts
```

The test checks role identity, refresh/logout isolation, unauthorized provider-profile access, screenshots, and clean recreated contexts. It does not create or use real customer records.

## Troubleshooting and safe shutdown

- No PostgreSQL service: use an owner-authorized PostgreSQL installation or start Docker Desktop/WSL; do not guess a password.
- Docker pipe unavailable: start Docker Desktop interactively; starting its service may require administrator rights.
- Port occupied: inspect `Get-NetTCPConnection -State Listen -LocalPort <port>` and stop only your own stale process.
- Django points away from loopback: clear `DJANGO_ENV_FILE`, set `HIDDENSTAGE_LOCAL_RUNTIME=1`, and inspect effective settings; the guard should fail closed.
- Redis unavailable: verify `redis-cli -h 127.0.0.1 -p 6379 -n 15 PING`.

Stop only project-owned processes, then stop the named local Redis container if used:

```powershell
docker stop hiddenstage-redis-local
```

Do not delete databases or volumes as part of routine shutdown.

## Remote infrastructure protection

Local runtime rejects non-loopback PostgreSQL and Redis targets. The test runner rejects remote `TEST_DATABASE_URL` unless an explicit remote override is set; that override is not part of this workflow. No command in this setup accesses Neon or production.
