# Batch 05B.2A infrastructure report

Date: 2026-12-07

## Continuation update: 2026-12-07

The owner-start prerequisite remains unmet. `docker version`, `docker info`, and `docker ps` report a missing `desktop-linux` server pipe; `wsl -l -v` reports `docker-desktop` stopped. No containers, volumes, or listeners on ports 5432, 6379, 8000, 5200, or 5173 were observable. Provisioning was stopped as required; no container, volume, database, or Redis command was created or altered.

The canonical database naming is now explicit: `hiddenstage_local_dev` is the application database and `hiddenstage_local_test` is the test database. The existing backend Compose file retains legacy `hiddenstage` defaults, publishes without explicit loopback bindings, has no Redis service, and loads `.env`; it was not started or modified during this continuation.

The frontend `npm run build` result remains build/static validation only. It is not a Vite runtime-health PASS. Runtime health is BLOCKED until the frontend and backend are started locally.

Offline guard assertions passed for explicit `DJANGO_ENV_FILE`, remote PostgreSQL, remote `TEST_DATABASE_URL`, remote Redis, and explicit loopback targets. These probes made no network requests. They do not substitute for live service validation.

## 1. Initial environment findings

- No Windows PostgreSQL service was installed or visible; `psql` and `pg_isready` were not on PATH.
- No listener existed on local PostgreSQL ports 5432/5433 or Redis port 6379.
- Docker CLI was installed, but its Linux engine pipe was unavailable. `com.docker.service` was stopped and could not be started from this account because the service could not be opened.
- WSL was installed with `docker-desktop` as its default distribution, but no usable Docker engine was available.
- Backend and frontend dependencies existed; Playwright and Vite launcher files were present.
- Existing worktree changes were preserved.

## 2. Root cause of blockers

PostgreSQL and Redis were not running locally and no authorized local administrative path was available. Authenticated PostgreSQL, Redis PING/cross-process behavior, Django PostgreSQL migrations, and live browser journeys could not be executed safely. Independent contexts were implemented in a credential-free harness, but require local services and synthetic accounts.

## 3. Corrections performed

- Added fail-closed loopback Redis validation beside the existing loopback PostgreSQL guard.
- Added `redis>=5.2,<6`, locked to `redis==5.2.1`.
- Added `scripts/start-local.ps1`, clearing `DJANGO_ENV_FILE`, setting local-only targets, reporting ports, and never terminating unrelated processes.
- Added an environment-driven Playwright spec using five independent browser contexts and no committed credentials.
- Added setup and handover documentation.
- Did not change messaging architecture, UI, commercial workflows, migrations, or public release flags.

## 4. Changed files

- `hiddenstage-backend/config/settings.py`
- `hiddenstage-backend/requirements.in`
- `hiddenstage-backend/requirements.txt`
- `scripts/start-local.ps1`
- `hiddenstage-frontend/e2e/infrastructure-context-isolation.spec.ts`
- `scripts/infra/*`
- `docs/LOCAL_DEVELOPMENT_AND_TESTING_SETUP.md`
- `docs/BATCH_05B_2A_INFRASTRUCTURE_REPORT.md`
- `local-runtime.env.example`

## 5. Actual local service configuration

The intended isolated configuration is PostgreSQL `127.0.0.1:5432`, database `hiddenstage_local_dev`, role `hiddenstage_local`, test database `hiddenstage_local_test`, and Redis `127.0.0.1:6379/15`. No password or complete connection URL is recorded. Neither service was running during this batch, so no authenticated connection was attempted.

## 6. Smoke-test matrix

| Check | Result | Evidence |
|---|---|---|
| Local PostgreSQL service | BLOCKED | No PostgreSQL Windows service or listener found |
| PostgreSQL authentication | BLOCKED | No local server; no credentials guessed |
| Effective Django database | PASS (static guard) | Local startup pins loopback host/database and clears env-file selection |
| Isolated migrations | BLOCKED | Requires owner-provisioned PostgreSQL |
| PostgreSQL targeted tests | BLOCKED | Requires owner-provisioned PostgreSQL |
| Redis connectivity | BLOCKED | No local listener; Docker engine unavailable |
| Redis cross-process signal | BLOCKED | Redis unavailable |
| Redis local-runtime safety | PASS | Settings rejects non-loopback Redis targets |
| Django backend health | BLOCKED | Backend not started against PostgreSQL |
| Vite frontend health | BLOCKED | Runtime server was not started; prior production build is static validation only |
| Independent browser contexts | BLOCKED | Harness exists; services and synthetic accounts unavailable |
| Customer/manager session isolation | BLOCKED | Depends on browser smoke |
| Public messaging default flag | PASS | Release policy default is `restricted_messaging: false` |
| Remote database rejection | PASS | Existing local-runtime guard rejects non-loopback database hosts |

No blocked or unexecuted check is represented as a pass. The standalone Django system check and frontend production build are recorded separately as static/build evidence; neither is runtime service validation.

## 7. Remaining owner actions

1. Start Docker Desktop interactively and select the `desktop-linux` engine; verify `docker info` has a Server section and `wsl -l -v` shows `docker-desktop` Running.
2. After Docker is operational, inspect existing containers/volumes and reconcile the existing Compose file before starting anything. Use the canonical `hiddenstage_local_dev` / `hiddenstage_local_test` names and loopback-only bindings.
3. Create the dedicated PostgreSQL role/databases from the setup document without replacing existing objects.
4. Store the local password out of band and export it only in the local process environment.
5. Install the pinned backend dependency set and Playwright Chromium if needed.
6. Create synthetic local fixture accounts for the five Playwright roles.
7. Rerun the complete smoke matrix and update this report with observed output.

## 8. Exact commands for unresolved steps

The exact owner action is to open Docker Desktop, wait for the Linux engine to report Running, then verify from the application root:

```powershell
docker info
docker ps
wsl -l -v
```

Do not run provisioning until those commands succeed. Then follow the setup guide and inspect the existing Compose configuration before creating services.

Role/database creation and authenticated migration commands are in `LOCAL_DEVELOPMENT_AND_TESTING_SETUP.md`. Do not paste the password into chat.

## 9. Security restrictions verified

- No remote Neon, production PostgreSQL, or remote Redis was accessed.
- No password was guessed, reset, or printed.
- Local runtime clears `DJANGO_ENV_FILE` and rejects non-loopback database/Redis targets.
- No public messaging flag was enabled.
- No unrelated processes were terminated.
- No real customer records were used.

## 10. Final verdict

## B — PARTIALLY READY, OWNER ACTION REQUIRED

Code-level safety guards, dependency declarations, startup workflow, documentation, and the independent-context harness are in place. PostgreSQL, Redis, and live browser acceptance remain blocked until the owner starts authorized loopback services and supplies synthetic local fixture credentials out of band.
