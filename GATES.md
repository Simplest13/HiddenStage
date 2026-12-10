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
