import json
import os
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
SOURCE = (ROOT / "deploy/install.sh").read_text(encoding="utf-8")
GIT_BASH = Path("C:/Program Files/Git/bin/bash.exe")
BASH = str(GIT_BASH) if os.name == "nt" and GIT_BASH.exists() else shutil.which("bash")
TEMP_ROOT = Path(os.environ["LOCALAPPDATA"]) / "Temp/opencode" if os.name == "nt" else None


def heredoc(variable: str) -> str:
    match = re.search(r'cat > "\$' + variable + r'" <<\'?EOF\'?\n(.*?)\nEOF', SOURCE, re.S)
    if match is None:
        raise AssertionError(f"Missing {variable} heredoc")
    return match.group(1) + "\n"


def shell(script: str, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    if BASH is None:
        raise AssertionError("Bash is required")
    return subprocess.run(
        [BASH, "--noprofile", "--norc", "-s"],
        input=script,
        text=True,
        capture_output=True,
        env={**os.environ, "BASH_ENV": "", **(env or {})},
        timeout=15,
    )


class InstallerTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory(prefix="installer tests ", dir=TEMP_ROOT)
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        self.compose = self.directory / "compose.yml"
        self.env_file = self.directory / ".env.vps"
        self.compose.write_text(heredoc("COMPOSE_FILE"), encoding="utf-8")
        generated = shell(
            "set -eu\ncat <<EOF\n" + heredoc("ENV_FILE") + "EOF\n",
            {
                "DOMAIN": "school.example.test",
                "DB_PASS": "database-test-password",
                "REDIS_PASS": "redis-test-password",
                "SECRET_KEY": "test-secret-" * 5,
                "MASTER_KEY": "test-master-" * 5,
                "VERSION": "regression-test",
            },
        )
        self.assertEqual(generated.returncode, 0, generated.stderr)
        self.env_file.write_text(generated.stdout, encoding="utf-8")

    def config(self) -> subprocess.CompletedProcess[str]:
        environment = {
            key: value for key, value in os.environ.items()
            if key not in {line.split("=", 1)[0] for line in self.env_file.read_text().splitlines() if "=" in line}
            and not key.startswith("COMPOSE_")
        }
        return subprocess.run(
            ["docker", "compose", "--env-file", str(self.env_file), "-f", str(self.compose),
             "config", "--format", "json"],
            capture_output=True,
            text=True,
            env=environment,
            timeout=30,
        )

    def services(self) -> dict[str, Any]:
        result = self.config()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn("is not set", result.stderr)
        return dict(json.loads(result.stdout)["services"])

    def test_full_installer_bash_syntax(self) -> None:
        self.assertIsNotNone(BASH)
        result = subprocess.run([str(BASH), "-n"], input=SOURCE, text=True, capture_output=True, timeout=15)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_generated_compose_schema_and_healthchecks(self) -> None:
        services = self.services()
        self.assertEqual(set(services), {"db", "redis", "backend", "frontend", "nginx", "sync-worker", "backup-worker"})
        for name in ("db", "redis", "backend", "frontend"):
            with self.subTest(service=name):
                health = services[name]["healthcheck"]
                self.assertIn(health["interval"], ("10s", "30s"))
                self.assertIn(health["timeout"], ("5s", "10s"))
                self.assertIsInstance(health["retries"], int)
        self.assertIn("-d zenova_prod", services["db"]["healthcheck"]["test"][1])
        self.assertEqual(services["frontend"]["environment"]["HOSTNAME"], "0.0.0.0")
        self.assertIn("127.0.0.1", services["frontend"]["healthcheck"]["test"][-1])

    def test_generated_backend_environment_and_entrypoint(self) -> None:
        services = self.services()
        for name in ("backend", "sync-worker"):
            env = services[name]["environment"]
            self.assertEqual(env["REDIS_URL"], "redis://:redis-test-password@redis:6379/0")
            self.assertEqual(env["ENVIRONMENT"], "production")
            self.assertEqual(env["DATABASE_URL"], "postgresql://zenova:database-test-password@db:5432/zenova_prod")
        backend = services["backend"]
        self.assertEqual(backend["entrypoint"], ["uvicorn"])
        self.assertEqual(backend["command"][0], "app.main:app")
        self.assertEqual(backend["environment"]["LICENSE_SERVER_URL"], "https://zenova-license-server-8kzq.onrender.com")
        self.assertEqual(backend["environment"]["MASTER_SETUP_KEY"], "test-master-" * 5)
        self.assertEqual(backend["environment"]["ALLOWED_ORIGINS"], "https://school.example.test")
        self.assertIn("ZENOVA_LICENSE_KEY", backend["environment"])
        self.assertIn("SCHOOL_ID", backend["environment"])
        self.assertEqual(services["frontend"]["image"], "zenova/frontend:regression-test")
        self.assertEqual(services["frontend"]["environment"]["ZENOVA_API_URL"], "http://backend:8000/api/v1")

    def test_missing_required_secrets_rejected(self) -> None:
        original = self.env_file.read_text()
        for key in ("DB_PASSWORD", "REDIS_PASSWORD", "SECRET_KEY"):
            with self.subTest(key=key):
                self.env_file.write_text(re.sub(rf"^{key}=.*$", f"{key}=", original, flags=re.M))
                result = self.config()
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(f"{key} required", result.stderr)

    def test_worker_entrypoints_and_backup_storage(self) -> None:
        services = self.services()
        sync = services["sync-worker"]
        self.assertEqual(sync["entrypoint"], ["python", "-m", "app.workers.sync_worker", "30"])
        self.assertTrue((ROOT / "backend/app/workers/sync_worker.py").is_file())
        backup = services["backup-worker"]
        self.assertEqual(backup["image"], "postgres:16-alpine")
        self.assertEqual(backup["entrypoint"], ["sh", "-ec"])
        self.assertEqual(backup["environment"]["PGPASSWORD"], "database-test-password")
        self.assertEqual(backup["environment"]["PGHOST"], "db")
        self.assertTrue(any(volume["target"] == "/backups" for volume in backup["volumes"]))
        for name in ("sync-worker", "backup-worker"):
            self.assertTrue(services[name]["healthcheck"]["disable"])

    def test_backup_failure_does_not_publish_or_prune(self) -> None:
        backup_script = self.services()["backup-worker"]["command"][0].replace("$$", "$")
        stubs = """
set -eu
pg_dump() { echo dump; return "$DUMP_STATUS"; }
mv() { echo publish; }
find() { echo prune; }
sleep() { exit 0; }
"""
        failed = shell(stubs + backup_script, {"DUMP_STATUS": "9"})
        self.assertEqual(failed.returncode, 9, failed.stderr)
        self.assertEqual(failed.stdout.splitlines(), ["dump"])
        recovered = shell(stubs + backup_script, {"DUMP_STATUS": "0"})
        self.assertEqual(recovered.returncode, 0, recovered.stderr)
        self.assertEqual(recovered.stdout.splitlines(), ["dump", "publish", "prune"])

    def sequence(self, fail_at: int) -> tuple[subprocess.CompletedProcess[str], list[list[str]]]:
        section = SOURCE.split("# Start stack\n", 1)[1]
        harness = """
set -euo pipefail
ENV_FILE='/isolated test/.env.vps'
COMPOSE_FILE='/isolated test/docker-compose.vps.yml'
DOMAIN='school.example.test'
log() { printf '%s\\n' "$*"; }
die() { printf '%s\\n' "$*" >&2; exit 1; }
CALL=0
docker() {
  CALL=$((CALL + 1))
  printf 'CALL' >&2
  printf '\\t%s' "$@" >&2
  printf '\\n' >&2
  if [[ "$CALL" -eq "$FAIL_AT" ]]; then return 17; fi
}
"""
        result = shell(harness + section, {"FAIL_AT": str(fail_at)})
        calls = [line.split("\t")[1:] for line in result.stderr.splitlines() if line.startswith("CALL\t")]
        for call in calls:
            self.assertEqual(call[:5], ["compose", "--env-file", "/isolated test/.env.vps", "-f", "/isolated test/docker-compose.vps.yml"])
        return result, [call[5:] for call in calls]

    def test_startup_sequence_and_container_local_probes(self) -> None:
        result, calls = self.sequence(0)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(len(calls), 6)
        self.assertEqual(calls[0], ["config", "--quiet"])
        self.assertEqual(calls[1], ["up", "-d", "--wait", "--wait-timeout", "120", "db", "redis"])
        self.assertEqual(calls[2], ["run", "--rm", "--no-deps", "-T", "--entrypoint", "alembic", "backend", "upgrade", "head"])
        self.assertEqual(calls[3], ["up", "-d", "--wait", "--wait-timeout", "180"])
        self.assertEqual(calls[4][:4], ["exec", "-T", "backend", "curl"])
        self.assertEqual(calls[4][-1], "http://127.0.0.1:8000/api/v1/health/ready")
        self.assertEqual(calls[5][:4], ["exec", "-T", "frontend", "wget"])
        self.assertIn("Installation complete!", result.stdout)

    def test_every_startup_failure_blocks_success_and_later_commands(self) -> None:
        for fail_at in range(1, 7):
            with self.subTest(fail_at=fail_at):
                result, calls = self.sequence(fail_at)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(len(calls), fail_at)
                self.assertNotIn("School Server Installed", result.stdout)
                self.assertNotIn("Installation complete!", result.stdout)
        recovered, calls = self.sequence(0)
        self.assertEqual(recovered.returncode, 0, recovered.stderr)
        self.assertEqual(len(calls), 6)

    def test_existing_compose_and_nginx_are_preserved(self) -> None:
        (self.directory / "docker-compose.vps.yml").write_text("existing compose\n")
        (self.directory / "nginx.conf").write_text("existing nginx\n")
        section = SOURCE.split("# Copy compose file if not present\n", 1)[1].split("# Start stack\n", 1)[0]
        result = shell('set -eu\ncd "$INSTALL_DIR"\n' + section, {"INSTALL_DIR": self.directory.as_posix()})
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.directory / "docker-compose.vps.yml").read_text(), "existing compose\n")
        self.assertEqual((self.directory / "nginx.conf").read_text(), "existing nginx\n")

    def test_all_operational_compose_calls_load_env(self) -> None:
        for line in SOURCE.splitlines():
            if "docker compose" in line and "compose version" not in line:
                self.assertIn("--env-file", line)
                self.assertIn("$ENV_FILE", line)
                self.assertIn("$COMPOSE_FILE", line)


if __name__ == "__main__":
    unittest.main()
