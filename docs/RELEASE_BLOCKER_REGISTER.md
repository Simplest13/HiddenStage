# Batch 12 Release Blocker Register

| ID | Severity | Blocker | Evidence | Owner action |
|---|---|---|---|---|
| B12-RB-01 | P0 | Historical administrative credential exposure | Existing security report; no secret reproduced | Rotate credential, revoke sessions, update secret stores, verify old credential rejection. |
| B12-RB-02 | High | Tracked sensitive historical artifacts | Git history inventory contains dumps, backups, SQLite and logs | Approve artifact removal/history remediation and secret-scanning review. |
| B12-RB-03 | High | PostgreSQL verification incomplete | `pg_isready` accepts loopback connections, but smoke requires approved password | Supply isolated database/role credentials; do not use unidentified database. |
| B12-RB-04 | High | Redis/distributed session verification incomplete | No listener on 6379; Docker engine unavailable | Start approved local Redis or Docker service, then run smoke suite. |
| B12-RB-05 | Medium | Browser verification unavailable | Four homepage tests attempted; Chrome ICU initialization failed | Repair/approve supported browser runtime; do not disable browser security. |
| B12-RB-06 | Medium | Android verification unavailable | Gradle reports missing SDK location; Java unresolved | Provide approved JDK and Android SDK paths. |
| B12-RB-07 | Medium | iOS verification unavailable | Windows host | Run on approved macOS/Xcode environment. |
| B12-RB-08 | Medium | Deployment warning inventory remains open | 8 W001, 44 W002 and 5 local security warnings | Resolve schema warnings and verify production HTTPS/cookie/DEBUG settings. |
| B12-RB-09 | Medium | Legal/privacy approval | No production approval evidence | Obtain founder/legal approval for retention, privacy and release scope. |
