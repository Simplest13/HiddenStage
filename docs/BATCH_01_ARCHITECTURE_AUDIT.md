# HiddenStage Batch 01 — Architecture Audit and Foundation Assessment

**Audit date:** 2026-12-05  
**Scope:** `hiddenstage-backend`, `hiddenstage-frontend`, Capacitor Android/iOS shells  
**Mode:** Read-only audit; no schema, API, permission, or production changes made.

This file consolidates the ten requested Batch 1 architecture outputs using the
repository's existing Markdown documentation convention.

## Executive status

The repository is a Django modular monolith with a React/Vite web application
wrapped by Capacitor for Android and iOS. The procurement core is substantially
implemented: customer events and requirements, provider discovery and matching,
event invitations, quotations with immutable revisions, partial/full commercial
commitments, notifications, and a network/chat surface all exist.

The main blockers against the finalized specification are architectural rather
than missing CRUD screens:

1. There is no backend-authoritative market/release configuration or event-market
   model. `Event.event_type` is free text and `ServiceCategory` is the only
   normalized public taxonomy.
2. Customer-manager connections are immediately created as active records and
   conversations are created immediately. The required pending/accept/decline/
   withdraw/disconnect/block lifecycle and one-message pre-acceptance rule do not
   exist for this relationship.
3. The provider-facing connection serializer returns customer email and phone in
   `customer_details`, which conflicts with the approved contact privacy rule.
4. Provider kinds include individual, talent, and worker identities even though
   those marketplaces are deferred. The current release has substantial worker
   network/assignment functionality.
5. Simulated invoice/payment endpoints exist although automated payments are
   disabled in the approved procurement release.
6. No purchase-order model exists; `Commitment` and `Invoice` are the nearest
   commercial records.

## 1. Current architecture audit

### Backend

| Area | Evidence | Status |
|---|---|---|
| Authentication | `apps/accounts/models.py`, `backends.py`, `views.py`; email login, server sessions, CSRF, verification/reset tokens | Fully implemented |
| Roles | `accounts.User.role` has `CUSTOMER` and `PROVIDER`; provider specialization is `ProviderProfile.kind` | Implemented but inconsistent with approved role vocabulary; do not rename without migration review |
| Customer profile | `profiles.CustomerProfile` one-to-one with User | Fully implemented |
| Business identity | `profiles.Business` and `BusinessRepresentative` with scoped representative roles | Partially implemented; useful organization precursor, not a general Organization model |
| Provider profile | `profiles.ProviderProfile`, services, coverage, operating cities, portfolio/team, verification | Fully implemented for current marketplace |
| Events | `events.Event` with DRAFT/SUBMITTED/WITHDRAWN/CLOSED lifecycle | Fully implemented, but no normalized market field |
| Requested service lines | `events.ServiceRequirement`, multiple per event, stable UUIDs, category, budget, custom review | Fully implemented |
| Matching/discovery | `matching` public directory, provider matching, opportunity feed | Fully implemented for current taxonomy; market eligibility is absent |
| Manager invitations | `invitations.Invitation`, event/provider and optional requirement scope, status constraints | Fully implemented |
| Quotations | `quotations.Quotation`, `QuotationRevision`, `QuotationItem`; line/package item kinds | Fully implemented |
| Revision immutability | application checks plus PostgreSQL trigger migration `quotations.0002_immutability_triggers` | Fully implemented; PostgreSQL-specific enforcement needs SQLite test caveat |
| Award/commitment | `commitments.Commitment`, `CommitmentLine`, global one-to-one `revision_item`, transactional acceptance | Fully implemented for full and line/package selection |
| Purchase order | No `PurchaseOrder` model or endpoint found | Missing |
| Notifications | `accounts.Notification` and notification endpoints/event bus | Partially implemented; payload privacy needs endpoint-by-endpoint review |
| Activity/audit | `administration.AdminAuditLog` and `CommitmentAudit` | Partially implemented; no general domain activity log |
| Connections/messaging | `network.CustomerConnection`, `Conversation`, `ChatMessage`, SSE | Implemented but inconsistent with required gated connection workflow; requires security correction |
| Provider network | `NetworkInvitation`, `NetworkAssociation`, `WorkerAssignment` | Implemented, but mostly worker/execution functionality deferred by the approved release |
| Files | Authorized event attachment downloads and private media configuration | Partially implemented; debug static media route and portfolio/public media require continued review |

