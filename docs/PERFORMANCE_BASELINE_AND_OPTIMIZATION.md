# Batch 11 Performance Baseline and Optimization

## Backend measurements

Measured with synthetic SQLite data and `CaptureQueriesContext`:

| Endpoint | Dataset | Before | After | Result |
|---|---:|---:|---:|---|
| `/api/v1/admin/customers/` | 40 customers | 42 queries | 2 queries | N+1 corrected |
| `/api/v1/admin/overview/` | 12 customers | Not previously instrumented | 25 queries | Bounded guard added |

The synthetic endpoint guard also measured: customer dashboard **11 queries / 4,071 bytes**, provider discovery **4 / 417**, manager opportunities **5 / 2**, manager invitations **3 / 2**, quotation comparison **2 / 2**, and commitment list **1 / 52**. Each completed with an allowed 200/204 response and remained below the 100-query ceiling.

The customer-list fix uses `Prefetch` with active representatives and their users. No migration or dependency was introduced.

## Frontend measurement

The production build completed successfully. The largest JavaScript asset was `index-DsD1vQtv.js` at 523,442 raw bytes and 119.99 kB gzip; `AdminPages-Bz-XqQoz.js` was 50,632 raw bytes and 9.84 kB gzip. Vite retains its existing greater-than-500 kB warning. No speculative bundle rewrite was made without a reproducible route dependency baseline.

SQLite measurements are not PostgreSQL production benchmarks, and no Lighthouse or Core Web Vitals claim is made.
