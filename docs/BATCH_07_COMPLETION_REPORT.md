# Batch 07 Completion Report - Manager Procurement Workspace

## 1. Final verdict

**B — BATCH 07 FUNCTIONAL AND AUTOMATED ACCEPTANCE VERIFIED; LIVE INTEGRATION PENDING.**

Batch 07C authorization, privacy and frontend workspace corrections are retained. The approved invitation-scope precedence policy is enforced in the quotation service and the complete local SQLite regression is green. PostgreSQL, Redis, live HTTP/SSE and authenticated browser-context validation remain unexecuted.

This is not production approval. Messaging remains disabled by default. No remote service, production system or real customer record was accessed.

## 2. Baseline and scope

- Branch: `integration/batch06-sequential`
- Baseline: `11dc67862821b73a387df729945861cd9e006afa`
- Reviewed Batch 05 checkpoint: `86b9ad894de2836b1427e321b827eef50d11b9d3`
- No branch, worktree, push, merge or deployment was performed. The reviewed local checkpoint was committed as `22ee168c`.
- No model or migration changes were introduced.

## 3. Batch 07C corrections

- Manager workspace continues to use `ManagerInvitationSerializer`, with active records limited to the manager's own eligible invitation and historical records reduced to event identity/status.
- The generic provider invitation inbox now applies the same restricted manager serializer and active/historical classification to Manager accounts; it no longer exposes the broad provider payload to that role.
- Event descriptions, requirement descriptions and instructions use the existing `redact_contact_information` helper before manager-facing serialization.
- Multiple invitations are rendered independently in the manager workspace. A pending or historical invitation cannot inherit another record's accepted quotation handoff or requirement scope.
- Historical records with no requirements render safely in the frontend.
- The Batch 05 messaging test fixture now enables both local-only feature overrides for the whole test action sequence. This is test-only; release defaults remain disabled.
- Quotation authorization now resolves accepted invitations by exact stable requirement ID, unions multiple accepted scoped invitations, treats an accepted full-event invitation as broad only within provider capability and coverage, and preserves direct discovery only when no accepted invitation governs scope.

Relevant files: [views.py](../hiddenstage-backend/apps/invitations/views.py), [serializers.py](../hiddenstage-backend/apps/invitations/serializers.py), [ProviderOperationsPages.tsx](../hiddenstage-frontend/src/features/provider/ProviderOperationsPages.tsx), [test_batch07_manager_workspace.py](../hiddenstage-backend/apps/invitations/test_batch07_manager_workspace.py), [ManagerProcurementWorkspacePage.test.tsx](../hiddenstage-frontend/src/features/provider/ManagerProcurementWorkspacePage.test.tsx), and [test_batch05b1_messaging.py](../hiddenstage-backend/apps/network/test_batch05b1_messaging.py).

## 4. Authorization and privacy evidence

The manager workspace requires an authenticated provider whose profile kind is `MANAGER`, scopes invitations by `provider=request.user` and event, requires a submitted event plus pending/accepted status and existing eligibility for active access, and returns unrelated managers an empty result. Customers and associated providers receive 403.

Fresh backend evidence includes manager active scope and stable requirement ID, unrelated-manager isolation, customer/associated-provider denial, declined/expired/closed-event/eligibility-loss historical records, restricted manager inbox payload, adversarial contact-text redaction, and two invitation records for one event with distinct requirement scopes.

The existing attachment policy still withholds documents from invitation-only managers while preserving existing owner, staff and commercial-record authorization. No new document-sharing policy was invented.

## 5. Messaging failure origin and correction

The former failure was `SecureMessagingPolicyTests.test_conversation_pair_actions_are_authorized_and_directional`: the test enabled restricted messaging only while resolving the conversation, then executed block/unblock after the context ended. The secure-connection feature therefore correctly remained disabled and the endpoint returned 409 instead of 200. The bounded correction keeps `HIDDENSTAGE_LOCAL_SECURE_CONNECTIONS=1` inside the test fixture for the complete action sequence. No production code or default release flag changed.

## 6. Acceptance matrix disposition

