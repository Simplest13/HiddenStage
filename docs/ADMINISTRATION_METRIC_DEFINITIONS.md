# Administration Metric Definitions

## Account metrics

- `corporate_customers.accounts`: distinct users with `CUSTOMER` role.
- `corporate_customers.email_verified_accounts`: distinct customer users with `email_verified_at` set.
- `corporate_customers.completed_profiles`: customer profiles with `completed_at` set.
- `corporate_customers.organizations`: distinct businesses with customer organization type.
- `corporate_customers.active_organizations`: same set with `is_active=True`.

## Supply metrics

- `providers.verified`: provider profiles in `VERIFIED`.
- `providers.pending`: provider profiles in `PENDING`.
- `providers.unverified`: provider profiles in `UNVERIFIED`.
- `providers.rejected`: provider profiles in `REJECTED`.
- `providers.managers`: profiles with `MANAGER` kind.
- `providers.workers`: profiles with `WORKER` kind.
- Incomplete provider profile, public eligibility and business identity remain separate dimensions.

## Procurement funnel

- Grain: distinct submitted `Event` records.
- Submitted event: event status `SUBMITTED`.
- Event with invitation: at least one Invitation record for the event.
- Event with accepted invitation: at least one accepted Invitation.
- Event with submitted quotation: at least one `Quotation.current_revision` in `SUBMITTED`.
- Event with commitment: at least one Commitment record.
- Awarded requirements: distinct `CommitmentLine.requirement_id`.
- Remaining open requirements: open `ServiceRequirement` records on submitted events that have no CommitmentLine.

## Commercial metrics

- `commitments.active_total_paise`: sum of server-stored `Commitment.total_paise` for `ACTIVE` commitments.
- Currency: currently INR/paisa context. No platform revenue, collected payment or profit label is authorized.
- Superseded revisions and quoted revisions are not counted as additional commitments.
- Package components are deduplicated through commitment-line requirement references.

## Limitations

- Repeat demand, paid-pilot conversion, customer acquisition cost and procurement savings are unavailable.
- Invitation, quotation and commitment timestamps may support future response-time metrics, but not before the grain and deduplication rules are verified.
- PostgreSQL, Redis, browser and live-integration evidence remains outside SQLite/component verification.

The procurement dashboard is an active-lifecycle funnel, not historical conversion analytics: submitted-event, invitation, quotation and commitment stages use their documented current records and distinct event grain. Repeat demand, historical cohort conversion and paid-pilot economics remain unavailable.

## Batch 10 executable evidence

`Batch10AdministrationOperationalTests.test_overview_metrics_use_distinct_organizations_and_procurement_grains`
constructs two customer representatives on one organization, a submitted funnel event, and a separately accepted quotation whose event is closed by the commercial lifecycle. It verifies distinct organization/account grains, invitation and submitted-quotation funnel counts, stable requirement identity, and active commitment snapshot value. A committed event is intentionally excluded from the submitted-event funnel after it transitions to its closed lifecycle state.
