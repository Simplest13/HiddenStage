# Operations Bootstrap Gates

- [ ] G1: checkpoint commit is the declared activation baseline
  CHECK: git rev-parse HEAD
  EXPECT: a9d61b1332b550bd38df854262b9c3d07310d7a7
  EVIDENCE: pending

- [ ] G2: both implementation worktrees exist from the checkpoint
  CHECK: git worktree list
  EXPECT: infra-05b2a and batch-06
  EVIDENCE: pending

- [ ] G3: persistent instructions and registry exist
  CHECK: node -e "const fs=require('fs'); if(!fs.existsSync('AGENTS.md')||!fs.existsSync('docs/ENGINEERING_TASK_REGISTRY.md')) process.exit(1); console.log('OPERATING_SYSTEM_PRESENT')"
  EXPECT: OPERATING_SYSTEM_PRESENT
  EVIDENCE: pending

- [ ] G4: prohibited external access remains disabled
  EVIDENCE: pending
