# HiddenStage — Staging Verification Report

**Date:** 27 November 2026
**Status of this document:** verification **not performed**. No staging environment, production-shaped configuration, remote bucket, Redis instance, mailbox, monitoring account or Render service access was available in this session.

Everything below is a required test with its acceptance evidence and current status. Nothing here is a pass.

| # | Area | Test | Required evidence | Status |
|---|---|---|---|---|
| 1 | BUG-02 storage | Upload an avatar; upload an event attachment | Both return 2xx and render from the remote URL | **BLOCKED** |
| 2 | BUG-02 storage | Redeploy the backend, re-open both URLs | URLs still resolve, files still load | **BLOCKED** |
| 3 | BUG-02 storage | Delete the uploaded avatar/attachment | Remote object is gone (provider console or 404) | **BLOCKED** |
| 4 | BUG-02 storage | Upload spoofed `.png` (HTML bytes), empty file, oversize file | 400 for each; no object stored | **BLOCKED** (validator proven locally) |
| 5 | BUG-02 privacy | Request a private verification document as another user/anonymous | 403/404; never a public URL | **BLOCKED** |
| 6 | BUG-03 config | Boot with `DJANGO_DEBUG=0`, real hosts, fresh secret | Boots; no dev fallback; missing config fails closed | **BLOCKED** |
| 7 | BUG-03 config | Inspect `Set-Cookie` for session and CSRF | `Secure`, `HttpOnly` (session), correct `SameSite` | **BLOCKED** |
| 8 | BUG-03 config | HTTPS redirect from HTTP, apex and `www` | No redirect loop; correct canonical host | **BLOCKED** |
| 9 | BUG-03 config | Login, logout, session persistence across requests | Works with CSRF-protected writes | **BLOCKED** |
| 10 | BUG-03 config | HSTS after HTTPS is proven | Header present with intended max-age | **BLOCKED** |
| 11 | BUG-12 email | Verification email to Gmail and Outlook | Delivered (not spam), link resolves and verifies | **BLOCKED** |
| 12 | BUG-12 email | Password reset email | Delivered; token expires; cannot be reused | **BLOCKED** |
| 13 | BUG-12 email | Failed send | Observable error, no token in logs | **BLOCKED** |
| 14 | BUG-12 policy | `EMAIL_VERIFICATION_REQUIRED` in production | Unverified accounts cannot use protected flows | **BLOCKED** |
| 15 | BUG-10 SSE | 20 concurrent dashboard SSE connections + normal API traffic | Stable streams, heartbeats, API latency unaffected | **BLOCKED** |
| 16 | BUG-10 SSE | Client disconnect | Server unsubscribes; no leaked queue/worker | **BLOCKED** |
| 17 | BUG-10 SSE | Cross-worker delivery | A message published on worker A reaches a subscriber on worker B (current in-process bus does not guarantee this) | **BLOCKED / design gap** |
| 18 | BUG-11 throttling | Two real client IPs hitting a throttled endpoint | Separate buckets | **BLOCKED** |
| 19 | BUG-11 throttling | Multiple workers | Shared throttle state via Redis | **BLOCKED** |
| 20 | BUG-13 concurrency | 10 concurrent identical quotation accepts on PostgreSQL | Exactly 1×201, 9×409, 1 commitment, 1 notification set | **BLOCKED** |
| 21 | BUG-13 concurrency | Concurrent invitation accepts | Exactly one association/assignment | **BLOCKED** |
| 22 | BUG-22 monitoring | Trigger a controlled staging exception | Error visible in monitoring with request id | **BLOCKED** |
| 23 | BUG-22 monitoring | Alert route | A human receives the alert | **BLOCKED** |
| 24 | BUG-22 privacy | Inspect captured payload | No password, token, private profile data or upload | **BLOCKED** |
| 25 | BUG-23 load | Seed ~10,000 events / ~2,000 professionals | Seed completes; listing/search/dashboard/Admin timings recorded | **BLOCKED** |
| 26 | BUG-23 load | Query counts and `EXPLAIN` on slow endpoints | Baseline vs post-index; no unexplained N+1 | **BLOCKED** |
| 27 | BUG-24 a11y | axe + keyboard/focus/modal/labels/contrast | No high-impact WCAG 2.2 AA failures | **BLOCKED** |
| 28 | BUG-24 SEO | robots.txt, sitemap, canonical, OG, noindex for workspaces | Crawl shows public pages only | **BLOCKED** |
| 29 | BUG-25 perf | Production-host first paint | Measured baseline before/after any change | **BLOCKED** |
| 30 | BUG-18 headers | Report-only CSP violations across login/upload/media flows | Violation report reviewed; policy then enforced | **BLOCKED** |
| 31 | BUG-01 credential | Deployed bundle inspection | No admin email/password string in shipped assets | **BLOCKED** |
| 32 | BUG-01 credential | Old password attempt after rotation | Fails; prior sessions invalid | **OWNER ACTION** |

## Launch dependency

The brief states the application must not be marked launch-ready while media persistence (BUG-02) or production configuration (BUG-03) remains unverified. Both remain unverified. This report must be reissued with executed evidence before the verdict can change.

## How to close each block

1. Provision staging with production-shaped variables and a disposable database.
2. Grant read access to the Render service settings (start command, worker class/count, timeouts).
3. Configure Cloudinary/S3 and Redis credentials in staging only.
4. Configure a verified sending domain and test mailboxes.
5. Install an error-monitoring SDK and an external health probe.
6. Run the table above in order, attaching command output and screenshots to this document.

No production credential, DNS record, deployment or database was touched by this pass.