| Area | Result | Evidence |
|---|---|---|
| Manager authorization and unrelated isolation | PASS | Fresh Django workspace tests |
| Invitation historical states | PASS for supported states | Fresh declined/expired/closed/eligibility-loss tests |
| Multiple invitation scope isolation | PASS | Fresh backend test plus frontend multi-record test |
| Recursive privacy/contact text | PASS for implemented redaction boundary | Fresh manager inbox adversarial test |
| Attachment withholding | PASS | Existing attachment authorization regression |
| Pending versus accepted quotation handoff | PASS | Frontend pending/accepted assertions and source contract |
| Dashboard/opportunity/inbox behavior | PASS in automated component/API scope | Existing regression plus focused frontend tests |
| Messaging default disabled | PASS | Existing release restrictions and corrected test fixture |
| PostgreSQL/Redis/live servers/browser contexts | NOT EXECUTED | Requires local services and owner environment action |

## 7. Validation evidence

All backend commands used the recovered Python executable, empty `DJANGO_ENV_FILE`, `HIDDENSTAGE_LOCAL_RUNTIME=1`, and an explicit synthetic local SQLite `DATABASE_URL`; no Redis, Neon, Cloudinary or production target was configured.

- `manage.py test apps.invitations.test_batch07_manager_workspace apps.invitations.test_batch06_invitations` - 16 tests, PASS, exit 0.
- `manage.py test apps.network.test_batch05b1_messaging.SecureMessagingPolicyTests` - 10 tests, PASS, exit 0.
- `manage.py test apps.core.test_release` - 5 tests, PASS, exit 0.
- Current full-suite evidence: 333 discovered, 333 passed, 0 failed, 0 errors, 3 skipped, exit 0, 85.457s.
- Focused quotation and authorization evidence: 22 tests, 22 passed, 0 failed, 0 errors, 1 skipped, exit 0, 3.938s.
- Focused frontend workspace/inbox run - 2 files, 8 tests, PASS, exit 0.
- Full frontend Vitest - 18 files, 91 tests, PASS, exit 0, 127.24s (including `useApiData.test.ts`).
- `npm run typecheck` - PASS, exit 0.
- `npm run lint` - PASS, exit 0, with existing warnings only.
- `npm run build` - PASS, exit 0.
- `manage.py check` - PASS, exit 0; `makemigrations --check --dry-run` - PASS, no changes; Python compilation - PASS; `git diff --check` - PASS.
- Previously verified affected lint/build, Django check, migration drift, Python compilation and `git diff --check` remain clean; the latest diff check emitted only normal CRLF normalization warnings.

No PostgreSQL, Redis, live backend/frontend HTTP, SSE or Playwright browser-context result is included in the PASS count. The automated local checkpoint is verified; live integration remains pending.

## 8. B07-01 through B07-40 acceptance matrix

The original acceptance identifiers are restored. Source inspection is not automated PASS, and deferred rows remain explicitly non-PASS.

