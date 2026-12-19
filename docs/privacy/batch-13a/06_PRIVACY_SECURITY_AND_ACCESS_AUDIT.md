# Batch 13A — Privacy, Security and Marketplace Access Audit

**Baseline:** `main` at `576a1450c941ff73de03738b2dacbc2ecfa6283c`  
This is a source-and-test-structure review, not a penetration test. No production account, API, database or stored file was used.

## Access model summary

| Viewer | Source-level access established |
|---|---|
| Anonymous / unverified visitor | Public marketing pages, service taxonomy, eligible provider directory/profile and public reviews. Also the anonymous event feed described below. Cannot read customer account/profile endpoints or protected workspace APIs. |
| Customer | Own account/profile and own events; event lists/detail are customer-scoped. May discover published eligible agencies and receive relevant provider proposals. |
| Provider / manager | Own provider/profile and relevant matched opportunities; public fields from approved provider profiles. Opportunity response omits customer identity, exact venue and PIN. Some event data is disclosed to a matched provider. |
| Associated service provider / worker | Provider account model with kind-specific workflows; some relationship/assignment access is checked in service/API code. Public independent-provider and worker marketplaces remain disabled by release policy. |
| Staff / superuser | Staff-only administration API plus Django admin interfaces for users, events, profiles, verification and records. No separate support-only privilege tier was established in reviewed paths. |
| Platform support | No distinct support role/access workflow found. Do not promise that support personnel have restricted access until roles and operations are verified. |

## Material privacy/access findings

### HS-PRIV-01 — Anonymous event feed discloses detailed event requirements

`PublicEventFeedView` has `AllowAny` and selects submitted corporate-category events. Its serializer exposes event name/type, event category, city/state, date, guest count, requirement titles/descriptions and budget, with only the host label anonymized. There is no customer opt-in field or privacy approval check in the reviewed path. Exact street venue and customer identity are omitted, but the event brief and budget are not “private event requirements” when served on this anonymous endpoint.

**Classification:** **IMPLEMENTED AND VERIFIED** at source level; production reachability not runtime-tested.  
**Impact:** event plans, timing, budget and free text can reveal confidential corporate or personal information to any website visitor.  
**Required decision:** remove/restrict the feed or define explicit, informed publication and approved fields before claiming briefs are not publicly accessible.  
Evidence: `hiddenstage-backend/apps/events/views.py:435`, `hiddenstage-backend/apps/events/views.py:442`, `hiddenstage-backend/apps/events/serializers.py:169`, `hiddenstage-backend/apps/events/serializers.py:179`, `hiddenstage-backend/apps/events/serializers.py:193`.

### HS-PRIV-02 — Provider detail exposes manager team-member full names publicly

`ProviderDetailView` is public. It constructs `team_members_data` from active team-member account full names and includes it in the serialized response for all viewers. The non-owner response redacts contact/social URLs and reduces coverage to city/state, but does not clear `team_members`. The comment in the same code says team identities should not cross the public boundary, which conflicts with the response construction.

**Classification:** **IMPLEMENTED AND VERIFIED** at source level.  
**Impact:** disclosure of names of registered individuals associated with a manager profile without a relationship check or visible team-member consent.  
**Required decision:** confirm whether team identities are intended to be public; default privacy-safe behavior is to suppress them for non-owner/staff.  
Evidence: `hiddenstage-backend/apps/matching/views.py:249`, `hiddenstage-backend/apps/matching/views.py:304`, `hiddenstage-backend/apps/matching/views.py:305`, `hiddenstage-backend/apps/matching/views.py:343`, `hiddenstage-backend/apps/matching/views.py:352`.

### HS-PRIV-03 — Event attachment access is not time/status bounded

The attachment helper grants access if the actor is staff, the customer, or a provider with any quotation/commitment/worker assignment for the event. The related-object checks do not filter status and the helper does not test event withdrawal/completion. A prior quotation or assignment can therefore remain an access basis after that opportunity/relationship ends.

**Classification:** **IMPLEMENTED AND VERIFIED** at source level; no live access test performed.  
**Impact:** private event attachments may remain readable longer than the current commercial authorization.  
**Required remediation:** define access by active invitation/quote/commitment/assignment and event state; cover withdrawal, rejection, expiry, completion and account disablement with focused tests.  
Evidence: `hiddenstage-backend/apps/events/services.py:24`, `hiddenstage-backend/apps/events/services.py:35`, `hiddenstage-backend/apps/events/services.py:39`, `hiddenstage-backend/apps/events/services.py:43`, `hiddenstage-backend/apps/events/views.py:315`.

### HS-PRIV-04 — Public reviews disclose contextual identifiers by default

Reviews default to `PUBLIC`; anonymous review responses include comment, event name/date and an author display label derived from first name plus surname initial. This is less than full identity/contact data but can re-identify a person or corporate event through context. No per-review publication consent field was found.

