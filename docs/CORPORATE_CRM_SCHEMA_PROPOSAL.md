# Corporate CRM Schema Proposal

## Status

Proposal only. No prospect CRM migration or implementation is authorized.

## Existing registered-customer capability

The existing model supports:

- `CustomerProfile`
- `Business`
- `BusinessRepresentative`
- User account status and email verification
- Event history
- Quotation and Commitment relationships

These support the Batch 10 registered-customer administrative workspace.

## Missing prospect capability

No approved persistent prospect lead model exists. A CustomerProfile or fake User must not be used for unregistered prospects.

## Proposed additive models

### CorporateLead

- UUID.
- Organization name.
- Industry.
- City/state.
- Target department.
- Primary business contact name/email/phone.
- Lead source.
- Assigned internal owner.
- Pipeline stage.
- Estimated event budget and currency.
- Qualification notes.
- Pilot interest.
- Upcoming requirement summary.
- Created/updated timestamps.
- Linked `Business` after conversion.
- `LostReason`.

### CorporateLeadStageHistory

- Append-only transition history.
- Actor.
- From stage.
- To stage.
- Timestamp.
- Note.

### CorporateLeadFollowUp

- Linked lead.
- Scheduled date.
- Completed date.
- Actor.
- Channel.
- Outcome.
- Next follow-up date.

### Deduplication

- Organization domain/email uniqueness should be normalized.
- A lead may link to only one registered Business after explicit conversion.
- An organization may have multiple prospect contacts and multiple concurrent or historical opportunities; neither may be collapsed into one contact or one opportunity field.
- Conversion must create no fake User or CustomerProfile.

### Permissions

- CRM access requires existing staff authorization plus an approved granular permission.
- Internal owners see assigned leads; broader leads require an explicit role.
- Contact and qualification notes must not expose to marketplace users.
- Conversion and loss require valid audit transitions.

### Interaction, opportunity and retention policy

- `CorporateLeadInteraction` should record timestamp, actor, channel, subject, notes and outcome without copying private marketplace messages.
- Upcoming event opportunities should be represented as lead-linked opportunity records or structured fields with source, expected date, stage and owner; they must not create fake events or customer accounts.
- Retention and deletion require founder-approved periods, legal-hold handling, redaction of contact data where required, and append-only audit retention independent of lead deletion.

### Migration implications

- Add tables and indexes for owner/stage/next-follow-up queries.
- Preserve historical stage and follow-up records.
- Add founder-approved enum values; do not infer them from free text.
- Reconcile existing manual pilot records before migration.
