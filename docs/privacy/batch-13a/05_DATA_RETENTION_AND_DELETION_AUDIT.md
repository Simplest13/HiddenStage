# Batch 13A — Retention, Deletion and Privacy Rights Audit

**Baseline:** `main` at `576a1450c941ff73de03738b2dacbc2ecfa6283c`  
No production database, backup, object store or user record was accessed.

## Retention and deletion matrix

| Data | Current mechanism / evidence | What it does not establish |
|---|---|---|
| User account | Account settings permit correction. Admin can change account status; standard user model has `is_active`. Account API exposes no delete/export operation. | Deactivation is not erasure. No self-service deletion, hard-deletion workflow, anonymisation, export, retention job or completed deletion audit was found. |
| Profile and company identity | Authenticated account/profile endpoints permit updates. Avatar removal explicitly invokes file deletion. | No per-category expiry; no account closure workflow; company and representative records may have business/legal dependencies. |
| Password/verification/reset tokens | Reset and verification tokens store a hash, expiry and used timestamp. Defaults are 1-hour and 24-hour validity. | Expiry blocks use but no cleanup schedule for expired/used token rows was found. |
| Event, requirements and attachments | A customer can delete a draft event. Submitted events can be withdrawn; that is a status change, not deletion. Individual attachment deletion explicitly deletes the stored file, but only while the event remains editable. | No deletion of submitted/closed events, no 12-month purge, and no backup deletion proof. Cascade removal of event rows has no observed general file cleanup signal. |
| Quotations, revisions, commitments, invoices and simulated transactions | Durable commercial history exists. Commitment/payment relationships include protective deletion constraints; quotation revisions maintain history. | No retention schedule, lawful-hold procedure, anonymisation approach or independent reconciliation to tax/accounting requirements was found. Do not promise deletion of all records on account closure. |
| Portfolio media | Owner/manager can delete a portfolio row; uploads are stored through default storage. | No `perform_destroy` media unlink/remote-delete step was observed for portfolio item deletion. Orphaned objects and provider backups may persist. |
| Notifications | User-scoped list/mark-read API; no expiry or purge route found. Some notifications protect source messages from deletion. | Read/mark-read is not deletion. No retention period. |
| Reviews | Public review data is tied to protected author/provider/event and defaults to public. | No review anonymisation/withdrawal workflow or deletion policy was found. |
| Admin audit / security logs | Administrative audit records are append-only for defined events. App logging is console output; hosting logs are external. | No retention window, log deletion, IP retention or backup lifecycle is established. |
| Connections, messages, reports | Models and audit rows exist, though messaging is release-disabled by default; several relations use `PROTECT`. | No purge schedule, user erasure route, or policy on preservation for disputes. Production row presence is unknown. |
| Uploaded object storage and backups | Storage may be local, S3-compatible or Cloudinary. Some individual deletion code exists. | Actual provider, object versioning, backup retention, CDN cache purge, provider-side delete result and lifecycle rules are unknown. |

Key references: `hiddenstage-backend/apps/accounts/urls.py:7`, `hiddenstage-backend/apps/accounts/views.py:287`, `hiddenstage-backend/apps/accounts/views.py:316`, `hiddenstage-backend/apps/events/views.py:164`, `hiddenstage-backend/apps/events/views.py:367`, `hiddenstage-backend/apps/profiles/views.py:670`, `hiddenstage-backend/apps/commitments/models.py:28`, `hiddenstage-backend/apps/accounts/models.py:220`, `hiddenstage-backend/apps/administration/models.py:27`.

## Privacy rights actually supported

- **Correction:** account settings and own-profile update APIs support changes to several account, profile and company fields.
- **Access:** users can see some of their own workspace/profile records through product APIs; this is not a complete subject-access report or structured export.
- **Export:** no account-wide personal-data export endpoint or request workflow was found.
- **Deletion / erasure:** no account deletion or erasure API/UI was found. Draft event and selected media deletion are narrower object-level actions.
- **Consent withdrawal:** no privacy/marketing/cookie consent model or withdrawal workflow was found. The registration terms checkbox is recorded as `terms_accepted_at`, with no policy version.
- **Marketing opt-out:** no marketing subscription, unsubscribe or suppression-list workflow was found; no promotional email integration was found.
- **Grievance / support:** the public contact form explicitly performs client-side validation only and sends nothing. No privacy request processing log or response workflow was found.
- **Deactivation:** no account-holder deactivation control was identified in the reviewed account settings. A staff/admin account status control is not erasure.

## Access after event or relationship changes

`can_access_event_attachments` authorizes the customer, staff, and a provider with any existing quotation or commitment; it also accepts an assignment relationship. It does not check the quotation/commitment/assignment status or event withdrawal/completion. Therefore a provider’s download authorization can persist after the relevant commercial relationship becomes inactive, unless other controls outside this helper intervene. This is a source-level authorization/retention finding, not a production probe. `hiddenstage-backend/apps/events/services.py:24`, `hiddenstage-backend/apps/events/services.py:35`, `hiddenstage-backend/apps/events/services.py:39`, `hiddenstage-backend/apps/events/services.py:43`.

## 12-month proposal

The approved proposed ordinary cap of 12 months after account termination is **not enforceable from the reviewed implementation**: account termination is not implemented, there is no per-category retention schedule, and no scheduled deletion/anonymisation process or backup-expiry proof exists. The proposal also needs documented exceptions for commitments, invoices/tax records, disputes, safety reports and immutable audit evidence.

## Minimum Phase 1 remediation to scope (not performed in this audit)

1. Obtain legal/accounting approval for a per-category retention matrix, including commercial records and dispute holds.
2. Define a verified manual request intake/identity-check/response workflow at the approved privacy address while volume is small; keep a minimal request log and access controls.
3. Implement account export and deletion with re-authentication, session revocation, dependency handling, media-provider deletion, audit evidence and documented exceptions.
4. Add scheduled expiry/purge or anonymisation for disposable tokens, notifications, logs and eligible inactive data; verify database and object-store backups separately.
5. Correct the attachment authorization lifetime and prove it with tests for withdrawn/closed events and expired or rejected quotations.
6. Make deletion confirmation distinguish immediately deleted, retained under a documented exception, and subject to backup expiry.

No retention remediation was performed.
