# Track A — Infrastructure and CI

OWNS: `.github/workflows/backend.yml`, `.github/workflows/frontend.yml`, `scripts/start-local.ps1`, `scripts/infra/run-browser-smoke.mjs`, `scripts/infra/run-postgres-smoke.mjs`, `scripts/infra/run-redis-smoke.mjs`, `scripts/infra/verify-local-runtime-guards.py`, `hiddenstage-backend/requirements.in`, `hiddenstage-backend/requirements.txt`, `hiddenstage-backend/config/settings.py`, `hiddenstage-frontend/playwright.config.ts`, `hiddenstage-frontend/vite.config.ts`, `hiddenstage-frontend/package.json`, `hiddenstage-frontend/package-lock.json`

Needs: `OPS-02`, `OPS-03`

- [ ] G1: dependency/runtime diagnosis has executable evidence
  EVIDENCE: pending

- [ ] G2: CI preserves existing checks and adds bounded PostgreSQL, Redis, and Playwright validation without production secrets
  EVIDENCE: pending

- [ ] G3: local-runtime guards reject remote targets and accept explicit loopback targets
  EVIDENCE: pending

- [ ] G4: targeted tests and static checks pass, or an explicit BLOCKED handoff records command and exit code
  EVIDENCE: pending
