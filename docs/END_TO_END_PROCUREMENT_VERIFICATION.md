# Batch 12 End-to-End Procurement Verification

## Executed journey

`Batch12ProcurementIntegrationTests.test_complete_corporate_to_commitment_journey_via_persisted_api_records`

The test uses real DRF requests and persisted rows for:

1. Verified synthetic corporate account.
2. Corporate profile and organization completion.
3. Event creation as draft.
4. Explicit event submission.
5. Event-scoped provider matching.
6. Independent provider discovery.
7. Pending and accepted invitations.
8. Manager invitation inbox and privacy-safe workspace.
9. Quotation creation, revision drafting, itemized/package lines and submission.
10. Customer quotation comparison.
11. Explicit package/line acceptance.
12. Commitment detail and persisted commitment-line assertions.
13. Administration overview of the commercial record.

Result: **PASS**, 1 test, exit 0.

`Batch12ProcurementIntegrationTests.test_independently_discovered_agency_can_progress_to_commitment` separately proves that an agency found through independent discovery can be invited through the existing supported pathway, accept participation, submit a quotation, and produce a persisted commitment. It also asserts restricted messaging and secure connections remain disabled. Result: **PASS**, 1 test, exit 0.

Messaging remains disabled and connections are not activated. This is local SQLite evidence only.

## Populated performance

`Batch12PopulatedCommercialPerformanceTests.test_populated_commercial_reads_return_expected_persisted_records`

Synthetic records included multiple customer organizations, multiple providers, three submitted events, accepted invitations, itemized/package submitted quotations, multiple revisions on one quotation and one accepted commitment. Results:

| Read | Records | Queries | Bytes | Duration |
|---|---:|---:|---:|---:|
| Manager opportunities | 3 | 9 | 2,109 | 447.89 ms |
| Invitation inbox | 3 | 22 | 2,507 | 51.82 ms |
| Quotation comparison | 3 | 20 | 4,883 | 50.20 ms |
| Commitment list | 1 | 4 | 813 | 17.03 ms |
| Commitment detail | 17 serialized fields/rows | 6 | 1,005 | 15.85 ms |
| Administration overview | populated metrics | 25 | 1,671 | 101.76 ms |

Result: **PASS**, 1 test, exit 0. These measurements are not PostgreSQL production benchmarks.
