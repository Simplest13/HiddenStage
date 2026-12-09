# Operations Bootstrap Plan

Scope: `ops-bootstrap`
Baseline: `a9d61b1332b550bd38df854262b9c3d07310d7a7`

| Leaf | Task | Needs | Owns | Wave | State |
|---|---|---|---|---|---|
| leaf-track-a | Infrastructure and CI stabilization | OPS-02, OPS-03 | `.github/workflows/backend.yml`, `.github/workflows/frontend.yml`, `scripts/infra/**`, `scripts/start-local.ps1`, backend dependency/runtime files, frontend test/config files | 1 | BLOCKED |
| leaf-track-b | Batch 06 bounded inspection and implementation | OPS-02, OPS-03 | approved event/matching domain files and tests only | 1 | BLOCKED |
| node-integration | Cross-track validation and review | leaf-track-a, leaf-track-b | integration evidence only | 2 | BLOCKED |
| leaf-backend-recovery | Recover isolated backend Python environment and verify local-safe Django imports/checks | leaf-track-a | `hiddenstage-backend/.venv-wave2/**` only; no tracked source edits | 2 | PENDING |
| leaf-frontend-recovery | Recover isolated frontend dependencies and diagnose bounded Vitest execution | leaf-track-a | `hiddenstage-frontend/node_modules/**` only; no tracked source edits | 2 | PENDING |

Shared contract: no Neon/production/remote Redis, no credentials or real records, no public messaging, no unauthorized migrations, no deployment or push. Track A owns infrastructure files; Track B owns approved Batch 06 domain files. Shared settings, API contracts, migrations, and release configuration require coordinator approval.
