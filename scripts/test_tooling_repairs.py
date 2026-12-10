import os
import re
import shutil
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[1]
CHECKER = ROOT / "scripts" / "check_migrations.py"
COMPOSE = ROOT / "deploy" / "docker-compose.vps.yml"
WORKFLOW = ROOT / ".github" / "workflows" / "license-server-ci.yml"


def run_checker(directory: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(CHECKER), str(directory)], capture_output=True, text=True, timeout=30
    )


def migration(directory: Path, name: str, source: str) -> None:
    (directory / f"{name}.py").write_text(source, encoding="utf-8")


def test_merge_dependencies_annotations_and_no_imports(tmp_path: Path) -> None:
    migration(tmp_path, "base", "revision: str = 'root0'\ndown_revision = None\nraise RuntimeError('must not import')")
    migration(tmp_path, "left", "revision = 'left'\ndown_revision: str = 'root0'\nbranch_labels = ('other',)")
    migration(tmp_path, "right", 'revision = "right"\ndown_revision = "root0"\ndepends_on = ["other"]')
    migration(tmp_path, "merge", "revision = 'merge'\ndown_revision = ('left', 'right')\ndepends_on = ('root0',)")
    result = run_checker(tmp_path)
    assert result.returncode == 0, result.stderr
    assert "OK: 4 migrations" in result.stdout
    assert "HEADS: merge" in result.stdout


@pytest.mark.parametrize(
    ("sources", "error"),
    [
        (["revision = 'base'\ndown_revision = None"], "reserved revision"),
        (["revision = 'a'\ndown_revision = 'missing'"], "missing parent"),
        (["revision = 'a'\ndown_revision = None\ndepends_on = ('missing',)"], "missing dependency"),
        (["revision = 'a'\ndown_revision = None"] * 2, "Duplicate revision"),
        (["revision = 'a'\ndown_revision = 'a'"], "self-loop"),
        (["revision = 'a'\ndown_revision = None\ndepends_on = 'a'"], "self-loop"),
        (["revision = 'a'\ndown_revision = 'b'", "revision = 'b'\ndown_revision = 'a'"], "Cycle"),
        (["revision = 'a'\ndown_revision = None\ndepends_on = 'b'", "revision = 'b'\ndown_revision = None\ndepends_on = 'a'"], "cycle"),
        (["revision = 'a'\ndown_revision = None\ndepends_on = 'b'", "revision = 'b'\ndown_revision = 'a'"], "cycle"),
        (["revision = 'a'\ndown_revision = None", "revision = 'b'\ndown_revision = ('a', 'missing')"], "missing parent"),
        (["revision = 'a'\ndown_revision = None", "revision = 'b'\ndown_revision = None\ndepends_on = ('a', 'missing')"], "missing dependency"),
        (["revision = 'a'"], "missing down_revision"),
        (["down_revision = None"], "missing revision"),
        (["revision = 12\ndown_revision = None"], "nonempty string"),
        (["revision = 'a'\ndown_revision = 12"], "expected None"),
        (["revision = 'a'\ndown_revision = ('b', 'b')"], "duplicate references"),
        (["revision = 'a'\ndown_revision = None\ndepends_on = ['']"], "expected None"),
        (["revision = 'a'\nrevision = 'b'\ndown_revision = None"], "repeated revision"),
        (["revision = get_revision()\ndown_revision = None"], "must be a literal"),
        (["revision = 'a'\ndown_revision = ("], "never closed"),
        (["revision = 'a'\ndown_revision = None\nbranch_labels = 'same'", "revision = 'b'\ndown_revision = None\nbranch_labels = 'same'"], "already used"),
    ],
)
def test_invalid_graph_fails(tmp_path: Path, sources: list[str], error: str) -> None:
    for index, source in enumerate(sources):
        migration(tmp_path, str(index), source)
    result = run_checker(tmp_path)
    assert result.returncode == 1
    assert "BROKEN:" in result.stderr
    assert error.lower() in result.stderr.lower()
    assert "Traceback" not in result.stderr


def test_empty_or_missing_directory_fails(tmp_path: Path) -> None:
    assert run_checker(tmp_path).returncode == 1
    assert run_checker(tmp_path / "missing").returncode == 1


def test_valid_multiple_heads_are_reported(tmp_path: Path) -> None:
    migration(tmp_path, "base", "revision = 'root0'\ndown_revision = None")
    migration(tmp_path, "a", "revision = 'a'\ndown_revision = 'root0'")
    migration(tmp_path, "b", "revision = 'b'\ndown_revision = 'root0'")
    result = run_checker(tmp_path)
    assert result.returncode == 0, result.stderr
    assert "HEADS: a, b" in result.stdout


@pytest.fixture
def bash() -> str:
    git_bash = Path("C:/Program Files/Git/bin/bash.exe")
    executable = str(git_bash) if git_bash.exists() else shutil.which("bash")
    if not executable:
        pytest.skip("bash is required for isolated shell tests")
    return executable


