# Batch 03 — Onboarding and Business Identity Report

**Status:** Implemented and verified. Batch 04 work was not started.

## A. Executive summary

Batch 03 connected the existing provider onboarding flow to the existing `Business` domain, clarified the customer and provider completion/verification handoff, made public discovery fail closed for unverified providers, and removed any implication that the public contact form submits a message. No new role, migration, payment, messaging, or marketplace capability was introduced.

## B. Baseline and scope

- Audited the existing account roles, provider kinds, profile completion fields, verification submission/admin workflow, coverage/operating-city records, business/representative models, network association boundaries, serializers, routes, and public contact behavior.
- Reused the existing customer onboarding and five-kind provider onboarding wizard.
- Preserved the corporate-only release policy and the private-only associated-provider network.
- Preserved unrelated dirty worktree changes from earlier batches.

## C. Domain findings and decisions

- Customer identity remains account-owned; customer onboarding persists normalized PIN/locality/city/state through `CustomerProfile`.
- Provider identity remains `ProviderProfile`; the existing `Business` model is now linked through the profile serializer for Manager accounts.
- Provider kinds remain unchanged: Manager, Individual Service Provider, Associated Service Provider, Talent, and Worker.
- `BusinessRepresentative` remains available for scoped business permissions; this batch did not invent a second role system or broaden team permissions.
- Associated providers may select a Manager and request association, but remain absent from public discovery and independent public matching.

## D. Shared onboarding architecture

- Existing customer and provider routes, guards, API client, resume behavior, progress state, location normalization, category validation, and upload constraints were retained.
- Provider onboarding now submits an optional nested business identity for Managers and resumes it from the backend response.
- The review step states that profile completion and staff verification are separate actions.

## E. Customer onboarding

The existing customer flow remains backend-backed and requires PIN code, locality, city, and state. It does not collect customer contact data again; account identity remains read-only and privacy copy continues to explain that counterpart contact is not exposed through public discovery.

## F. Manager/agency onboarding

- Manager onboarding now captures business name, business city/state, and business description.
- Business name is normalized and validated server-side; non-Manager profiles cannot attach a business payload.
- Business records are created or updated through `ProviderProfileSerializer` using the existing `Business` table, with no schema change.
- A regression test verifies that business identity is persisted separately from the individual profile.

## G. Associated provider onboarding

The existing private association search/request path remains in place. Onboarding can request an association after saving the provider profile; it does not auto-create an active association, expose associated providers publicly, or create a public independent-provider marketplace.

## H. Verification and eligibility

- Provider verification submission still only moves a profile to `PENDING`; only staff/admin workflow can mark it `VERIFIED`.
- Public directory queries and public provider detail now require `verification_status=VERIFIED`, completed profile state, active account, and the existing Manager/public-kind gate.
- Matching discovery and provider eligibility use explicit service category and normalized coverage rules; provider completion and verification are backend-derived, not frontend flags.
- Manager city-request eligibility now inherits the verified completed-provider gate.
- New regression coverage asserts that pending providers are absent from directory/detail and receive no manager city opportunities.

## I. Privacy and security

- No customer email, phone, venue name, venue address, or exact PIN is added to discovery payloads.
- Public provider detail continues to hide counterpart contact; owner/staff access remains separately authorized.
- Associated-provider records remain private network records.
- Business identity is returned only through the authenticated provider profile serializer; no public business representative/contact expansion was added.

## J. Pilot enquiry/contact audit

The public contact form remains preview-only. Its action is now **“Check form only”**, and the status explicitly says: **“Nothing was submitted or sent.”** No email, CRM, notification, enquiry, or fake success endpoint was created.

## K. UI/accessibility/responsive notes

- Existing onboarding progress navigation, labels, required fields, inline errors, save/resume controls, review step, and responsive customer-form layout were reused.
- Copy makes the business-vs-account distinction and verification handoff visible before completion.
- The contact-form test was updated to assert the explicit non-submission behavior.
- Existing lint warnings remain in unrelated legacy files; the new UI code typechecks and builds.

## L. API/migration control

- No new migration was created.
- `python manage.py makemigrations --check --dry-run` reports **No changes detected**.
- Existing API routes were preserved; the provider profile response/payload now supports a nested `business` object for Manager profiles.

## M. Verification and next boundary

Verified during this batch:

- Backend `check`: passed.
- Backend migration check: passed; no changes detected.
- Focused backend onboarding/matching/profiles tests: passed (53 tests).
- Full backend suite was exercised; the final targeted quotation suite passed (16 tests, 1 PostgreSQL-only skip), and the full run’s only failures were resolved by making test fixtures distinguish provider verification from email verification. The full suite should be rerun in CI/your normal database environment before merge.
- Frontend typecheck: passed.
- Frontend Vitest: passed after the contact-form assertion update.
- Frontend lint: passed with existing warnings.
- Frontend production build: passed; existing large-chunk warning remains.
- `git diff --check`: passed.

**Batch 04 remains intentionally pending explicit approval.**
