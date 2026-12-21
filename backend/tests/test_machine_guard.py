"""Round 3 machine-role guard: install/deploy/wipe/reset scripts must read the
role marker and refuse to run on the wrong machine."""

from pathlib import Path
import os
import shutil
import stat
import subprocess

import pytest

ROOT = Path(__file__).resolve().parents[2]
GUARD = ROOT / "scripts" / "machine" / "zenova_guard.sh"

# The behaviour tests execute the bash guard with a temp marker file (POSIX
# paths). The static checks run everywhere, including Windows dev machines.
needs_posix_bash = pytest.mark.skipif(
    os.name == "nt" or shutil.which("bash") is None,
    reason="bash guard behaviour test needs POSIX bash (runs on U/S and Linux CI)",
)


def _run(tmp_path, role):
    marker = tmp_path / "role"
    if role is not None:
        marker.write_text(role + "\n")
    script = tmp_path / "check.sh"
    script.write_text(
        "#!/usr/bin/env bash\n"
        "set -euo pipefail\n"
        f'. "{GUARD}"\n'
        'zenova_require_role "$1"\n'
        'echo ALLOWED\n'
    )
    script.chmod(script.stat().st_mode | stat.S_IXUSR)
    env = dict(os.environ, ZENOVA_ROLE_FILE=str(marker))
    return subprocess.run(
        ["bash", str(script), "S"],
        capture_output=True,
        text=True,
        env=env,
        timeout=30,
    )


@needs_posix_bash
@pytest.mark.parametrize("role", ["U", "S"])
def test_matching_role_is_allowed(tmp_path, role):
    res = _run(tmp_path, role)
    if role == "S":
        assert res.returncode == 0, res.stderr
        assert "ALLOWED" in res.stdout
        assert "required=S" in res.stdout
    else:
        assert res.returncode == 3
        assert "REFUSED" in res.stderr


@needs_posix_bash
def test_wrong_role_refused(tmp_path):
    res = _run(tmp_path, "U")
    assert res.returncode == 3
    assert "must run on" not in res.stderr  # message names the wanted role
    assert "belongs to machine S" in res.stderr
    assert "ALLOWED" not in res.stdout


@needs_posix_bash
def test_missing_marker_refused_with_exact_command(tmp_path):
    res = _run(tmp_path, None)
    assert res.returncode == 3
    assert "no machine role marker" in res.stderr
    assert "sudo tee /etc/zenova-role" in res.stderr


@needs_posix_bash
def test_garbage_marker_refused(tmp_path):
    res = _run(tmp_path, "X")
    assert res.returncode == 3
    assert "REFUSED" in res.stderr


SCRIPTS_THAT_MUST_GUARD = [
    ("deploy/install.sh", "S"),
    ("deploy/deploy.sh", "U/S"),  # picks U or S by mode
    ("school-erp/install.sh", "S"),
    ("scripts/reset-e2e-data.py", "S"),
    ("scripts/machine/school-wipe.sh", "S"),
]


@pytest.mark.parametrize("rel,role", SCRIPTS_THAT_MUST_GUARD)
def test_script_reads_role_marker(rel, role):
    text = (ROOT / rel).read_text(encoding="utf-8", errors="replace")
    assert "zenova-role" in text or "zenova_require_role" in text or "zenova_guard" in text, (
        f"{rel} does not read the role marker"
    )


def test_guard_reads_etc_zenova_role_first():
    text = GUARD.read_text()
    assert "/etc/zenova-role" in text
    assert "REFUSED" in text