| ID | Requirement | Result | Actual test/assertion or limitation |
|---|---|---|---|
| B07-01 | Eligible manager dashboard access | PASS | `renders the Manager business operations overview from existing workflow data` |
| B07-02 | Customer cannot access manager-only routes | PASS | Existing manager workspace permission regression |
| B07-03 | Associated provider cannot access manager-only functionality | PASS | `test_customer_and_associated_provider_are_denied_manager_workspace` |
| B07-04 | Dashboard counts reflect actual authorized records | DEFERRED | Batch 11; no dedicated count/authorization scenario |
| B07-05 | Dashboard loading, empty and failure states | DEFERRED | Batch 11; partial loading evidence exists, complete matrix missing |
| B07-06 | Manager procurement navigation | PASS | `loads the provider kind before showing specialized workspace navigation` |
| B07-07 | Disabled messaging and deferred-role destinations remain unavailable | PASS | `apps.core.test_release` and messaging-disabled regression |
| B07-08 | Eligible matched opportunities | PASS | Existing matching/opportunity regression tests |
| B07-09 | Approved city-based opportunity discovery | PASS | Existing `ManagerCityDiscoveryTests` |
| B07-10 | Ineligible manager opportunity denial | PASS | Existing verification eligibility regression |
| B07-11 | Draft, withdrawn and unavailable event visibility | DEFERRED | Batch 12 visibility matrix |
| B07-12 | Opportunity payload privacy | PASS | Existing opportunity privacy assertions |
| B07-13 | Opportunity loading, empty, retry and error states | UNEXECUTED | No complete automated state matrix |
| B07-14 | Prevention of unauthorized invitations and commercial commitments | PASS | `test_manager_cannot_mutate_customer_event_requirements_or_invitations`; commitment denial test |
| B07-15 | Manager retrieves own invitations | PASS | `test_manager_receives_only_invitation_scoped_event_details` |
| B07-16 | Unrelated manager invitation isolation | PASS | `test_unrelated_manager_cannot_retrieve_another_managers_workspace` |
| B07-17 | Valid invitation acceptance | PASS | Existing Batch 06 invitation acceptance regression |
| B07-18 | Valid invitation rejection | PASS | Existing Batch 06 invitation rejection regression |
| B07-19 | Invalid, stale and expired invitation action rejection | PASS | Existing invitation stale/expired tests |
| B07-20 | Duplicate-click protection | DEFERRED | Batch 11 dedicated frontend mutation test |
| B07-21 | Failed invitation actions do not produce false success | DEFERRED | Batch 11 feedback coverage |
| B07-22 | Invitation mutations refresh relevant frontend state | DEFERRED | Batch 11 mutation-refresh coverage |
| B07-23 | Invitation acceptance does not create messaging consent, quotations, awards or commitments | PASS | Existing invitation and messaging-disabled regressions; commitment count assertion |
| B07-24 | Authorized manager workspace access | PASS | `test_manager_receives_only_invitation_scoped_event_details` |
| B07-25 | Unrelated manager workspace isolation | PASS | `test_unrelated_manager_cannot_retrieve_another_managers_workspace` |
| B07-26 | Pending invitation preview scope | PASS | Existing pending manager workspace scope assertion |
| B07-27 | Accepted invitation workspace scope | PASS | `test_workspace_preserves_invitation_scope_and_status` |
| B07-28 | Stable service requirement identifiers | PASS | Multiple invitation scope test asserts exact UUIDs |
| B07-29 | Service-specific participation scope | PASS | `test_service_specific_invitation_does_not_authorize_sibling_or_other_requirements`; exact accepted requirement A succeeds while sibling B and other-category C are rejected |
| B07-30 | Manager cannot modify customer-owned requirements | PASS | `test_manager_cannot_mutate_customer_event_requirements_or_invitations` |
| B07-31 | Historical, expired, withdrawn and revoked participation policy | DEFERRED | Explicit revocation is absent from the domain model; Batch 12 decision |
| B07-32 | Workspace privacy and competing agency confidentiality | PASS | Recursive redaction test and unrelated-manager isolation |
| B07-33 | Unauthorized document access denied or safely withheld | PASS | Existing attachment authorization regression |
| B07-34 | Workspace loading, error, retry and event-switch behavior | DEFERRED | Remaining non-security UI transition coverage is Batch 11; source async guard reviewed |
| B07-35 | Manager access to own associated-provider network | PASS | Existing association/network authorization tests |
| B07-36 | Other managers' private network isolation | PASS | Existing cross-account association tests |
| B07-37 | Preparation privacy | DEFERRED | Batch 12 preparation privacy/persistence-boundary verification |
| B07-38 | Preparation does not create unauthorized commercial records | PASS | Security mutation test and quotation-count invariants |
| B07-39 | Procurement remains functional with messaging disabled | PASS | Release restrictions and messaging-disabled suite |
| B07-40 | Exact Batch 08 handover identity without premature quotation mutations | PASS for current handover boundary | `test_manager_receives_only_invitation_scoped_event_details`, `test_multiple_invitation_scopes_are_returned_as_distinct_records`, and quotation-count invariants; future Batch 08 quotation integration remains unexecuted |

## 9. Quotation authorization contract

`create_quotation`, draft creation, draft item replacement and submission now share the same authorization resolver. A submitted eligible event and provider email verification remain required; accepted full-event invitations authorize applicable requirements within declared capability and coverage, accepted service invitations authorize only the union of exact stable requirement IDs, and pending/historical invitations do not add scope. When no accepted invitation governs scope, the existing direct-discovery matcher remains authoritative. The current in-flight cache correction is independently verified by `useApiData.test.ts`: a response started before cache clearing cannot repopulate memory or session storage afterward.

