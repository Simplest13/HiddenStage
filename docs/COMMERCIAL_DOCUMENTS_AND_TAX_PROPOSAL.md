# Commercial Documents and Tax Proposal

## Status

Design proposal only. No purchase-order or tax schema, migration or implementation is authorized.

## Purchase order proposal

HiddenStage should support a **customer-issued purchase order** linked to an existing accepted commitment. HiddenStage should not automatically issue a legally binding PO or act as merchant of record.

### Recommended records

1. `PurchaseOrder`
   - Stable UUID.
   - Customer/corporate business owner.
   - Issuing representative.
   - Linked commitment.
   - Linked event.
   - Selected manager/provider.
   - Immutable accepted revision snapshot reference.
   - Customer PO reference number.
   - Issue date.
   - Currency.
   - Commercial amount in integer minor units.
   - Relationship status to accepted commercial value.
   - Lifecycle status.
   - Document object reference.
   - Superseding/superseded relationships.
   - Created/updated timestamps and audit history.

2. `PurchaseOrderDocument`
   - PO ownership and authorization.
   - Document version.
   - Uploading account.
   - Storage/object identifier.
   - Document checksum.
   - Upload and supersession timestamps.
   - Access policy.

### Customer representative permissions

- Customer representatives must belong to the issuing corporate business.
- Only authorized representatives may create, amend or cancel a PO.
- All PO mutations require the accepted commitment and event to remain owned by the corporate account.
- Managers may view an issued/sent document but cannot alter its commercial snapshot or change PO status.

### Lifecycle

`DRAFT -> ISSUED -> ACKNOWLEDGED -> SUPERSEDED/CANCELLED/REJECTED` is a candidate lifecycle. This proposal is not an implementation or approval of a status enum.

- Draft is customer/internal and not visible to the manager.
- Issued exposes an authorized document snapshot to the selected manager.
- Manager acknowledgement confirms receipt only. It does not accept amended commercial terms.
- Superseded/cancelled documents remain readable historically.
- Amendments create a new immutable version, never overwrite the previous document.
- The manager must explicitly reject or request a revision when PO terms conflict with the accepted commitment.

### Duplicate and mismatch controls

- Enforce uniqueness of `(issuing business, PO reference number)`.
- Document mismatch flags for:
  - PO amount differs from accepted commitment total.
  - PO requirement scope differs from commitment lines.
  - PO package scope differs from accepted package lines.
  - PO revision references a different quotation revision.
- Missing reconciliation must be visible and must not silently rewrite accepted commercial values.

## GST and tax proposal

No GST classification or statutory tax rate is currently represented by the authoritative quotation and commitment models.

### Required commercial data

- Tax treatment: inclusive, exclusive or unspecified.
- Taxable scope: line-level, package-level or document-level.
- Tax jurisdiction/category.
- Tax rate.
- Taxable value.
- Tax amount.
- Gross payable amount.
- Currency and precision.
- Rounding rule.
- Original and superseding revision snapshots.

### Pricing semantics

- A tax-inclusive line stores gross and derives taxable value under an approved tax rule.
- A tax-exclusive line stores taxable value and adds a separately represented tax amount.
- Unspecified tax treatment remains explicit and must not be displayed as zero tax.
- Package tax may apply at package/document scope and must not invent individual tax allocations.
- All authoritative totals use integer minor units or Decimal arithmetic with a documented rounding policy.

### Compatibility

- Add tax fields to revision snapshots or related immutable tax snapshot records.
- Keep accepted commitment totals as historical snapshots.
- Copy accepted tax snapshots into commitment/PO reconciliation data.
- Never recalculate an accepted commitment from a newer quotation revision or changed tax configuration.
- A PO can reconcile against accepted totals but cannot silently change the commitment.

## Founder decisions

Founder or qualified accounting/legal review is required for:

- Whether tax amounts are mandatory at quotation or award time.
- Tax-inclusive versus tax-exclusive commercial policy.
- Eligible tax categories and jurisdiction.
- Rounding and currency precision.
- Whether purchase-order receipt or amendment affects award obligations.
- Whether a customer-issued PO is legally binding under the controlled pilot.
