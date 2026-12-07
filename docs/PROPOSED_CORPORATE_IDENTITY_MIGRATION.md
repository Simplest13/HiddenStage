# Proposed Corporate Identity Migration

**Status: blocked pending explicit schema and policy approval.** No migration is implemented in Batch 03.1.

## Existing limitations

- `CustomerProfile` stores only `pin_code`, `locality`, `city`, `state`, avatar, bio, and completion timestamps.
- `Business` is currently a provider-facing identity with name, description, city, state, active flag, and no organization type or owner.
- `ProviderProfile.business` is a nullable foreign key, so a business can be attached to provider profiles but not safely identified as a corporate customer organization.
- `BusinessRepresentative` supports scoped users for a `Business`, but no customer-profile relationship or explicit primary-customer organization ownership exists.
- Events remain account-owned by `Event.customer`; historical ownership must not be migrated implicitly.

## Proposed model changes

Extend the existing model family rather than create a duplicate organization model:

1. Add an explicit organization type to `Business` (for example `CUSTOMER_ORGANIZATION` and `EVENT_AGENCY`) with a safe default only after policy approval.
2. Add a nullable, unique customer-organization link from the corporate customer profile to `Business`, or an equivalent explicit organization owner relation.
3. Add approved corporate profile fields: industry, designation, department, operating location, website, company size, and optional company logo. Keep account email/mobile on `User`; do not duplicate them.
4. Add an explicit representative relation/constraint for the initial one-representative policy, reusing `BusinessRepresentative` only after its scopes and ownership semantics are aligned with customer organizations.
5. Keep `Event.customer` account ownership unchanged. Organization-level event access requires a separately authorized relation and must not be inferred from company name or email domain.

## Constraints and nullability

- Existing customer rows remain valid with nullable new organization fields during transition.
- New commercial customer eligibility may require the approved corporate fields without invalidating historical record access.
- Organization membership must be explicit; no email-domain auto-membership or name-based merging.
- Company logo and website remain optional. GSTIN and billing address remain deferred until a later commercial workflow legitimately requires them.

## Migration ordering and backfill

1. Approve organization semantics, field vocabulary, representative scopes, and commercial completion policy.
2. Add schema fields and constraints in a backward-compatible migration.
3. Backfill only from authoritative existing data where available; do not infer organization ownership from event descriptions, email domains, or business names.
4. Add API serializers and permission tests.
5. Roll out customer onboarding and eligibility gates behind the approved policy.

## API and permission implications

- Customer profile APIs would gain an explicit corporate organization section and representative-safe fields.
- Public serializers must exclude customer organization contacts, representative contact data, private addresses, and internal verification records.
- Owners and explicitly authorized representatives may manage the organization; counterpart managers must not receive customer organization contact fields through discovery or connection records.
- Staff may inspect approved operational fields through existing admin authorization, with audit logging for verification decisions.

## PostgreSQL verification and rollback

- Verify unique constraints, partial primary-representative constraints, foreign-key behavior, and concurrent organization creation on PostgreSQL.
- Run the full Django suite against PostgreSQL before release; SQLite-only validation is insufficient for the concurrent/constraint paths.
- Rollback must leave existing account-owned events and historical customer profiles readable. Do not delete or reassign organizations during rollback.

Until this proposal is approved, Batch 03.1 leaves structured corporate customer identity unimplemented and keeps the existing location-only onboarding as a backward-compatible historical path.
