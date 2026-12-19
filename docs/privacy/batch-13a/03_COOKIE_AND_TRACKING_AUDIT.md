# Batch 13A — Cookie, Tracking and Browser Storage Audit

**Baseline:** `main` at `576a1450c941ff73de03738b2dacbc2ecfa6283c`  
This is a static review of frontend source, Django settings and Capacitor configuration. No deployed browser, production response headers, remote HTML, or user browser state was accessed.

## Cookies

| Cookie | Source / purpose | Data and lifetime | Security attributes | Consent / deletion |
|---|---|---|---|---|
| `hs_sessionid` | Django server-side session authentication. Frontend fetches use `credentials: 'include'`; no auth token is written to local/session storage. | Opaque session key; server-side session data. Configured age defaults to 14 days and is environment-overridable. | HttpOnly; Secure defaults on when hosted; SameSite is environment-configurable and defaults to `None` when hosted / `Lax` in development. | Operationally essential for sign-in. Logout clears the server session. No cookie banner/preference/consent record exists. Confirm effective production values and cookie scope. |
| `csrftoken` | Django CSRF protection; SPA reads it and echoes it in `X-CSRFToken`. | CSRF token; explicit app override for expiry not found. | JavaScript-readable by design; Secure/SameSite environment-configurable. Not an authentication session token. | Security/functional cookie. No consent mechanism exists; legal basis/exemption and exact deployed attributes require review. |
| Other cookies | No analytics/ad/tracking cookie code or SDK was found in reviewed frontend source or manifest. | Production host/CDN, injected scripts and remote WebView content were not inspected. | Unknown outside the repository. | Manual production browser inspection required. |

Evidence: `hiddenstage-backend/config/settings.py:456`, `hiddenstage-backend/config/settings.py:467`, `hiddenstage-frontend/src/shared/api/client.ts:64`, `hiddenstage-frontend/src/shared/api/client.ts:113`.

## Other client-side storage

| Mechanism / key | Values stored | Persistence and removal | Privacy implications |
|---|---|---|---|
| `sessionStorage["hs_session_user"]` | Cached authenticated identity fields including account ID, name, username, email, phone, avatar URL, account role and staff flags. | Per-tab browsing session; removed on sign-out/account-isolation flows. Not encrypted and accessible to same-origin JavaScript. | PII remains available to same-origin scripts and may survive until tab/session teardown if the app exits unexpectedly. It is not a bearer auth token. |
| `sessionStorage["hs_cache:<key>"]` | Serialized API response data and timestamp; potentially profile, event, notification or other PII depending on the API query. | Cache default TTL 60 seconds; stale entries may be read for up to 10× the configured TTL. App clears its prefixed entries on logout; actual browser cleanup is not independently verified. | Must be described as local browser caching, not server storage or anonymous analytics. |
| `localStorage["hiddenstage-theme"]`, sidebar/collapsed-group keys | Appearance and navigation preferences. | Persists until user/browser clears site data; no expiry configured. | No direct personal profile fields were observed in these keys. |
| IndexedDB, WebSQL, fingerprinting, pixels/beacons | No application use found in the reviewed source search. | Production-only code or browser extensions are outside scope. | Do not claim a globally exhaustive absence until deployed assets are checked. |

Evidence: `hiddenstage-frontend/src/app/auth/AuthProvider.tsx:35`, `hiddenstage-frontend/src/app/auth/AuthProvider.tsx:47`, `hiddenstage-frontend/src/app/auth/AuthProvider.tsx:63`, `hiddenstage-frontend/src/shared/api/backend/useApiData.ts:11`, `hiddenstage-frontend/src/shared/api/backend/useApiData.ts:21`, `hiddenstage-frontend/src/shared/api/backend/useApiData.ts:39`, `hiddenstage-frontend/src/layouts/WorkspaceLayout.tsx:33`.

## Consent and signals

- No cookie banner, preference centre, consent receipt/version, consent withdrawal control, analytics gating, or third-party tracking restriction was found.
- `terms_accepted_at` records a timestamp when registering; it does not record a policy version or tracking preference and is not a cookie-consent record (`hiddenstage-backend/apps/accounts/serializers.py:65`, `hiddenstage-backend/apps/accounts/serializers.py:128`).
- No Do Not Track or Global Privacy Control handling was found.
- No advertising or analytics integration was found in the reviewed code. Production host-injected scripts and mobile remote-site scripts remain unverified.
- Do not state that users can manage cookie categories or withdraw tracking consent until the mechanism exists. Counsel should determine required consent treatment for essential session/CSRF cookies and any future non-essential technologies.

## Mobile/webview notes

Capacitor enables its cookie bridge. The app wrapper loads the public site remotely, so browser storage and cookies may be shared with the WebView according to platform behavior. Actual cookie sharing, app sandbox lifetime and production scripts were not tested. See `04_MOBILE_PERMISSIONS_AUDIT.md`.

## Release actions

1. Inspect the deployed website and actual Android/iOS builds for cookies, scripts, SDKs, CDN tags and server-set cookie flags.
2. Decide whether any non-essential tracking will be used. If so, implement consent choice, persistence, refusal/withdrawal and enforcement before loading it.
3. Publish a cookie notice that distinguishes `hs_sessionid`, `csrftoken`, local/session storage and any verified production-only technologies.
4. Ensure the final policy describes cached identity/API payloads in browser session storage, and never describe them as encrypted or as an authentication token.