def shell(
    bash: str, command: str, directory: Path, env: dict[str, str] | None = None
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [bash, "--noprofile", "--norc", "-c", command],
        cwd=directory,
        env=env,
        capture_output=True,
        text=True,
        timeout=30,
    )


def backup_script() -> str:
    entrypoint = yaml.safe_load(COMPOSE.read_text(encoding="utf-8"))["services"]["backup-worker"]["entrypoint"]
    assert entrypoint[:2] == ["/bin/sh", "-c"]
    script = entrypoint[2]
    assert isinstance(script, str)
    return script.replace("$$", "$")


def workflow_script() -> str:
    workflow = yaml.safe_load(WORKFLOW.read_text(encoding="utf-8"))
    script = next(step["run"] for step in workflow["jobs"]["test"]["steps"] if step.get("name") == "Run tests")
    assert isinstance(script, str)
    return script


@pytest.mark.parametrize("script", [backup_script, workflow_script])
def test_bash_syntax(bash: str, script: Callable[[], str], tmp_path: Path) -> None:
    result = subprocess.run(
        [bash, "-n"], input=script(), capture_output=True, text=True, cwd=tmp_path, timeout=30
    )
    assert result.returncode == 0, result.stderr


@pytest.mark.parametrize("failure", ["none", "dump", "rename", "mktemp"])
def test_backup_atomic_publication_and_retention(bash: str, tmp_path: Path, failure: str) -> None:
    backups = tmp_path / "backups"
    backups.mkdir()
    stale = backups / "zenova_old.sql"
    stale.write_text("old successful backup", encoding="utf-8")
    unrelated = backups / "unrelated.sql"
    unrelated.write_text("not ours", encoding="utf-8")
    for path in (stale, unrelated):
        os.utime(path, (1, 1))
    setup = '''
        pg_dump() {
          [ "$PGPASSWORD" = "$DB_PASSWORD" ] || exit 91
          while [ "$#" -gt 0 ]; do
            if [ "$1" = "-f" ]; then shift; output=$1; break; fi
            shift
          done
          case "$output" in *.sql) exit 92 ;; esac
          printf 'complete SQL' > "$output"
        }
        sleep() { exit 0; }
    '''
    if failure == "dump":
        setup += '\npg_dump() { for output; do :; done; printf partial > "$output"; return 1; }\n'
    elif failure == "rename":
        setup += "\nmv() { return 1; }\n"
    elif failure == "mktemp":
        setup += "\nmktemp() { return 1; }\n"
    env = dict(os.environ, DB_USER="dummy", DB_NAME="dummy", DB_PASSWORD="dummy $p'a:ss@word")
    command = setup + backup_script().replace("/backups/", "./backups/").replace("find /backups", "find ./backups")
    result = shell(bash, command, tmp_path, env)
    assert result.returncode == 0, result.stderr
    assert unrelated.exists()
    assert all(path.suffix == ".sql" for path in backups.iterdir())
    if failure == "none":
        assert not stale.exists()
        published = list(backups.glob("zenova_*.sql"))
        assert len(published) == 1
        assert re.fullmatch(r"zenova_\d{8}_\d{6}_[A-Za-z0-9]+\.sql", published[0].name)
        assert published[0].read_text() == "complete SQL"
        result = shell(bash, command, tmp_path, env)
        assert result.returncode == 0, result.stderr
        assert len(list(backups.glob("zenova_*.sql"))) == 2
    else:
        assert stale.read_text() == "old successful backup"
        assert list(backups.glob("zenova_*.sql")) == [stale]
        assert "retention skipped" in result.stderr
        result = shell(bash, (
            'pg_dump() { for output; do :; done; printf recovered > "$output"; }; sleep() { exit 0; };\n'
            + backup_script().replace("/backups/", "./backups/").replace("find /backups", "find ./backups")
        ), tmp_path, env)
        assert result.returncode == 0, result.stderr
        assert not stale.exists()
        assert len(list(backups.glob("zenova_*.sql"))) == 1


@pytest.mark.parametrize("exit_code", [0, 1, 5])
def test_ci_preserves_pytest_status_and_isolates_modules(bash: str, tmp_path: Path, exit_code: int) -> None:
    (tmp_path / "tests").mkdir()
    for name in ("test_a.py", "test_b.py"):
        (tmp_path / "tests" / name).touch()
    command = f'''
        python() {{
          [ "$1 $2" = "-m pytest" ] || exit 92
          case "$DATABASE_URL" in sqlite:///*/license_ci.db) ;; *) exit 93 ;; esac
          printf '%s\\n' "$3" >> invocations
          return {exit_code}
        }}
    ''' + workflow_script()
    result = shell(bash, command, tmp_path)
    assert result.returncode == exit_code, result.stderr
    calls = (tmp_path / "invocations").read_text().splitlines()
    assert calls == (["tests/test_a.py", "tests/test_b.py"] if exit_code == 0 else ["tests/test_a.py"])


def test_ci_missing_tests_fail(bash: str, tmp_path: Path) -> None:
    result = shell(bash, "python() { return 4; };\n" + workflow_script(), tmp_path)
    assert result.returncode == 4
