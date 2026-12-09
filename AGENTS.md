# HiddenStage Engineering Instructions

## Scope

- Corporate-first product scope; Bengaluru pilot remains the active market.
- Do not add markets, roles, payments, public messaging, or deferred workflows without explicit approval.
- Reuse `PRODUCT.md`, `DESIGN.md`, `GATES.md`, `BUG_FIX_TRACKER.md`, and `POST_LAUNCH_TECHNICAL_DEBT.md`.

## Safety

- Never access Neon, production PostgreSQL, remote Redis, or real customer records.
- Local database and Redis targets must be loopback-only and explicitly isolated.
- Never print, commit, or paste credentials, complete connection URLs, auth state, dumps, or logs.
- Public release flags remain disabled. Human approval is required for release, merge, push, and deployment.

## Delegation and worktrees

- Sequential batch development is the default. Do not dispatch agents, create worktrees, or schedule dependent tasks unless the current batch prompt explicitly authorizes it.
- Use Gravitas for scoped reconnaissance, contracts, delegation, and evidence-backed verification.
- Use Unlazy gates for dependencies, ownership, bounded retries, blocked states, and completion evidence.
- Every delegated task declares its task ID, baseline, worktree, owned files, prohibited files, dependencies, gates, and stop conditions.
- Worktrees use separate ports, databases, Redis logical databases or instances, browser state, logs, and generated artifacts.
- No concurrent agents may own the same path. Shared settings, API contracts, migrations, and release configuration require coordinator approval.

## Changes and migrations

- Read target files, tests, and callers before editing.
- Domain agents own their migrations. Infrastructure agents do not introduce domain-model migrations.
- Keep messaging frozen except for confirmed security, correctness, or release-blocking defects.

## Verification

- Run targeted checks during implementation and full regression at integration boundaries.
- Runtime integration evidence is distinct from builds, static checks, and test discovery.
- Never report BLOCKED or UNEXECUTED as PASS; include counts and exit codes.
- Independent review is required for authorization, privacy, concurrency, database safety, and acceptance completeness.
