# HiddenStage — Batch 03.2 Corporate Identity Implementation Report

Date: 2026-12-06  
Batch 03.2 only. Batch 04 was not started.

## A. Architecture

The before/after relationship and model field details are documented in [`CORPORATE_IDENTITY_SCHEMA.md`](./CORPORATE_IDENTITY_SCHEMA.md). The existing `Business` family is extended rather than duplicated. `BusinessRepresentative` remains the representative relation, with designation/department added and its existing future-compatible membership constraints preserved.

The authenticated customer account is the authoritative actor. Creation locks the stable `User` row, creates the organization and primary representative in one transaction, then links the `CustomerProfile`. `Event.customer` is unchanged. Historical events, quotations, commitments, and account access are not shared or reassigned.

## B. Migration

Migration `profiles.0011_corporate_identity` is additive. It adds organization classification (`CUSTOMER_ORGANIZATION`, `EVENT_AGENCY`, `UNCLASSIFIED`), optional corporate fields, customer-profile linkage, representative metadata, and an organization-type/activity index. Existing businesses receive `UNCLASSIFIED` through the schema default; no authoritative historical classification was fabricated.

Detailed isolated migration evidence is in [`BATCH_03_2_MIGRATION_VALIDATION_REPORT.md`](./BATCH_03_2_MIGRATION_VALIDATION_REPORT.md).

## C. APIs

The existing `PUT/PATCH /api/v1/me/customer-profile/` endpoint now supports:

- account-owned read-only `full_name`, `email`, and `phone`;
- `organization` input/output with name, industry, optional website/size/description, and operating location;
- `authorized_representative` output and `representative` designation/department input;
- `completion_state` with location, corporate, email-verification, and commercial eligibility flags;
- `missing_required_fields` for safe resume and transition.

`PATCH` supports incomplete backend-confirmed drafts. A complete `PUT` validates full name, account email, mobile, company name, industry, designation, department, and operating location. Account contact fields are not writable in the customer profile serializer. Website is URL-validated; PIN is normalized and validated. Organization ids, organization type, ownership, representative role, and scope values are not client-writable.

The view locks the authenticated `User` row before first-write creation and locks an existing `CustomerProfile`/`Business`. Existing profile ownership is checked by the authenticated relation. A second active primary representative is rejected without changing the existing organization.

## D. Onboarding

`hiddenstage-frontend/src/features/onboarding/OnboardingPage.tsx` implements four backend-backed steps:

1. Company: name, industry, optional website/size/description.
2. Representative: prefilled account identity plus designation and department.
3. Location: PIN, locality, city, and state.
4. Review: organization, representative, location, privacy and commercial-policy explanation before final completion.

Each section can save through the existing profile API and resume from backend data. Failed saves retain form state and display API validation feedback. No sensitive data is stored in localStorage. Existing location-only profiles remain readable and report `corporate_complete: false` without automatic organization assignment.

Manager onboarding remains on its existing path. Agency businesses are classified as `EVENT_AGENCY` when created/updated through the manager profile flow; customer organization type cannot be changed through that serializer. Batch 03.1 verification and re-review protections remain intact.

## E. Security

| Data | Customer owner | Manager counterpart | Public |
|---|---|---|---|
| Account name/email/mobile | Own account | Not exposed | Not exposed |
| Corporate organization | Own linked organization | Not exposed by customer profile | Not exposed |
| Representative designation/department | Own authorized rep | Not exposed | Not exposed |
| Agency business name | Authorized agency users | Existing public allowlist | Approved public serializer only |
| Representative scopes | Existing authorized workflow | No self-grant | Never |
| Event history | Existing account owner | Existing event authorization only | Never |
| Verification documents | Existing private media rules | Not by default | Never |

No new account roles, auth system, domain membership, organization merging, counterpart contact disclosure, or public individual-provider activation was introduced. Logo upload remains unsupported in this customer flow rather than accepting arbitrary private media URLs.

The public contact page now says that support hours and public email are not configured in the preview; it retains its non-submitting validation-only form.

## F. Validation

Backend:

- `python manage.py check`: exit 0, no issues.
- `python manage.py makemigrations --check --dry-run`: exit 0, no changes.
- isolated in-memory SQLite migration: exit 0.
- corporate identity tests: **6 passed, 0 skipped, exit 0**.
- full backend: **279 tests run, 276 passed, 3 skipped, 0 failures/errors, exit 0**.

Frontend final results: `npm run typecheck` exit 0; Vitest **12 files / 61 tests passed, exit 0**; `npm run lint` exit 0 with existing warnings; and `npm run build` exit 0 with the existing large-chunk warning.

PostgreSQL migration, rollback, and concurrency validation remain unverified: the local environment did not provide an authorized isolated PostgreSQL service, and production Neon access was explicitly prohibited.

Browser validation used an isolated SQLite runtime and a temporary test account. The new onboarding rendered all four steps, but the first mutating save remained blocked by Django’s local CSRF origin check from the integrated browser, despite adding explicit 5174 origins to local defaults and the ignored local `.env`. Save/resume and final completion are therefore unverified in-browser; no bypass or permissive production setting was added.

## G. Handoff

Primary files created or modified:

- `hiddenstage-backend/apps/profiles/models.py`
- `hiddenstage-backend/apps/profiles/migrations/0011_corporate_identity.py`
- `hiddenstage-backend/apps/profiles/serializers.py`
- `hiddenstage-backend/apps/profiles/views.py`
- `hiddenstage-backend/apps/profiles/test_corporate_identity.py`
- `hiddenstage-frontend/src/shared/api/backend/types.ts`
- `hiddenstage-frontend/src/shared/api/backend/profiles.ts`
- `hiddenstage-frontend/src/features/onboarding/OnboardingPage.tsx`
- `hiddenstage-frontend/src/features/customer/customer.css`
- `hiddenstage-frontend/src/features/public/PublicPages.tsx`
- `docs/CORPORATE_IDENTITY_SCHEMA.md`
- `docs/BATCH_03_2_MIGRATION_VALIDATION_REPORT.md`

Remaining technical blockers: authorized isolated PostgreSQL execution, PostgreSQL concurrency evidence, authenticated browser runtime evidence, and production media-upload integration for an optional company logo.

Remaining commercial blockers: approval of functional enquiry intake/privacy and release-policy activation. Corporate profile completion does not activate disabled commercial features.

**Batch 04 readiness: not approved to begin.** Stop here for explicit review of the implementation and reports.
