# HiddenStage — Batch 03.1 Onboarding Closure Report

Date: 2026-12-06  
Scope: Batch 03.1 only. Batch 04 was not started.

## A. Gap assessment

Batch 03 added provider business serialization, verification gates, and the first
manager business-onboarding experience. The audit found that this did not close
corporate customer identity: `CustomerProfile` has location/profile presentation
fields only, `Business` is currently a generic/provider-facing identity, and
`BusinessRepresentative` is not linked to a customer organization. Events remain
owned by the account on `Event.customer`, which is the correct historical ownership
boundary to preserve.

The implementation in this batch closes the manager commercial-completeness gap:
new manager completion and verification now require a business identity, business
edits are ownership-derived and transactional, and edits to a verified business
return its profile to pending review. Customer organization closure remains
migration-blocked.

## B. Corporate organization architecture

No unapproved customer-organization migration was made. The existing `Business`
model can continue to represent a provider/agency business, but cannot safely be
reinterpreted as a corporate customer organization without an explicit type and
ownership relation. No JSON workaround or inferred email-domain membership was
introduced.

The proposed nullable/backward-compatible architecture is documented in
[`PROPOSED_CORPORATE_IDENTITY_MIGRATION.md`](./PROPOSED_CORPORATE_IDENTITY_MIGRATION.md).
It covers organization type, an explicit customer-org relation, approved corporate
fields, representative linkage, API/security constraints, Postgres indexes and
constraints, authoritative backfill only, and rollback. The migration is not
approved or applied.

## C. Representative architecture

`BusinessRepresentative` already provides a scoped representative relation for
the existing business/team model, but it is not a customer-organization
representative relation. Therefore the requested one-authorized-corporate-rep
customer model is migration-blocked. No team UI, domain membership, organization
merging, self-granting, or customer event reassignment was added.

Existing provider team permissions and account-owned event access remain intact.
Future multi-representative support is intentionally deferred until the customer
organization relation is approved.

## D. Customer field matrix

| Field | Current source | Batch 03.1 result |
|---|---|---|
| Full name | `User.full_name` | Implemented and verified as account-owned |
| Account email | `User.email` | Implemented and verified as account-owned |
| Mobile | `User.phone_number` | Available account data; no fake verification added |
| Company name | None on customer identity | Migration-blocked |
| Industry | None | Migration-blocked |
| Designation | None | Migration-blocked |
| Department | None | Migration-blocked |
| Operating city | Existing `CustomerProfile.city` | Implemented and verified for historical compatibility |
| Website | Provider-only field today | Customer field migration-blocked |
| Size | None | Optional, migration-blocked |
| Logo/photo | Existing account/profile media is not a corporate-org field | Optional, migration-blocked |
| Existing location | `CustomerProfile.pin_code/locality/city/state` | Preserved; existing location-only accounts remain usable |

Email-domain matching and mobile verification are not requirements of this
closure and were not fabricated.

## E. Manager business completeness

`ProviderProfile.is_complete()` now requires a non-empty owned `Business` for
managers. The profile serializer creates or updates the nested business without
accepting a client-supplied business id. The profile upsert is wrapped in an
atomic transaction and locks an existing profile before saving.

Verification submission rejects a manager without a business. Administrative
transition to `VERIFIED` also rejects a missing or blank business identity. A
business edit on an already verified manager resets the profile to `PENDING` and
clears its verification note/submission timestamp. Repeated saves reuse the
existing business and do not create duplicates. Historical `completed_at` values
are not cleared, so existing access is not revoked by this hardening.

## F. Role restrictions and onboarding

Public registration copy now presents the two corporate-facing paths: Corporate
customer and Event manager or agency. Fresh provider onboarding exposes the
Manager/agency path; existing profiles retain their previously available kinds for
compatibility. Associated providers remain a private, authorized network path and
are not publicly advertised, auto-activated, or exposed as public independent
bidders.

The full authorized private associated-provider onboarding lifecycle is not
invented in this batch; this is **partially implemented / intentionally deferred**.
Individual, worker, and talent marketplace activation remains out of scope.

