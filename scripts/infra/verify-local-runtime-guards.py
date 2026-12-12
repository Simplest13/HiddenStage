"""Offline assertions for local-runtime safety; never opens a network socket."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
# Prefer an explicitly supplied interpreter, otherwise verify with the
# interpreter that invoked this guard. A stale optional venv must not turn a
# valid isolated-runtime check into an import failure.
PYTHON = Path(os.environ.get("HIDDENSTAGE_PYTHON", sys.executable))
SETUP = "import os; os.environ['DJANGO_SETTINGS_MODULE']='config.settings'; import django; django.setup()"


def run(extra: dict[str, str | None]) -> tuple[int, str]:
    env = os.environ.copy()
    env.update(
        {
            "DJANGO_DEBUG": "1",
            "HIDDENSTAGE_LOCAL_RUNTIME": "1",
            "DATABASE_URL": "",
            "DATABASE_URL_UNPOOLED": "",
            "POSTGRES_HOST": "127.0.0.1",
            "POSTGRES_PORT": "5432",
            "POSTGRES_DB": "hiddenstage_local_dev",
            "POSTGRES_USER": "hiddenstage_local",
            "HIDDENSTAGE_REDIS_URL": "",
        }
    )
    for key, value in extra.items():
        if value is None:
            env.pop(key, None)
        else:
            env[key] = value
    args = [str(PYTHON), "-c", SETUP]
    if env.get("PROBE_AS_TEST_RUN") == "1":
        args.append("test")
    result = subprocess.run(
        args,
        cwd=ROOT / "hiddenstage-backend",
        env=env,
        capture_output=True,
        text=True,
        timeout=15,
    )
    return result.returncode, result.stdout + result.stderr


def expect_rejected(name: str, extra: dict[str, str], phrase: str) -> None:
    code, output = run(extra)
    if code == 0 or phrase not in output:
        raise AssertionError(f"{name} was not rejected for the expected reason: {output[-500:]}")
    print(f"PASS {name}: {phrase}")


expect_rejected("explicit DJANGO_ENV_FILE", {"DJANGO_ENV_FILE": "C:/does-not-matter.env"}, "DJANGO_ENV_FILE must be empty")
expect_rejected("remote PostgreSQL", {"DATABASE_URL": "postgresql://redacted@remote.invalid/db"}, "loopback database target")
expect_rejected("remote TEST_DATABASE_URL", {"TEST_DATABASE_URL": "postgresql://redacted@remote.invalid/test", "PROBE_AS_TEST_RUN": "1"}, "remote database")
expect_rejected("remote Redis", {"HIDDENSTAGE_REDIS_URL": "redis://remote.invalid:6379/15"}, "loopback Redis target")

code, output = run({"DJANGO_ENV_FILE": ""})
if code != 0:
    raise AssertionError(f"explicit local target was not accepted: {output[-500:]}")
print("PASS explicit local targets: local-runtime settings import accepted")
print("LOCAL_RUNTIME_GUARDS_PASS")