**Classification:** **IMPLEMENTED AND VERIFIED** at source level.  
**Required decision:** confirm public-review terms and consent, whether names/event identifiers should be anonymized, and how a person can request suppression without destroying legitimate commercial evidence.  
Evidence: `hiddenstage-backend/apps/reviews/models.py:20`, `hiddenstage-backend/apps/reviews/models.py:45`, `hiddenstage-backend/apps/reviews/serializers.py:18`, `hiddenstage-backend/apps/reviews/views.py:58`.

### HS-PRIV-05 — Optional private-attachment storage needs provider-level verification

Event attachments are downloaded via an authenticated API and use `private, no-store`; however, Cloudinary’s optional storage path uploads without setting an authenticated/private resource mode and creates provider URLs. The S3 setting disables signed query strings, which is safe only when the bucket policy itself denies public reads. The exact production storage choice and bucket/resource policy are unknown.

**Classification:** **IMPLEMENTED BUT PRODUCTION UNVERIFIED** / **REQUIRES EXTERNAL VERIFICATION**.  
**Impact:** do not promise private attachments based solely on the API download route or source comments.  
Evidence: `hiddenstage-backend/apps/events/serializers.py:91`, `hiddenstage-backend/apps/events/views.py:315`, `hiddenstage-backend/config/settings.py:366`, `hiddenstage-backend/apps/core/storage.py:51`, `hiddenstage-backend/apps/core/storage.py:75`.

## Controls observed

- Authentication is session-based; the browser receives no access/refresh token. Session cookie is HttpOnly; CSRF cookie is readable for the SPA’s CSRF header.
- Password checking/storage uses Django’s authentication hash API; password validators include similarity, an eight-character minimum, common-password and numeric-password checks. Verification/reset tokens are single-use, time-bound, and database-hashed.
- `IsAuthenticated` is the API default; customer/provider/staff-specific permissions and owner-scoped querysets are used on core event/profile APIs. `get_owned_event` fails without revealing another customer’s event.
- Event attachment download streams through an authenticated API endpoint with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
- Media upload validators exist; event attachments are capped per event. Antivirus scanning is not independently shown as an active external service; scanner status/configuration needs runtime confirmation.
- Production settings enable HTTPS redirect, HSTS, Secure cookies, nosniff, same-origin referrer policy and frame denial when not in debug. These are configuration, not proof of deployed headers/TLS.
- CORS and CSRF trusted origins are configured through settings, credentialed requests are enabled, wildcard origins are refused when production debug is off, and authentication/password endpoints have DRF throttles. The default cache is process-local; effective production proxy/IP behavior and cross-worker throttling are not verified.
- Admin audit records track selected staff actions. Application logging is console-based; provider-side retention and PII redaction are not verified.

## Controls absent or unverified

- No application-level breach detection/alerting or incident-response workflow was established by the reviewed source and supporting launch/security documents.
- No Content-Security-Policy was found in the reviewed settings; prior hardening documentation also records CSP as outstanding.
- No account deletion/export, retention enforcement, breach response workflow, user privacy request register, consent/version history or data-subject self-service is implemented.
- No encryption-at-rest assertion can be supported from application code. Database, backups and object-store encryption must be confirmed with providers.
- No production TLS/header/cookie, object-storage round-trip, independent-account browser, PostgreSQL concurrency or live authorization test was run for this audit.
- No evidence supports a security certification, end-to-end encryption, universal confidentiality, guaranteed private object storage, or a completed breach-response plan.
- External production host logs may collect IP/device/request metadata; repository settings do not establish their retention or access.

## Previous security reports and sensitive artifact caveat

`docs/SECURITY_HARDENING_REPORT.md`, `AUDIT_REMEDIATION_REPORT.md` and `BUG_FIX_TRACKER.md` record owner-controlled credential-rotation and sensitive-artifact cleanup work as blocked. No credential value is reproduced here. A tracked `hiddenstage-backend/backup.sql` is present by filename; its content was not opened because this audit must not access personal records/secrets. Its provenance, contents and history exposure require an authorized owner-led review. Do not treat the presence of a path or a previous report as proof that no sensitive material remains.

## Marketplace visibility boundary

| Data | Public | Customer | Matching provider/manager | Staff |
|---|---|---|---|---|
| Approved provider profile | Curated fields, public portfolio and city/state coverage; team names currently leak as noted above | Same public profile | Same public profile plus relevant workflow access | Admin access |
| Customer profile/contact | Not intentionally serialized publicly | Own profile | Not exposed in the public directory/opportunity brief | Django admin/staff APIs |
| Submitted event | Anonymous event feed exposes a detailed partial brief | Full own event | Matched opportunities expose scoped brief; exact venue/PIN/customer identity omitted there | Event admin and staff APIs |
| Event attachments | Not intentionally served by the API anonymously | Own event, subject to event state | Any provider with a historical quotation/commitment/assignment currently passes the helper | Staff |
| Quotations/commitments | Not public | Own records | Relevant provider records, subject to API ownership checks | Staff |
| Reviews | Public review/comment/context by default | Own account may see own workflow | Public reviews plus provider reply | Moderation/admin |

See the release-blocker report for the minimum decision/remediation order. This audit performed no exploitation or destructive testing.