## G. Verification and eligibility

The public directory/detail and matching eligibility paths continue to require
provider verification, and now also exclude managers without a non-empty business
identity. The same completed-provider gate applies to provider opportunities and
manager-city request eligibility. Pending, unverified, rejected, and restricted
providers cannot enter commercial discovery through these paths. Email/account
verification remains separate from agency/business verification.

Historical account ownership and previously completed profile timestamps remain;
this batch does not delete history or retroactively revoke event access. Search
used by private network association is not treated as public commercial discovery.

## H. Ownership, authorization, and concurrency

Business ownership is derived from the authenticated target user’s profile. The
nested business payload does not expose a writable id, and profile updates use the
profile’s existing business instance. Existing team permission checks remain in
place. Customers and unrelated users cannot attach or edit another user’s
business; representatives cannot self-grant customer authority.

The profile upsert uses `transaction.atomic()` plus `select_for_update()` for an
existing profile. The implementation is idempotent for repeated saves. SQLite
regression coverage passed; a PostgreSQL concurrency run remains outstanding.

## I. Visibility and authorization matrix

| Data | Owner/staff | Counterpart | Public |
|---|---|---|---|
| User name/email/phone | Account owner and authorized staff | No private account fields | None beyond approved serializer output |
| Customer location profile | Customer account and existing authorized event flows | Only where existing event authorization permits | None |
| Corporate customer fields | Not implemented until migration | Not available | Not available |
| Agency business identity | Owner and authorized manager team scope | Public business name only where serializer permits | Approved public business identity, not private contact |
| Business representative/scopes | Explicit authorized business users | No arbitrary access | Never public |
| Provider contact details | Owner/authorized staff | Preview-only surfaces | Blank unless a genuine verified channel exists |
| Verification documents | Authorized owner/admin media path | Never by default | Never |
| Verification status | Owner/admin workflow | Eligibility result only | Existing public status/eligibility behavior |
| Public portfolio | Owner controls public items | Public items only | Public items only |

## J. Migration status

The schema is insufficient for the requested customer organization and
representative model. [`PROPOSED_CORPORATE_IDENTITY_MIGRATION.md`](./PROPOSED_CORPORATE_IDENTITY_MIGRATION.md)
is the required migration proposal. No database migration, destructive backfill,
role rewrite, organization merge, or historical deletion was made. PostgreSQL
constraint/index verification is therefore still required after approval.

## K. Enquiry/contact readiness

The current public contact surface is explicitly preview-only (`Check form only`)
and does not persist or send an enquiry. Its displayed `.test` email and demo
hours are not a genuine verified contact channel and must not be treated as
production contact data. No fake endpoint or fabricated channel was added.

The functional intake specification still needs approval and implementation. It
should define corporate/partner identity, event or brief reference, message and
consent, persistence/audit ownership, rate limiting and abuse controls, admin
visibility, notification delivery/failure states, retention, and legal/privacy
handling. This is a release blocker for a real enquiry flow.

## L. Fixture audit

The shared provider fixture now attaches `Business(name="Test Studio")` by
default while leaving verification status explicit/unverified. Tests that need
individual or non-manager profiles remove the manager business payload or pass
`business=None`; tests that need commercial eligibility explicitly set verified
status. This keeps missing-business negative cases distinct from ordinary test
setup.

Audited fixture/test areas include `apps/core/testutils.py`, matching discovery
and verification tests, professional-type/profile-verification tests, and
quotation regression tests. Negative-path request warnings in the full run are
expected assertions, not suppressed stderr.

## M. Backend regression evidence

Exact command:

```text
python manage.py test --noinput
```

Working directory: `hiddenstage-backend`  
Database: Django in-memory SQLite test database (`file:memorydb_default`)  
Result: **Ran 273 tests in 506.028s; OK (skipped=3); exit code 0**  
Django system check: **no issues (0 silenced)**

