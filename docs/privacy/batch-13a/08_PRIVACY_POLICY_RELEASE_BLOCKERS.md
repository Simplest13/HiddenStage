# Batch 13A — Privacy Policy Release Blockers

**Priority order** is based on whether the matter prevents accurate drafting or responsible publication, not on legal conclusions. This register does not implement remediation.

## Policy-drafting blockers

| ID | Blocker | Evidence / owner decision |
|---|---|---|
| PB-01 | Public event-feed disclosure conflicts with the approved confidentiality description. | Anonymous `AllowAny` endpoint returns submitted event requirement detail and budgets. Decide whether the feed is public, change its audience/fields, and document consent. `hiddenstage-backend/apps/events/views.py:435`. |
| PB-02 | Public provider-detail payload includes active team-member full names. | Confirm intended visibility and obtain a supportable publication basis; default privacy-safe output should omit names for non-owner/staff. `hiddenstage-backend/apps/matching/views.py:304`. |
| PB-03 | Public review display includes comment, event name/date and partial author name by default. | Confirm user notice/consent, anonymisation and suppression policy. `hiddenstage-backend/apps/reviews/models.py:45`, `hiddenstage-backend/apps/reviews/serializers.py:18`. |
| PB-04 | Actual production providers, regions and data agreements are unknown. | Owner/ops must verify database, backend, frontend host, media, email, cache, CDN and any injected scripts; collect DPA/subprocessor/retention evidence. |
| PB-05 | Legal operator/contact and policy ownership remain unsettled. | Company incorporation is pending; confirm who is the data fiduciary/controller/operator, privacy/grievance representative, legal identity and approved public correspondence details. Only Bengaluru, Karnataka, India is approved as interim public location; no residential address may be published. |
| PB-06 | Current policy routes are placeholders and current privacy contact is not operational. | `/privacy` and `/terms` render draft-only content. Contact form sends nothing; approved privacy email is not wired as a public mechanism. |

## Technical implementation blockers

| ID | Blocker | Evidence / minimum action |
|---|---|---|
| TB-01 | No account export, deletion, erasure or anonymisation workflow. | Add a rights-request process with verification, dependency review, audit evidence and exceptions. |
| TB-02 | No general retention schedule or automated expiry, so the proposed 12-month cap cannot be enforced. | Define category-specific schedules and legal holds, then add enforcement and backup/media lifecycle proof. |
| TB-03 | Adult-only commitment is not enforced. | No age field or age declaration found. Confirm whether an age gate is needed and implement approved minimum control. |
| TB-04 | Event attachment authorization does not check current event/relationship status. | Existing quote/commitment/assignment existence can continue to grant download access. Add lifecycle checks and regression coverage. |
| TB-05 | Optional media provider privacy is not established for sensitive attachments. | Verify Cloudinary resource mode and S3 bucket policy; ensure direct storage URLs cannot bypass attachment authorization. |
| TB-06 | Portfolio/item/event cascade deletion does not establish removal of stored objects. | Add and verify media deletion lifecycle; confirm remote-object and backup expiry. |
| TB-07 | No cookie preference/consent interface exists. | No tracking currently found in source; if any non-essential cookies/SDKs are enabled, add gating and withdrawal. |
| TB-08 | Android permission declarations are not evidenced as runtime-used. | Remove unnecessary camera/media/push declarations or implement and verify the feature and disclose it accurately. |

## Production-verification blockers

- Confirm actual deployed host, API base URL, mobile remote URL, effective cookie attributes, HTTPS/TLS, security headers and loaded scripts.
- Confirm actual database/media/email/cache providers, regions, encryption at rest, backup retention, log access/retention, and delete behavior.
- Confirm whether app-store binaries are released, their merged permissions and SDK inventory, actual push/camera use, and Play Console declarations.
- Confirm whether a production event-feed route, public reviews, team identity fields, or data exports differ from this worktree.
- Confirm provider-level deletion for CDN/cache copies, object versions and email logs.

No production systems were accessed during this audit; these are all **REQUIRES EXTERNAL VERIFICATION**.

## Legal and contractual blockers

- Legal counsel must verify applicable Indian IT Act/SPDI Rules, DPDP Act, applicable Rules, commencement/transition timelines, grievance duties, breach response and rights processes as of publication.
- Confirm data-processing terms, subprocessors, location/cross-border transfer basis, backups and deletion commitments for every actual service provider.
- Confirm Google Play Privacy Policy, Data Safety and account deletion requirements against current Play Console rules and shipped binary.
- Approve legal identity, notice contents, lawful purposes/bases, event/marketplace sharing, public reviews, public event-feed consent, age handling and commercial-record retention.
- No repository finding establishes legal compliance.

## Founder decisions

1. Confirm the account age policy and how to handle incidental child/third-party data in event uploads.
2. Confirm whether provider team-member names and customer reviews/event context are public.
3. Approve an audience/field policy for public event briefs and budgets.
4. Name the privacy/grievance representative and establish the approved `hiddenstagehelp@gmail.com` intake process.
5. Confirm the legal operator entity and approved business correspondence details. Do not substitute any residential address.
6. Confirm retention exceptions for quotes, commitments, invoice/payment records, safety reports and immutable audit data.

