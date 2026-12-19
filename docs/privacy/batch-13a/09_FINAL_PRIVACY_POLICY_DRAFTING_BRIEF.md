# Batch 13A — Final Privacy Policy Drafting Brief

**Purpose:** evidence-led source of facts and unresolved decisions for an independent policy author. This is not the final Privacy Policy and must not be published as policy text.

## 1. Operator, audience and scope

- Product brand: HiddenStage. Approved website: `https://www.hiddenstage.in`.
- Approved operational jurisdiction/initial market: India; Bengaluru, Karnataka.
- Phase 1 scope: corporate event procurement and commercial coordination. Active roles are corporate customer, event manager/agency and associated service provider. Account model uses CUSTOMER/PROVIDER, with provider subtypes.
- Company incorporation is pending. The legally correct operator/data-fiduciary identity and designated representative must be confirmed before policy drafting is finalized.
- Minimum account-holder age is approved as 18 but there is no age field, age declaration or verification in current registration code. Do not represent the age rule as technically enforced.
- Interim public location is Bengaluru, Karnataka, India. No complete correspondence address is approved. Never publish a founder’s residential address, PIN code or residential locality.

## 2. Personal information actually handled in source

### Account and authentication

Registration collects full name, username, email address, password, role and terms acceptance; phone is optional at sign-up. Some corporate-profile completion paths require a mobile number. Account rows store avatar, role, theme preference, email-verification timestamp, terms-acceptance timestamp, active/staff flags and join time. Passwords are processed during authentication and stored through Django’s password-hash mechanism, not as plaintext. One-time verification/reset token rows store a hash, expiry and use time; raw tokens are emailed.

Sessions are server-side. `hs_sessionid` is HttpOnly and defaults to a 14-day age; `csrftoken` is readable by same-origin frontend code for CSRF protection. Effective SameSite/Secure values depend on environment and must be confirmed in production. Browser session storage caches selected identity fields and API responses; theme and navigation preferences use local storage.

### Customer and corporate identity

Customer profile may contain full name/email/phone through the linked account, optional bio/avatar, manually entered PIN, locality, city and state, and a linked business. Business profile includes organization name, description, industry, company size, website/logo, city/state/locality/PIN. A linked representative record contains the user, role, designation and department. This information supports corporate identity and procurement.

### Provider and professional identity

Provider profiles contain display name, username, contact, business identity, kind/subtype, category, experience, specializations, performance styles, languages, website/social URLs, availability note, role-specific JSON, description, verification status/note, service/price and manually entered service coverage. Providers may upload profile/avatar/logo/banner and public/private portfolio media.

Provider verification source code stores a free-text evidence note and staff decision. No dedicated government-ID document, bank account or identity-document field was found. Do not state that government ID is collected or verified unless a separate operational process is confirmed.

### Events and commercial coordination

Customers enter event name/type/category, descriptions, dates/times, guest count, manually entered event PIN/locality/city/state and optional venue name/full venue address. Requirements store service category, title, description/instructions, custom-service text and budget. Quotations/revisions, commitments, amounts, invoice rows and simulated transaction references are present. Automated payments are release-disabled; no payment card or bank fields/gateway integration were found.

Event attachments and open text may contain information about attendees or other people who are not registered users. No separate non-user-person collection form was found.

### Notifications, reviews and communication

In-app notifications store title/message/type, related event/message, read state and timestamp. Transactional email paths exist for verification/reset, conditional on deployment configuration. No promotional email, marketing subscription, SMS or WhatsApp implementation was found.

Invitation messages are stored. Customer-manager messaging/connection/report models exist but the default public release flags disable messaging and customer-manager connections. Production/historical row status must be confirmed before claiming there are no message records.

Customer reviews are public by default; public responses include a comment, event name/date and a limited author label. The code has no review publication-consent field. Confirm visibility, user notice and removal/anonymisation before drafting.

## 3. Purposes supported by source

- Create, authenticate and secure user accounts; verify/reset email/password.
- Complete customer/company and provider profiles.
- Match event requirements with providers using declared service categories and manually entered coverage.
- Manage invitations, quotations/revisions, commitments, invoices and related business records.
- Store event attachments and provider portfolio/profile media.
- Display provider listings and selected reviews.
- Provide in-app operational notifications and specific administrative verification/moderation actions.
- No source evidence found for ad targeting, sale of personal information, external data enrichment, contact-list imports or AI/LLM processing.

Legal basis, notices, controller/fiduciary status and applicability of consent/contract/legitimate-use concepts require counsel confirmation.

## 4. Recipients and visibility that must be disclosed accurately

