# HiddenStage Product Context

## Positioning

HiddenStage is a corporate-first event procurement platform. The current
commercial market is **CORPORATE**. Future markets are prepared for
architecturally but remain commercially disabled until their pilot and release
gates are approved.

## Users and roles

- **Customers** plan corporate events and submit structured requirements.
- **Event managers** coordinate discovery, matching, invitations, quotations,
  awards, and controlled commercial confirmation.
- **Associated service providers** participate through authorized private
  manager-controlled networks and existing provider workflows.

## Product workflows in scope

HiddenStage supports controlled agency discovery and matching, full-event and
service-line awards, private manager-controlled provider networks, itemized and
package quotations, and procurement/commercial confirmation workflows that are
already implemented and released.

Historical records remain readable, including records that predate normalized
event taxonomy. New public commercial event creation and discovery use the
backend-authoritative corporate taxonomy.

## Privacy and deferred capabilities

Customer contact information and private addresses are not exposed through
public discovery. The secure customer-manager connection lifecycle is now
implemented behind a separate disabled-by-default release flag; messaging
remains entirely disabled. Simulated payments,
payment gateways, public independent-provider marketplaces, and advanced
execution management are deferred and must not be reactivated by visual or
frontend configuration.

## Validation gates

The current product is a controlled manual pilot. Commercial validation,
release-policy approval, privacy review, and operational evidence are required
before activating additional markets or deferred capabilities. Visual themes
must never grant permissions or change commercial eligibility.

## Approved operating decisions

- Discovery is agency-led and controlled: the platform supports discovery,
  matching, invitations, and manager-controlled progression rather than an
  open marketplace.
- Awards may cover a full event or an individual service line. Both itemized
  and package quotations are supported.
- Provider networks are private and manager-controlled. Customer-manager
  connections and customer-manager messaging remain disabled in this release;
  they must not appear in navigation or be reachable as an active workflow
  until their secure lifecycle is approved.
- The initial corporate architecture uses one corporate representative. A
  broader multi-representative model is not invented by the frontend.
- Procurement/commercial confirmation is the current boundary. Future
  completion acknowledgement and issue handling remain planned, not released.
- Secure customer-manager connections use customer-initiated requests, explicit
  manager acceptance or decline, 14-day pending expiry, customer withdrawal,
  participant disconnect, and directional blocking. A connection request never
  creates a conversation or enables messaging.
- Duplicate pending requests return the existing pending relationship without a
  duplicate notification. Declined relationships remain fail-closed until an
  explicit manager-authorized reconnection policy exists; withdrawal and
  disconnection require a fresh consent request.
- Historical immediate-active relationships are retained as `LEGACY_ACTIVE`
  without fabricated consent, acceptance actors, or acceptance timestamps.
  Historical authorized messages remain read-only; unblocking never restores an
  accepted relationship.

### Batch 05A.1 capability classification

- **Implemented and publicly enabled:** agency discovery and the manual
  Bengaluru pilot workflow only.
- **Implemented but release-disabled:** secure customer-manager connection
  lifecycle, including pending requests, manager decisions, expiry,
  withdrawal, disconnect, directional blocking, and audit transitions.
- **Implemented but release-disabled:** accepted-relationship messaging,
  pre-acceptance communication, event-specific communication, durable
  reporting, read cursors, and the Redis/SSE adapter. Cross-process Redis,
  PostgreSQL concurrency, and independent-browser validation remain blocked.
- **Deferred pending commercial validation:** broader marketplace activation,
  payment integration, automated procurement execution, and multi-market
  expansion.

## Commercial validation roadmap

1. **Stage 1 — current:** manual Bengaluru corporate procurement pilot.
2. **Stage 2 — gated:** a simple procurement application after three to five
   paid pilots produce repeatable demand and evidence.
3. **Stage 3 — gated:** broader lifecycle support only after recurring demand,
   operational evidence, and release-policy approval.

No permanent customer-manager quota or messaging allowance is defined while
those capabilities are disabled.

## Deferred communication and organization model

- Customer-manager connection requests remain release-gated controlled workflows.
- Limited communication before manager acceptance, event-specific clarification
  threads, and related notifications are implemented behind the disabled
  messaging flag.
- Customer contact privacy is mutual before and after connection acceptance;
  pre-acceptance communication is one optional introductory note plus three
  additional customer follow-up messages per current pending attempt.
- The initial architecture uses one corporate representative per organization,
  while remaining extensible to future multi-representative organizations.
- Future completion acknowledgement and issue reporting are planned lifecycle
  capabilities, not part of the current release.

## Exact commercial stages

**Stage 1 — manual Bengaluru corporate procurement pilot:** a corporate submits
requirements; HiddenStage is intended to source 3–5 comparable quotations and a
recommendation within 5–7 working days, subject to the agreed brief and
supplier availability. This is an intended service commitment, not proven
historical performance, and does not depend on a complete public procurement
application.

**Stage 2 — gated simple procurement application:** after 3–5 paid pilot
events, the product may add an event brief, agency shortlist, quotation
requests, proposal comparison, selection, and purchase-order records.

**Stage 3 — gated broader lifecycle:** broader lifecycle capabilities require
recurring demand, commercial validation, operational evidence, privacy review,
and explicit release approval.
## Batch 05B secure messaging status

Secure messaging is implemented behind the existing disabled release policy and local-only test activation. The implementation supports additive conversation scope/provenance, pending-attempt quota enforcement, text-only 2,000-code-point messages, idempotency, read cursors, event authorization, contact privacy reuse, and durable communication reports. Public messaging, Redis cross-process delivery, PostgreSQL concurrency validation, and independent-account browser validation remain release-gated or blocked pending their documented validation requirements.