The relevant final output is saved in
[`BATCH_03_1_BACKEND_REGRESSION_SUMMARY.txt`](./BATCH_03_1_BACKEND_REGRESSION_SUMMARY.txt).
The run emitted expected 400/403/404/409/410 warning logs from negative-path
tests. No failures or errors were present. PostgreSQL-specific execution was not
available locally.

## N. Frontend evidence

The final frontend check set is:

```text
npm run typecheck
npx vitest run --pool=threads --maxWorkers=1 --reporter=dot
npm run lint
npm run build
```

Final results: `tsc -b` exited 0; Vitest passed **12 test files / 61 tests** with
exit 0; `oxlint` exited 0 with existing warning output; and the production build
exited 0. The build retained the existing warning that the main minified chunk is
about 522 kB. No dashboard or agency-discovery surface was started.

## O. Browser/runtime validation

Using a fresh Vite server on `http://127.0.0.1:5174`, the contact route rendered
the preview-only heading, fields, and `Check form only` action. The registration
route rendered the two corporate-facing account labels. The browser also emitted
backend 503s for unavailable local API/release calls; this prevented a complete
authenticated onboarding journey.

The browser pass was not sufficient to claim full mobile/keyboard/safe-area
coverage or backend-backed form submission. Width geometry was affected by the
integrated browser’s viewport behavior, so the exact 320/390/768/1024/1440
overflow claim remains unverified. This limitation is recorded rather than
presented as a clean responsive sign-off.

## P. Files changed for this batch

Primary Batch 03.1 implementation/evidence files:

- `hiddenstage-backend/apps/profiles/models.py`
- `hiddenstage-backend/apps/profiles/serializers.py`
- `hiddenstage-backend/apps/profiles/views.py`
- `hiddenstage-backend/apps/profiles/test_professional_types.py`
- `hiddenstage-backend/apps/profiles/test_verification_submission.py`
- `hiddenstage-backend/apps/core/testutils.py`
- `hiddenstage-backend/apps/administration/services.py`
- `hiddenstage-backend/apps/matching/services.py`
- `hiddenstage-backend/apps/matching/views.py`
- `hiddenstage-frontend/src/features/auth/AuthPages.tsx`
- `hiddenstage-frontend/src/features/onboarding/ProviderOnboardingPage.tsx`
- `docs/PROPOSED_CORPORATE_IDENTITY_MIGRATION.md`
- `docs/BATCH_03_1_BACKEND_REGRESSION_SUMMARY.txt`

The repository also contains unrelated dirty changes from earlier approved
batches; they were preserved and not reset.

## Q. Blockers and requirement classification

| Requirement | Classification |
|---|---|
| Corporate customer organization schema | Migration-blocked |
| One authorized corporate representative | Migration-blocked |
| Customer corporate field matrix | Partially implemented; migration-blocked for missing fields |
| Existing location-only compatibility | Implemented and verified |
| Manager business identity required for new completion | Implemented and verified |
| Manager verification/business edit re-review | Implemented and verified |
| Ownership-derived business updates | Implemented and verified on SQLite regression suite |
| Public corporate role framing | Partially implemented and verified in UI |
| Private associated-provider lifecycle | Intentionally deferred / partially implemented |
| Public worker/talent/individual discovery | Implemented as restricted by current public path |
| Pending/unverified/rejected commercial gating | Implemented and verified by backend suite |
| Verification document privacy | Existing path preserved; targeted PostgreSQL/media deployment audit remains unverified |
| Public contact/enquiry intake | Policy-blocked / intentionally deferred; current UI is preview-only |
| PostgreSQL concurrency/constraint validation | Unverified; environment blocker |
| Dashboard/agency discovery/Batch 04 | Intentionally deferred |

## R. Batch 04 verdict

Batch 03.1 implementation is ready for review with explicit limitations, but it
does not claim full onboarding closure: customer organization/representative
schema and functional enquiry intake require approval and implementation, and
PostgreSQL/browser validation remain outstanding. **Batch 04 must not begin until
the user approves this report and the remaining migration/policy decisions.**