## Required legal and regulatory readiness matrix

This is a technical evidence checklist, not a legal opinion. Current statutory text, applicability, commencement and deadlines were not independently checked against official sources for this audit.

| Requirement area | Repository evidence | Technical readiness | External decision / verification |
|---|---|---|---|
| Information Technology Act, 2000 and applicable SPDI Rules, 2011 | Passwords and commercial/procurement information are handled; no dedicated privacy/security policy, breach process or general retention schedule was evidenced. | **PARTIAL / NOT ESTABLISHED** | Counsel must determine applicability to the actual operator/data, required security practices, notices, collection/consent and retention duties. |
| Digital Personal Data Protection Act, 2023 and applicable DPDP Rules | Account, contact, location, user-content and commercial information are processed; user rights and grievance mechanisms are incomplete; processors/regions are unknown. | **NOT READY** | Verify Rules text, commencement and transitional timelines in force on publication date; assess data-fiduciary obligations, notices, consent/legitimate uses, rights, erasure, grievance and breach duties with counsel. |
| Privacy notice and purpose/recipient disclosure | Public `/privacy` is a draft placeholder; actual processor list, public event-feed disclosure and data sharing remain unresolved. | **NOT READY** | Approve operator identity, purposes, categories, recipients, retention, rights and contact details; publish a versioned notice linked from registration and website. |
| Access, correction, erasure and grievance | Correction exists for selected profile/settings fields; no account-wide export/deletion or request/grievance workflow was found. | **PARTIAL / NOT READY** | Counsel to map statutory rights and response timelines; implement a verifiable manual/technical process and records. |
| Data-breach response | No application breach-detection/alerting or operational incident-response procedure was established in reviewed evidence. | **NOT READY** | Counsel/ops must verify notification duties, escalation, regulator/user channels, evidence preservation and contact ownership. |
| Third-party processing and cross-border transfer | Repository references to Vercel and Neon, plus candidate backend hosting, optional media storage, email and potential host logs, require actual configuration verification. DPAs and regions are unknown. | **NOT READY** | Confirm actual providers, subprocessors, region, contract, retention, transfer basis and deletion terms. |
| Google Play Privacy Policy and Data Safety | Android project exists with declared camera/media/notification permissions; native runtime use, app binary, production providers and exact Data Safety answers are not verified. | **NOT READY** | Verify current Google Play rules and Console declarations against the shipped binary, production flows and providers. |
| Google Play account deletion | No in-app/web account deletion flow was found. | **NOT READY** | Independently verify the current Play policy and implement required in-app and web deletion paths and disclosures before release. |
| Other potentially relevant marketplace / consumer / e-commerce obligations | Procurement, provider listings, public reviews and simulated invoice/payment records exist; company incorporation and legal terms are pending. | **REQUIRES LEGAL REVIEW** | Counsel should assess actual Phase 1 model and applicability of consumer/e-commerce, intermediary, contract, tax/accounting and sector rules; do not infer applicability from code alone. |

## Website and legal-route readiness

| Required route | Source route/status | Public access / placement | Readiness |
|---|---|---|---|
| `/privacy-policy` | Not found. Existing route is `/privacy`, with draft placeholder content. | `/privacy` is routed through public pages, linked in footer and registration. The requested canonical route is absent. | **NOT READY** |
| `/cookie-policy` | Not found. No cookie-specific page. | No cookie-policy footer/registration link found. | **NOT READY** |
| `/data-request` | Not found. | No public request form or processing route. | **NOT READY** |
| `/data-deletion` | Not found. | No public deletion route; no account-erasure API. | **NOT READY** |
| `/terms-and-conditions` | Not found. Existing route is `/terms`, with draft placeholder content. | `/terms` is public and linked in footer and registration. | **NOT READY** |
| `/grievance` | Not found. | Contact page is public but explicitly does not submit; no grievance email/process is configured there. | **NOT READY** |

Public routes are rendered through the responsive React public shell, but actual mobile/desktop production rendering and deployed accessibility were not tested. Source evidence: `hiddenstage-frontend/src/app/routes/routePaths.ts:20`, `hiddenstage-frontend/src/app/routes/routePaths.ts:21`, `hiddenstage-frontend/src/layouts/PublicLayout.tsx:131`, `hiddenstage-frontend/src/features/public/PublicPages.tsx:138`, `hiddenstage-frontend/src/features/public/PublicPages.tsx:197`.

## Non-blocking future improvements

- Add a privacy dashboard, automated export, configurable consent history, policy version notices, centralized retention controls and security monitoring after the Phase 1 rights process and legal policy are established.
- Consider granular support roles, broader privacy audit logs and automated processor inventory; do not delay an accurate Phase 1 policy for enterprise tooling that counsel does not require.

## Publication gate

Do not publish the current `/privacy` or `/terms` placeholders as final policy pages. The privacy policy author must use the drafting brief, but should not imply that the unresolved source-level exposure, production configuration or retention items are already fixed.
