# HiddenStage — Bug Fix Tracker

**Last updated:** 12 December 2026
**Source of truth:** `qa-audit/PRIORITIZED_BUG_REPORT.md` (HS-001…HS-017) mapped to the remediation brief (BUG-01…BUG-28).
**Legend:** PASS = verified by an executed check · PARTIAL = code-side done, proof incomplete · BLOCKED = external/owner/infrastructure dependency · NEEDS DECISION = product/legal call · OPEN = not started.

| BUG | Audit ref | Title | Priority | Status | Evidence / remaining action |
|---|---|---|---|---|---|
| BUG-01 | HS-001 | Exposed admin credential | P0 | **BLOCKED** (code fixed) | Prefill removed; E2E admin creds from env; regression test `adminLoginPage.test.ts`; `dist` grep clean. **Owner must rotate the password, revoke sessions, and verify the deployed bundle.** |
| BUG-02 | — | Persistent media storage | P0 | **BLOCKED** | local/s3/cloudinary backends + credential guards exist. Needs staging upload → redeploy → re-fetch → delete round-trip. |
| BUG-03 | — | Production configuration | P0 | **BLOCKED** | Secure cookies, HSTS, proxy header, hosts and secret guards verified in settings. Needs production-shaped staging boot and browser flows. |
| BUG-04 | HS-002 | Migration conflict / taxonomy hygiene | P0 | **PASS** | `makemigrations --check` clean; fresh `migrate` on empty DB exit 0. |
| BUG-05 | HS-003 | Missing administration/network migrations | P1 | **PASS** | Added `administration/0003_alter_adminauditlog_action.py`; drift check clean. |
| BUG-06 | HS-004 | Duplicate provider service 500 | P1 | **PASS** | Regression test in suite; explicit 400 validation. |
| BUG-07 | HS-005 | SSE endpoint 406 | P1 | **PASS** (contract) | `text/event-stream`, `X-Accel-Buffering: no`, 15s keepalive, unsubscribe; tests green. |
| BUG-08 | HS-007 | Customer custom-service creation | P1 | **NEEDS DECISION** | Backend custom-category API exists; customer UI path absent. Choose custom-category control vs. seeded `other`. |
| BUG-09 | HS-006 | Test database isolation | P1 | **PASS** | Suite ran with `TEST_DATABASE_URL` empty; remote DB refused without explicit opt-in. |
| BUG-10 | — | SSE / streaming worker architecture | P1 | **BLOCKED** | Headers/heartbeat done. Needs Render start command/worker topology + 20-connection load test. In-process bus does not fan out across workers. |
| BUG-11 | — | Rate limiting and shared cache | P1 | **BLOCKED** | Throttle scopes exist; `LocMemCache` and no `NUM_PROXIES`. Needs proxy hop count + Redis. |
| BUG-12 | — | Transactional email deliverability | P1 | **BLOCKED** | Env-driven backend/Resend supported; needs verified domain, SPF/DKIM/DMARC, real inbox tests, production enforcement check. |
| BUG-13 | — | Commercial workflow race conditions | P1 | **PARTIAL / BLOCKED** | `transaction.atomic` + `select_for_update` on quotation acceptance, commitment release and lines; 409 on duplicates. Needs a 10-way PostgreSQL concurrency test. |
| BUG-14 | HS-008 | Avatar upload validation | P1 | **PASS** | Empty/spoofed/oversize rejection tests green. |
| BUG-15 | HS-009 | E2E helper date label/category | P1 | **PASS** (inspection) | Helpers target `Event start date` and Photography; journeys not re-run this pass. |
| BUG-16 | HS-010 | Stale authentication E2E specs | P2 | **OPEN** | Two specs diagnosed (wizard first step; `register()` waits for navigation). Rewrite + run `e2e/auth.spec.ts`. |
| BUG-17 | HS-017 | Contact form and legal pages | P2 | **NEEDS DECISION** | Contact form sends nothing; privacy/terms are drafts. Owner/legal must approve copy and destination. |
| BUG-18 | — | Security headers | P2 | **OPEN** | Nosniff/frame-deny/referrer/HSTS present; **no CSP**. Add report-only CSP, inspect staging violations, then enforce. |
| BUG-19 | — | Account data export and deletion | P2 | **NEEDS DECISION** | No endpoints exist. Retention rules for invoices/commitments/verification docs required first. |
| BUG-20 | — | E2E CI coverage | P2 | **OPEN** | backend.yml + frontend.yml exist; no Playwright job or required check. |
| BUG-21 | — | Payment scope decision | P2 | **NEEDS DECISION** | No payment gateway; invoice records only. Draft decision in `LAUNCH_READINESS_REPORT.md` §7. |
| BUG-22 | — | Observability and monitoring | P2 | **BLOCKED** | No error-monitoring SDK/probe/alerts. Needs account, DSN, alert route, controlled error test. |
| BUG-23 | — | Load and index verification | P2 | **BLOCKED** | Needs staging seed (~10k events / 2k professionals), query counts and `EXPLAIN`. No index added without evidence. |
| BUG-24 | — | Accessibility and SEO | P2 | **OPEN** | No robots/sitemap/OG; no axe run. Private workspaces need noindex. |
| BUG-25 | HS-011 | Frontend first-paint performance | P3 | **OPEN** | No production-host profile; chunk warning persists. |
| BUG-26 | HS-012 | Anonymous API 401 noise | P3 | **PASS** | `MeView` returns 204; `AuthProvider` treats empty probe as anonymous; tests green; doc corrected. |
| BUG-27 | HS-013 | Released commitment contact privacy | P3 | **PASS (code) / NEEDS DECISION (policy sign-off)** | Active-only contact filter + split regression tests. Business-rule change needs product approval. |
| BUG-28 | HS-014/15/16 | General technical debt | P3 | **PARTIAL** | HS-016 fixed with magic-byte tests; HS-014 chunk size and HS-015 duplicate migration files documented. Triage endpoint defects fixed (serializer/imports/400/JSON lookup). |

## Blocked-item ownership

| BUG | Responsible owner | Required access / decision | Evidence needed to close |
|---|---|---|---|
| BUG-01 | Account owner / ops | Admin console + credential store | Old password fails; sessions revoked; deployed bundle grep clean |
| BUG-02 | Ops | Cloudinary/S3 bucket + staging deploy | Upload → redeploy → fetch → delete round-trip log |
| BUG-03 | Ops | Production-shaped staging env | Boot log, cookie attributes, HTTPS/CSRF/email smoke results |
| BUG-10 | Ops + backend | Render service config | Start command/worker count; 20-connection soak with normal API latency |
| BUG-11 | Ops + backend | Proxy topology + Redis URL | Two-IP bucket test; cross-worker shared throttle state |
| BUG-12 | Owner (DNS) + backend | Domain DNS control, mailbox | Delivered verification/reset emails; SPF/DKIM/DMARC records |
| BUG-13 | Backend | PostgreSQL test database | 10 concurrent accepts → 1 success, 9×409, 1 commitment |
| BUG-22 | Owner | Monitoring account + alert route | Staging error visible; alert received; no sensitive payload |
| BUG-23 | Ops + backend | Staging data volume | Baseline/post-fix timings, query counts, plans |