1. The configured backend, database, frontend host, media storage and email provider may process relevant data. Code/docs refer to Vercel, Neon, Render/Railway/Fly alternatives, optional Cloudinary/S3-compatible storage, and conditional Resend/SMTP. Actual production services, regions, subprocessors, contracts and retention are unknown.
2. Public provider profiles share approved professional information and portfolio media. The public provider detail response currently also includes active manager team-member names; confirm and correct before publication.
3. Anonymous visitors can call an event feed that returns a partial submitted event brief including requirement details/budget. This conflicts with a blanket claim that event requirements are never public.
4. Authenticated matched providers receive a reduced event opportunity brief that omits customer identity, exact venue and PIN; further information may be shared through invitation/quotation/commitment workflows.
5. Event attachments are intended to be private and served by an authorization endpoint, but authorization can remain based on a historical quotation/commitment/assignment. Optional Cloudinary/S3 object privacy is not production-verified.
6. Public reviews disclose user-generated comments and event context plus a limited author label.
7. Staff/superusers have administrative access to user/profile/event/verification records; no distinct support-only role was confirmed.

Do not say “no sharing” or “all event details are confidential” until the anonymous event feed, public reviews, team-name response and attachment access are reconciled.

## 5. Cookies, tracking and mobile

- Essential session cookie: `hs_sessionid` (server-side session; HttpOnly; 14-day default age).
- CSRF cookie: `csrftoken` (JavaScript-readable and sent as a request header).
- Browser session storage: identity cache and generic API response cache, which can include PII. Browser local storage contains theme/navigation preferences.
- No analytics/ad SDK, cookie banner, consent preferences, Do Not Track/GPC handler, IndexedDB use, or app-specific fingerprinting code was found. Production scripts and host-injected analytics are not verified.
- Android declares camera, media/storage and notification permissions; iOS declares camera/photo library usage strings. No camera, push, geolocation or Firebase plugin/runtime request was found. Normal file pickers support user-selected uploads. Verify actual device behavior and remove unused declarations.
- No device GPS, contacts, calendar, microphone, Bluetooth, advertising ID, social login or native push integration was found.
- Capacitor cookies/HTTP are enabled and mobile config loads a remote HTTPS site; actual shipped binary, production page and platform logs were not tested.

## 6. Retention, deletion and rights

- No account-wide export, deletion/erasure, anonymisation, privacy request or grievance workflow exists in the reviewed routes.
- Account/profile correction is supported. Draft event deletion and individual attachment/avatar operations are narrower deletion actions.
- Submitted event withdrawal is not deletion. Commercial records, reviews, audit rows, notifications and message records lack a general retention schedule.
- One-time token expiry and session age do not establish data-row deletion.
- Backup expiry and remote object deletion are unknown. Portfolio media-file cleanup on row deletion is not evidenced.
- The proposed ordinary maximum of 12 months after account termination is a founder-approved proposal only. It cannot be claimed as current practice.
- Manual email intake could serve as a small-pilot operational process only after an accountable owner, identity checks, response log, exception policy and real inbox are established.
- Deletion will need exceptions for legitimate commercial/tax records, disputes, trust/safety reports and immutable audit evidence, as approved by counsel.

## 7. Security statements the final policy can cautiously support

Source shows server-side session authentication, HttpOnly session cookie, CSRF controls, Django password hashing, hashed single-use tokens, scoped API permissions, HTTPS/HSTS/security-header configuration, selected append-only admin audit logs and an authenticated event-attachment download route.

The final policy must not claim deployed configuration is verified, encryption at rest, end-to-end encryption, a security certification, a complete breach-response program, fully private storage or absolute protection. Production TLS/header/cookie settings, database/media encryption, staff access, backups, logs, CSP and incident response remain unverified or incomplete.

## 8. Required factual/legal confirmations

1. Legal operator/data-fiduciary identity, privacy/grievance representative and approved public correspondence details.
2. Whether the app is currently in a live pilot or remains only a preview; public site and backend routes/configuration.
3. Every actual provider, processing region, DPA, subprocessor, transfer mechanism and retention term.
4. Public event-feed purpose, audience, fields and consent; public team-name and review visibility.
5. Actual media-storage mode, object visibility, backup/version lifecycle and attachment authorization behavior.
6. Account age process, data-subject request handling, access/export, deletion, retention exceptions and legal holds.
7. Cookie/host-injected script inventory, app binary permission use and Play Console declaration.
8. Whether old connection/message/report rows or production users exist and how they are retained.

## 9. Declarations to exclude until verified

- “We never share personal data with third parties.”
- “Event requirements, budgets and commercial details are never publicly available.”
- “All files are private,” “all data is encrypted at rest,” or “all user data is deleted on request.”
- “We delete data within 12 months,” “users can permanently delete their account,” or “backups expire on a stated date.”
- “Only adults can register,” “we verify age,” or “we collect no children’s information.”
- “We do not collect financial information” (commercial amounts/invoices exist).
- “We do not use cookies” (session and CSRF cookies exist).
- “We never process data outside India” or “a named provider is active” without production confirmation.
- “Camera, push notifications or location are used” solely because permissions are declared.

## Drafting conclusion

The repository is enough to describe many local data fields and workflows, but not enough to draft a final, accurate public policy without owner/ops decisions on disclosed event data, public identities/reviews, actual processors, contact/grievance operations and retention/deletion. Treat the first policy text as blocked pending those confirmations. This batch does not draft the final policy.
