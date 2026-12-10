<<<<<<< HEAD
# Gates: Batch 05B.2A infrastructure recovery

OWNS: HiddenStage/docs/LOCAL_DEVELOPMENT_AND_TESTING_SETUP.md, HiddenStage/docs/BATCH_05B_2A_INFRASTRUCTURE_REPORT.md, HiddenStage/scripts/start-local.ps1, HiddenStage/scripts/infra/**, HiddenStage/tests/infra/**

Scope: Recover and document safe local PostgreSQL, Redis, startup, and independent browser-test infrastructure without touching remote infrastructure or messaging architecture.

- [x] G1: Local runtime guard and startup workflow fail closed for remote database and Redis targets
  CHECK: node HiddenStage/scripts/infra/verify-infrastructure-artifacts.mjs
  EXPECT: INFRA_ARTIFACTS_PASS
  EVIDENCE: automatic-evidence=v1; definition-sha256=b4e48f7360738e6123c72e97369864531876d6532a3b62d5ad71305a4a04d540; exit=0; EXPECT=matched; output-sha256=46fff049e2fae044147dcdc2981f13b140257b4ef818a28c6b2350313c480f95; output-bytes=21; shell=C:\WINDOWS\system32\cmd.exe; cwd=C:\Users\ishik\Desktop\HiddenStagefinal; path=e831faa9f577/26 entries

- [ ] G2: Local PostgreSQL and Django isolated-database checks are executed and recorded honestly
  CHECK: node HiddenStage/scripts/infra/run-postgres-smoke.mjs
  EXPECT: POSTGRES_SMOKE_PASS
  EVIDENCE: pending

- [ ] G3: Local Redis checks and adapter safety are executed and recorded honestly
  CHECK: node HiddenStage/scripts/infra/run-redis-smoke.mjs
  EXPECT: REDIS_SMOKE_PASS
  EVIDENCE: pending

- [ ] G4: Independent Playwright browser-context harness is implemented and validated
  CHECK: node HiddenStage/scripts/infra/run-browser-smoke.mjs
  EXPECT: BROWSER_CONTEXT_SMOKE_PASS
  EVIDENCE: pending

- [x] G5: Setup and infrastructure report document every matrix result, owner action, and safety restriction
  CHECK: node HiddenStage/scripts/infra/verify-infrastructure-report.mjs
  EXPECT: INFRA_REPORT_PASS
  EVIDENCE: automatic-evidence=v1; definition-sha256=1181e7d7b92afc333104fc3804b3a1c526f543506fb0b4b65d425a26f63ccaa8; exit=0; EXPECT=matched; output-sha256=5d29fc7e36ffdf9ae07c20387522902e04c73478979deb13bc3ad3276f52b029; output-bytes=18; shell=C:\WINDOWS\system32\cmd.exe; cwd=C:\Users\ishik\Desktop\HiddenStagefinal; path=e831faa9f577/26 entries
=======
﻿# Gates: Required registration username

OWNS: hiddenstage-backend/apps/accounts/serializers.py, hiddenstage-backend/apps/accounts/tests.py, hiddenstage-frontend/src/features/auth/AuthPages.tsx

Scope: Require a valid unique username during account registration across UI and API while keeping username checks aligned.

- [x] G1: Backend rejects missing and invalid registration usernames and accepts a normalized available username.
  CHECK: python manage.py test apps.accounts.tests.RegistrationTests --verbosity 1
  EXPECT: OK
  CWD: hiddenstage-backend
  EVIDENCE: automatic-evidence=v1; definition-sha256=deedd4c392afcabe7e3c5bc47ed4329ca25df926c8a97a040082a8d7eb82cf76; exit=0; EXPECT=matched; output-sha256=b77218c99a863cfbbfd958e5d4ac4440de4f3eb406f40b020880f8a0fe34899c; output-bytes=1868; shell=C:\WINDOWS\system32\cmd.exe; cwd=C:\Users\ishik\Desktop\HiddenStagefinal\HiddenStage\hiddenstage-backend; path=4abc986235eb/26 entries

- [x] G2: Frontend TypeScript compiles with required username validation.
  CHECK: npm run typecheck
  EXPECT: > tsc -b
  CWD: hiddenstage-frontend
  EVIDENCE: automatic-evidence=v1; definition-sha256=9c845342df7a54ae531a63ea160770fca46403fd48c7c9a35750685b4b762a4e; exit=0; EXPECT=matched; output-sha256=7793e9a2e3816fd9510a59a616ef1fb60c9647697e6d3b050f92e3323404f3ad; output-bytes=50; shell=C:\WINDOWS\system32\cmd.exe; cwd=C:\Users\ishik\Desktop\HiddenStagefinal\HiddenStage\hiddenstage-frontend; path=4abc986235eb/26 entries

>>>>>>> 0d03b057a5e738551cb841a068d531756e13f517
