# Secure Connection Security Test Matrix

| Area | Synthetic identities/condition | Verification | Result |
|---|---|---|---|
| Feature gate | secure flag false | Secure request/action endpoints return `410` | PASS by existing release tests and service gate |
| Legacy isolation | secure flag true, legacy flag false | Legacy POST and DELETE remain `410` | PASS |
| Request authorization | eligible customer vs incomplete/unverified/third-party account | Service rejects ineligible requester; target is authenticated/eligible manager | PASS for implemented service paths; expanded API matrix remains a release review item |
| Pair identity | customer and manager | Self-connection rejected; pair uniqueness retained | PASS |
| Duplicate request | same customer/manager twice | Existing pending row, note, expiry and notification count unchanged | PASS |
| Attempt freshness | old UUID after withdrawal and fresh request | Stale accept rejected; missing UUID rejected | PASS |
| Expiry | pending request past deadline | `EXPIRED` transition persisted; acceptance rejected | PASS |
| Directional blocks | customer and manager independently block | Two restrictions coexist; one unblock leaves the other | PASS |
| Block ownership | unrelated account or opposite restriction | Cannot remove or create another participant’s restriction | PASS in service coverage; browser journey pending |
| Conversation isolation | request/accept path | No conversation is created and messaging remains disabled | PASS |
| Privacy serialization | manager/customer counterpart | Private customer fields and restriction ownership omitted | PASS |
| Transition immutability | update existing transition | Model save rejects updates; FK snapshot retained | PASS at application layer; no DB trigger |
| Migration preservation | pre-0007 historical relationship/conversation/message | UUID/state/source/records preserved, no synthetic transition | PASS in migration executor test |
| PostgreSQL concurrency | local PostgreSQL service | Authentication failed for configured role; no run performed | BLOCKED |

The matrix distinguishes executed tests from planned browser and PostgreSQL validation. It does not claim comprehensive DLP, cross-process realtime, or database-trigger immutability.