### Frontend/mobile

The web app is `hiddenstage-frontend` (React 19, TypeScript, Vite, React Router,
TanStack Query, Capacitor). It includes customer, provider, admin, event,
quotation, commitment, network, notification, payment, and theme-preview routes.
There is no separate React Native project in the active root; mobile delivery is
the Capacitor Android/iOS shell in `hiddenstage-frontend/android` and
`hiddenstage-frontend/ios`.

The frontend contains theme concepts and a theme lab (`features/public/
ThemePreviewPage.tsx`, `theme-concepts.css`) but no shared typed release
configuration consumed from the backend. Frontend route/visibility flags cannot
be treated as commercial authorization.

### Deployment/configuration

`config/settings.py` is environment-driven, PostgreSQL-first, session/CSRF based,
and has private media storage options. No market-release configuration, typed
feature registry, or market-service eligibility settings were found.

## 2. Feature inventory and gap analysis

| Capability | Existing component | Required Batch 1 disposition |
|---|---|---|
| Corporate-only commercial market | None; `Event.event_type` is text | Missing; introduce minimal backend policy/config first, schema only after approval |
| Future market taxonomy | None | Missing; keep internal-only until release model is approved |
| Corporate sub-vibes | Theme lab concepts only; no backend authority | Missing as commercial configuration |
| Agency discovery | `matching.views` and public directory endpoints | Fully implemented, but must filter to approved market/provider kinds |
| Controlled matching | `matching.services` and opportunity endpoints | Fully implemented for current domain; market eligibility absent |
| Customer-manager connection request | `CustomerNetworkConnectView` | Implemented but wrong lifecycle; security correction required |
| Introductory-message limit | None | Missing |
| Connection block/report/decline/withdraw | No customer-manager state model or endpoint | Missing |
| Event-specific clarification isolation | `Conversation.event` nullable, but creation does not enforce event scope/connection state | Partial; requires design and tests |
| Private manager provider network | Network associations exist for manager/worker | Partial; manager-to-associated-provider privacy should be explicitly scoped and tested |
| Full-event award | Acceptance without selected lines can be supported by service layer selection semantics | Implemented/verify exact API contract |
| Service-line award | `AcceptanceRequestSerializer` and `CommitmentLine` | Fully implemented |
| Duplicate award prevention | `CommitmentLine.revision_item` one-to-one plus transaction locks | Fully implemented |
| PO record | None | Missing; decision required before schema work |
| Event completion acknowledgement/issue resolution | `delivery_confirmed_at` and completion/review flow exist | Partial; issue-resolution workflow absent |
| Automated payments | Simulated payment/invoice endpoints exist | Conflicts with approved release; disable/re-scope after approval |

## 3. Finalized domain model mapping