## 10. Changed-file classification

## 10A. QAUTH-01 through QAUTH-16 evidence

| ID | Policy check | Evidence and disposition |
|---|---|---|
| QAUTH-01 | Global provider capability and coverage remain required | `test_quotation_boundaries_require_active_eligibility_and_scope_revision_items`; PASS |
| QAUTH-02 | Accepted full-event invitation covers applicable event requirements | Existing quotation lifecycle and package-acceptance tests with explicit full-event fixture; PASS |
| QAUTH-03 | Accepted service invitation authorizes exact stable requirement ID | `test_service_specific_invitation_does_not_authorize_sibling_or_other_requirements`; PASS |
| QAUTH-04 | Multiple accepted scoped invitations form a union | `test_multiple_service_lines_are_summed_once` uses two accepted exact scopes; PASS |
| QAUTH-05 | Pending invitation adds no active scope | `test_quotation_boundaries_require_active_eligibility_and_scope_revision_items`; PASS |
| QAUTH-06 | Declined/withdrawn/expired invitation adds no active scope | Existing invitation-state regressions plus quotation boundary test; PASS |
| QAUTH-07 | Direct discovery remains available without accepted invitation | `test_matched_provider_can_quote_without_an_invitation`; PASS |
| QAUTH-08 | Narrow accepted scope takes precedence over direct discovery | Adversarial scoped test disables public discovery and exact-ID rejection; precedence implementation is source-backed and PASS in the focused suite |
| QAUTH-09 | Withdrawn events reject new quotation mutation | `test_quotation_creation_rejects_withdrawn_and_draft_events`; PASS |
| QAUTH-10 | Draft/unavailable events reject new quotation mutation | Same event-state test and service resolver; PASS |
| QAUTH-11 | Quotation creation enforces the resolver | Focused quotation/security suite; PASS |
| QAUTH-12 | Draft revision creation revalidates current authorization | Service path and focused quotation suite; PASS |
| QAUTH-13 | Draft updates/item replacement enforce exact scope before persistence | Adversarial test verifies rejected B/C do not replace accepted A; PASS |
| QAUTH-14 | Submission revalidates current scope | `submit_revision` resolver path compiled and covered by full quotation lifecycle; PASS |
| QAUTH-15 | Failed scope mutation does not partially persist | Adversarial test asserts revision retains only A after B/C rejection; PASS |
| QAUTH-16 | No unauthorized commercial side effect is created | Quotation-count invariants in invitation security tests; PASS |

The focused run covered 22 tests (22 passed, 1 skipped). PostgreSQL concurrency, live HTTP/SSE and browser-context execution remain unexecuted and are not implied by these SQLite results.

Batch 07 source and tests are the existing tracked provider/invitation/event changes plus the files named in Section 3. Batch 07 documentation is this report and [GATES-07.md](../GATES-07.md). Existing untracked `.unlazy/`, startup logs, the local SQLite smoke database and `scripts/infra/__pycache__/` remain excluded from the checkpoint. No credentials, environment files, authentication state, backups, dumps, caches, generated artifacts, migrations or dependency manifests were staged or committed.

## 11. Registered deferred debt and owner actions

Deferred, not PASS: Batch 11 — B07-04, B07-05, B07-13, B07-20, B07-21, B07-22 and remaining B07-34 UI transition coverage; Batch 12 — B07-11, B07-37 and remaining cross-module procurement integration; domain enhancement — B07-31 explicit revocation. The future Batch 08 quotation portion of B07-40 remains an entry acceptance requirement. These are recorded in [POST_LAUNCH_TECHNICAL_DEBT.md](../POST_LAUNCH_TECHNICAL_DEBT.md).

1. Start and authorize isolated local PostgreSQL and Redis according to the existing infrastructure report; rerun the database/Redis acceptance matrix without remote targets.
2. Start the local backend/frontend through the existing workflow and execute the independent Playwright context suite with synthetic accounts only.
3. Review this report and the complete working-tree diff before any checkpoint staging or commit.

Batch 08 is not started. No public messaging or commercial workflow was enabled.
