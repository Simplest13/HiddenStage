# HiddenStage Engineering Task Registry

Baseline: `a9d61b1332b550bd38df854262b9c3d07310d7a7`

States: `READY`, `IN_PROGRESS`, `BLOCKED`, `REVIEW`, `VERIFIED`, `INTEGRATED`.

| ID | Title | Owner | State | Dependencies | Owned area |
|---|---|---|---|---|---|
| OPS-01 | Safe development checkpoint | Coordinator | VERIFIED | — | checkpoint branch |
| OPS-02 | Persistent engineering instructions | Coordinator | VERIFIED | OPS-01 | AGENTS.md |
| OPS-03 | Worktree isolation | Coordinator | VERIFIED | OPS-01 | worktree paths |
| INFRA-01 | Backend dependency/runtime stabilization | Track A | IN_PROGRESS | OPS-02, OPS-03 | backend dependencies/runtime |
| INFRA-02 | PostgreSQL CI engine assertions | Track A | IN_PROGRESS | INFRA-01 | backend.yml, smoke checks |
| INFRA-03 | Redis integration CI | Track A | IN_PROGRESS | INFRA-01 | backend.yml, Redis checks |
| INFRA-04 | Vitest termination investigation | Track A | IN_PROGRESS | OPS-02, OPS-03 | frontend tests/config |
| INFRA-05 | Authenticated Playwright CI | Track A | IN_PROGRESS | INFRA-02, INFRA-03 | frontend.yml, e2e |
| MSG-01 | Batch 05 integration validation | Coordinator | BLOCKED | INFRA-01..05 | integration gates |
| MSG-02 | Batch 05 adversarial security review | Reviewer | READY | MSG-01 | read-only review |
| PROD-06 | Corporate event creation and matching | Track B | IN_PROGRESS | OPS-02, OPS-03 | event/matching domain |
| PROD-07 | Manager workspace | Track B | READY | PROD-06 | manager domain/UI |
| PROD-08 | Quotations | Track B | WAITING | PROD-06, PROD-07 | quotation domain |
| PROD-09 | Awards and commercial confirmation | Track B | WAITING | PROD-08 | commercial domain |
| SEC-01 | Credential rotation owner action | Owner | BLOCKED | owner approval | external account |

## Operating rules

- Record blockers and evidence on the task row; distinguish development blockers from public-release blockers.
- A task cannot become `VERIFIED` without current gate output and independent review where required.
- No task may expand its owned files or scope without coordinator approval.