| Logical entity | Existing model | Mapping decision |
|---|---|---|
| User | `accounts.User` | Reuse; preserve `CUSTOMER`/`PROVIDER` identifiers |
| Organization | `profiles.Business` | Reuse as current business identity; consider rename only in a separate approved migration |
| Organization membership | `profiles.BusinessRepresentative` | Reuse as future-compatible membership precursor; one active primary constraint exists |
| Business profile | `profiles.ProviderProfile`, `CustomerProfile`, `Business` | Reuse; avoid duplicate profile tables |
| Event market | None | New logical concept required; first evaluate config-only policy versus schema field |
| Event category | `Event.event_type` | Current free text is insufficiently normalized; do not silently overload it |
| Service category | `profiles.ServiceCategory` | Reuse |
| Market-service eligibility | None | Missing; can initially be typed config, later normalized if admin editing is required |
| Requirement template | None | Missing; not needed for the first safe foundation change |
| Event request | `events.Event` | Reuse |
| Requested service line | `events.ServiceRequirement` | Reuse |
| Manager engagement/invitation | `invitations.Invitation` | Reuse; independent of social connection |
| Customer-manager connection | `network.CustomerConnection` | Existing table needs lifecycle fields or a separate approved compatibility extension |
| Conversation | `network.Conversation` | Reuse; add authorization semantics before expanding workflow |
| Message | `network.ChatMessage` | Reuse; attachment/contact-sharing policy required |
| Provider relationship | `network.NetworkInvitation`/`NetworkAssociation` | Reuse only for private manager/provider network; worker execution scope is deferred |
| Quotation | `quotations.Quotation` | Reuse |
| Quotation revision | `quotations.QuotationRevision` | Reuse |
| Quotation line | `quotations.QuotationItem` | Reuse; current name differs from requested logical name |
| Quotation acceptance | No separate model; service creates `Commitment` and `CommitmentAudit` | Reuse existing commercial outcome; no duplicate acceptance table unless audit finds a missing requirement |
| Service-line commitment | `commitments.CommitmentLine` | Reuse |
| Commercial/PO record | `Commitment`, `Invoice` | No PO entity; requires business decision before migration |
| Notification | `accounts.Notification` | Reuse |
| Activity log | `AdminAuditLog`, `CommitmentAudit` | Partial; general log missing |

## 4. Proposed ERD (logical, compatible with current models)

```mermaid
erDiagram
    USER ||--o| CUSTOMER_PROFILE : has
    USER ||--o| PROVIDER_PROFILE : has
    BUSINESS ||--o{ BUSINESS_REPRESENTATIVE : has
    USER ||--o{ BUSINESS_REPRESENTATIVE : represents
    USER ||--o{ EVENT : owns
    EVENT ||--o{ SERVICE_REQUIREMENT : contains
    SERVICE_CATEGORY ||--o{ SERVICE_REQUIREMENT : classifies
    EVENT ||--o{ INVITATION : receives
    PROVIDER ||--o{ INVITATION : receives
    EVENT ||--o{ QUOTATION : receives
    PROVIDER ||--o{ QUOTATION : submits
    QUOTATION ||--o{ QUOTATION_REVISION : versions
    QUOTATION_REVISION ||--o{ QUOTATION_ITEM : contains
    SERVICE_REQUIREMENT ||--o{ QUOTATION_ITEM : prices
    QUOTATION ||--o| COMMITMENT : accepted_as
    COMMITMENT ||--o{ COMMITMENT_LINE : awards
    QUOTATION_ITEM ||--o| COMMITMENT_LINE : can_be_awarded_once
    USER ||--o{ CUSTOMER_CONNECTION : customer
    USER ||--o{ CUSTOMER_CONNECTION : manager
    CUSTOMER_CONNECTION ||--o{ CONVERSATION : gates
    CONVERSATION ||--o{ MESSAGE : contains
    EVENT ||--o{ CONVERSATION : scopes
```

The diagram intentionally omits a new `Market` table and `PurchaseOrder` table:
both are decisions requiring approval because they change the schema and public
API contract.

## 5. Role and object permission matrix

