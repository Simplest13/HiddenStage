# HiddenStage Engineering Task Registry

Baseline: `a9d61b1332b550bd38df854262b9c3d07310d7a7`

States: `READY`, `IN_PROGRESS`, `BLOCKED`, `REVIEW`, `VERIFIED`, `INTEGRATED`.

| ID | Title | Owner | State | Dependencies | Owned area | Evidence / blocker | Integration |
|---|---|---|---|---|---|---|---|
| OPS-01 | Safe development checkpoint | Coordinator | VERIFIED | — | checkpoint branch | `a9d61b1` | ready |
| OPS-02 | Persistent engineering instructions | Coordinator | VERIFIED | OPS-01 | AGENTS.md | committed `011790e` | ready |
| OPS-03 | Worktree isolation | Coordinator | VERIFIED | OPS-01 | worktree paths | two branches verified | ready |
| INFRA-01 | Backend dependency/runtime stabilization | Wave 2 backend recovery | BLOCKED | OPS-02, OPS-03 | backend environment | Python 3.13 base interpreter had no `cloudinary`, `cloudinary_storage`, or `redis`; reviewed pins are declared; isolated offline install failed exit 1 because no local artifacts; no local PostgreSQL/Redis listeners | not integrated |
| INFRA-02 | PostgreSQL CI engine assertions | Track A | BLOCKED | INFRA-01 | backend.yml, smoke checks | implementation/static checks pass; local service absent and CI not run | not integrated |
| INFRA-03 | Redis integration CI | Track A | BLOCKED | INFRA-01 | backend.yml, Redis checks | implementation/static checks pass; local service absent and CI not run | not integrated |
| INFRA-04 | Vitest termination investigation | Wave 2 frontend recovery | BLOCKED | OPS-02, OPS-03 | frontend tests/config | dependency state verified; lightweight 1 file/6 tests pass; event 3 tests pass in 33.54s (86% import); full run interrupted after ~60s with no final counts; no persistent async-leak warning | not integrated |
| INFRA-05 | Authenticated Playwright CI | Track A | BLOCKED | INFRA-02, INFRA-03 | frontend.yml, e2e | implementation/static checks pass; services/accounts unavailable and CI not run | not integrated |
| MSG-01 | Batch 05 integration validation | Coordinator | BLOCKED | INFRA-01..05 | integration gates | dependent infrastructure evidence absent | not integrated |
| MSG-02 | Batch 05 adversarial security review | Reviewer | READY | MSG-01 | read-only review | awaiting integration candidate | not integrated |
| PROD-06 | Corporate event creation and matching | Track B | BLOCKED | OPS-02, OPS-03 | event/matching domain | checkpoint `f63b26d`; scoped review and Python compile/typecheck pass; backend startup blocked by missing Cloudinary package; frontend event tests pass slowly but full suite not verified | not integrated |
| PROD-07 | Manager workspace | Track B | READY | PROD-06 | manager domain/UI | dependency blocked | waiting |
| PROD-08 | Quotations | Track B | WAITING | PROD-06, PROD-07 | quotation domain | dependency blocked | waiting |
| PROD-09 | Awards and commercial confirmation | Track B | WAITING | PROD-08 | commercial domain | dependency blocked | waiting |
| SEC-01 | Credential rotation owner action | Owner | BLOCKED | owner approval | external account | owner action required | not integrated |

## Operating rules

- Record blockers and evidence on the task row; distinguish development blockers from public-release blockers.
- A task cannot become `VERIFIED` without current gate output and independent review where required.
- No task may expand its owned files or scope without coordinator approval.
