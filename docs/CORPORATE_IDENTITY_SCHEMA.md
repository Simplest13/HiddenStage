# Corporate Identity Schema — Batch 03.2

## Current relationship before Batch 03.2

```mermaid
erDiagram
    USER ||--o| CUSTOMER_PROFILE : owns
    USER ||--o| PROVIDER_PROFILE : owns
    PROVIDER_PROFILE }o--o| BUSINESS : uses
    BUSINESS ||--o{ BUSINESS_REPRESENTATIVE : has
    USER ||--o{ BUSINESS_REPRESENTATIVE : represents
    USER ||--o{ EVENT : customer_owner
```

`BusinessRepresentative` was a generic business membership precursor. It did not
identify a corporate customer organization, and `CustomerProfile` had no business
relationship. `Event.customer` was and remains the account owner.

## Batch 03.2 relationship after migration

```mermaid
erDiagram
    USER ||--o| CUSTOMER_PROFILE : owns
    CUSTOMER_PROFILE }o--o| BUSINESS : corporate_organization
    USER ||--o| BUSINESS_REPRESENTATIVE : authorized_primary
    BUSINESS ||--o{ BUSINESS_REPRESENTATIVE : has
    USER ||--o| PROVIDER_PROFILE : owns
    PROVIDER_PROFILE }o--o| BUSINESS : agency_identity
    USER ||--o{ EVENT : customer_owner
```

The customer profile link is nullable for historical accounts. The authoritative
initial corporate ownership action is the authenticated user’s active `PRIMARY`
`BusinessRepresentative` on a `CUSTOMER_ORGANIZATION` business; the profile link
is the explicit customer-profile association used by the private API. The API
never accepts a client-supplied business id and never attaches an existing
organization.

## Added model fields

### `Business`

- `organization_type`: `CUSTOMER_ORGANIZATION`, `EVENT_AGENCY`, or `UNCLASSIFIED`.
  Existing rows receive the safe historical value `UNCLASSIFIED`; no arbitrary
  agency classification is performed.
- `industry`, `company_size`, `website`, `logo`.
- `pin_code`, `locality`, while existing `name`, `description`, `city`, and
  `state` are reused.
- Index: `(organization_type, is_active)`.

### `CustomerProfile`

- Nullable `business` foreign key with `SET_NULL`, related name
  `customer_profiles`.
- Existing location columns are now blank-compatible for backend-backed step
  drafts; historical values remain unchanged.

### `BusinessRepresentative`

- `designation` and `department`.
- Existing unique `(business, user)` and partial unique active-primary-per-business
  constraints remain. The existing scope vocabulary is preserved; corporate reps
  receive an empty provider-scope list until customer organization permissions
  are expanded by a separate approval.

## Policy boundaries

- One active corporate primary representative is enforced by service validation
  plus the existing partial unique primary constraint.
- The schema does not add a uniqueness constraint on `CustomerProfile.business`,
  preserving future multi-representative extensibility.
- No email-domain, company-name, website, address, event-description, or similar
  inference establishes membership.
- `Event.customer` is unchanged; organization creation does not share or reassign
  historical events, quotes, or commitments.
- Agency team permissions and provider business relationships remain separate from
  customer organization onboarding.