| Object | Customer | Manager/provider | Associated provider/worker | Staff |
|---|---|---|---|---|
| Own profile | Read/write own permitted fields | Read/write own permitted fields | Read/write own permitted fields | Operational support |
| Public provider profile | Approved public allowlist only | Approved public allowlist only | Approved public allowlist only | Full operational view |
| Own event | Full own procurement record | Only matched/invited/quoted/committed projection | Only explicitly assigned projection | Operational view |
| Unrelated customer event | Deny | Deny | Deny | Allow with audit |
| Event brief | Own customer; provider only through authorized opportunity/invitation | Authorized event projection; never competitor quotes | Assignment-only | Allow with audit |
| Quotation | Own submitted quotes; customer sees quotes for own event | Own quotation only | Deny unless explicitly assigned | Operational view |
| Internal estimate/margin | Deny | Deny unless explicitly defined internal staff field | Deny | Staff-only |
| Private provider network | Own relationships | Own relationships only | Own accepted relationship only | Staff operational access |
| Connection | Own request/received request according to state | Own request/received request according to state | Not applicable unless designated role | Staff support with audit |
| Conversation/message | Participant and authorized event scope only | Participant and authorized event scope only | Participant/assignment scope only | No routine access; audited support path |
| Commitment/PO | Own customer-side commercial records | Own provider-side commercial records | Only assigned commitment subset | Operational access |
| Attachment/document | Owner or explicitly authorized participant | Explicitly authorized participant | Explicit assignment authorization | Audited access |

Current coarse role permissions (`IsCustomer`, `IsProvider`, `IsStaffUser`) are
supplemented by ownership/queryset checks in most core endpoints. The matrix
still requires serializer-level corrections and a formal connection state gate.

## 6. Field-level privacy matrix

| Payload | Public/anonymous | Customer counterpart | Manager counterpart | Staff |
|---|---|---|---|---|
| Agency profile | Name, approved description, categories, verification, approved portfolio/media; no contact | Same; no private email/phone/external contact unless separately authorized | Same | Full operational fields |
| Customer profile | No profile contact fields | Own private fields only | Name/username only until approved commercial exception | Full with audit |
| Event brief | No private event/venue/customer fields | Full own event | Minimum matched opportunity fields; no customer email/phone/exact venue unless approved | Full |
| Connection request | No public access | Participants and state | Participants and state | Audited support |
| Conversation | None | Participant-only | Participant-only | Audited support |
| Message | None | Participant-only; attachment authorization | Participant-only; attachment authorization | Audited support |
| Quotation | None | Own event quotations; no internal margins | Own quotation; no competing quotes | Operational view |
| Internal estimate | None | Deny | Deny | Staff-only |
| Service commitment | None | Own customer-side commitment | Own provider-side commitment | Operational view |
| Purchase order/document | None | Explicit event participant | Explicit event participant | Audited view |

**Observed correction target:** `apps/network/serializers.py` currently emits
`customer_details.email` and `customer_details.phone` from
`CustomerConnectionSerializer`. `ProviderDetailSerializer` also declares a
`contact` field, so every public/detail call must be confirmed to use the safe
redaction path. Chat content, business descriptions, portfolio media, external
links, and attachment metadata remain channels where automated detection cannot
guarantee contact prevention; policy and reporting are required.

## 7. Market release configuration specification

No implementation is proposed in this audit because the user requires approval
before schema changes. The approved target contract is:

```text
commercial_market = CORPORATE
public_parent_vibe_selector = false
corporate_visual_theme = enabled
corporate_sub_vibes = EXECUTIVE, BRAND_ACTIVATION, GALA, EXPO, CONNECT, INNOVATION
future_markets = internal-preview-only
agency_discovery = enabled
controlled_matching = enabled
connections = enabled, state-gated
restricted_messaging = enabled, one introductory message before acceptance
itemized_quotations = enabled
package_quotations = enabled
full_event_awards = enabled
service_line_awards = enabled
commercial_confirmation = enabled
automated_payments = disabled
execution_management = disabled for procurement release
individual_provider_marketplace = disabled
worker_marketplace = disabled
talent_marketplace = disabled
```

The backend must own this policy. Failure should fail closed to the supported
corporate market; historical records must remain readable to authorized users.
Frontend/mobile clients should consume a typed read-only release document, never
decide authorization locally.

## 8. Existing versus required API inventory

Existing endpoint families are registered in `config/urls.py` and the app URL
modules: auth, profiles/catalog, events/attachments, matching/directory,
invitations, quotations/revisions, commitments/invoices, network/conversations,
reviews, and staff administration.

| Required capability | Existing endpoint family | Assessment |
|---|---|---|
| Events/requirements | `/api/v1/events/`, nested requirements | Present |
| Discovery/matching | `/api/v1/directory/providers/`, `/api/v1/providers/`, provider opportunities | Present; market gate absent |
| Event invitations | `/api/v1/events/{event}/invitations/` | Present |
| Quotations/revisions | `/api/v1/provider/quotations/`, nested revisions | Present and immutable after submission |
| Awards/commitments | `/api/v1/quotations/{id}/acceptance/`, `/api/v1/commitments/` | Present; verify full-event semantics |
| Customer-manager connection request | `/api/v1/network/connections/connect/` | Present but immediate-active, not state-gated |
| Connection lifecycle | No request/accept/decline/block/report endpoints | Missing |
| Restricted messaging | `/api/v1/network/conversations/`, `/messages/` | Present but no acceptance/intro limit gate |
| Private network | `/api/v1/network/invitations/`, associations | Present for manager-worker domain; release-scope mismatch |
| Notifications | `/api/v1/auth/notifications/` | Present; payload audit required |
| Purchase orders | None | Missing; schema decision required |
| Release configuration | None | Missing |

## 9. Database migration assessment

Baseline `manage.py makemigrations --check --dry-run` returned **No changes
detected**. No migrations were created or applied by this audit.

Existing schema strengths include UUID identifiers, foreign-key protection on
commercial history, state check constraints, normalized location indexes,
unique pending invitations, unique quotation per event/provider, immutable
submitted quotation revisions, and one-to-one awarded quotation items.

Potential future migrations, all requiring explicit approval first:

1. Add normalized event market/release eligibility, or a backward-compatible
   policy layer if configuration-only is sufficient.
2. Extend `CustomerConnection` with a status/state history or introduce a
   compatible request model; add uniqueness for one pending pair and indexes for
   participant/state queries.
3. Add message/conversation authorization metadata for introductory-message
   limits and event-scoped clarification threads.
4. Decide whether a `PurchaseOrder` record is required or whether Commitment is
   the approved commercial confirmation record.
5. Add a general activity log only if the auditability requirement cannot be met
   by existing admin/commitment audit records.

No destructive migration, data reset, role rename, or duplicate domain table is
authorized by this report.

## 10. Proposed implementation sequence for later batches

### Batch 1 follow-up (requires approval)

1. Approve config-only versus schema-backed market authority.
2. Add backend market/release policy with corporate-safe defaults and focused
   tests; keep historical data readable.
3. Remove private customer contact fields from counterpart serializers and add
   regression tests.
4. Decide whether to disable/shelve simulated payment routes for procurement
   release.
5. Design and approve the connection state machine before touching messaging.

### Batch 2

1. Shared application shell and navigation.
2. Typed design system tokens/components.
3. Vibe Engine integration consuming backend release rules.
4. Web/mobile route parity and market-safe entry points.

### Subsequent procurement hardening

1. Connection request workflow and event-scoped messaging.
2. PO/commercial record decision and implementation if approved.
3. General activity/audit coverage.
4. Security tests for every serializer and document endpoint.

## Validation evidence

Executed from `hiddenstage-backend`:

```text
manage.py check                         PASS (0 issues)
manage.py makemigrations --check ...    PASS (No changes detected)
manage.py test --noinput                PASS (254 tests, 3 skipped, 0 failures)
```

Executed from `hiddenstage-frontend`:

```text
npm run typecheck                        PASS (tsc -b; exit 0)
npm run build                            PASS (7231 modules; exit 0)
                                           Existing Vite large-chunk warning (>500 kB)
npm test -- --run                       INCONCLUSIVE; produced no reporter output
                                           and was stopped after remaining idle
Focused Vitest subset                   INCONCLUSIVE; same idle behavior
```

No mobile native test/typecheck command was run because the active mobile
delivery is a Capacitor wrapper without a separate JavaScript package or native
test command defined in the repository scripts.

## Approval gate

This audit stops here as requested. No Batch 2 work, schema migration, breaking
API change, major permission restructuring, or complete messaging workflow has
been started.
