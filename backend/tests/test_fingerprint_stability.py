"""Regression test: the hardware fingerprint must not change during a run.

Defect (fixed 2026-12-10): every fingerprint component that shells out on
Windows (machine UUID, disk serial, BIOS UUID, last boot time) ran a fresh
``wmic`` subprocess with a 5 s timeout on EVERY call. On a busy machine those
calls sometimes timed out and sometimes did not, so two calls in the same
process produced different fingerprints with the same hardware.

Consequences in production:
  * a licence bound at activation no longer matched at the next verification;
  * the TPM software fallback could not decrypt data it had just sealed
    (its AES key is derived from this fingerprint);
  * `test_bind_license_to_hardware_stores_both_fields` failed intermittently.

The fix caches each OS probe for the process lifetime. These tests fail if the
cache is removed, because a real machine produces the same components twice.
"""
from unittest.mock import patch

from app.services import license_crypto


class TestFingerprintStability:
    def test_repeated_calls_return_the_same_fingerprint(self):
        values = {license_crypto.get_machine_fingerprint() for _ in range(5)}
        assert len(values) == 1, (
            "get_machine_fingerprint() returned different values in one process; "
            "licence binding and TPM sealing both depend on it being stable"
        )

    def test_repeated_component_collection_is_identical(self):
        first = license_crypto.get_fingerprint_components()
        second = license_crypto.get_fingerprint_components()
        assert first == second

    def test_all_declared_components_are_present(self):
        components = license_crypto.get_fingerprint_components()
        for name in license_crypto.FINGERPRINT_COMPONENT_NAMES:
            assert name in components, f"missing fingerprint component: {name}"

    def test_probe_failure_is_cached_as_a_stable_value(self):
        """A failing probe must not alternate between value and empty string."""
        license_crypto._run_probe.cache_clear()
        with patch(
            "app.services.license_crypto.subprocess.run",
            side_effect=TimeoutError("simulated probe timeout"),
        ):
            results = {license_crypto._run_probe(("wmic", "os", "get", "LastBootUpTime")) for _ in range(5)}
        license_crypto._run_probe.cache_clear()
        assert results == {""}

    def test_probe_runs_once_for_repeated_identical_requests(self):
        """The whole point of the cache: one subprocess per distinct probe."""
        license_crypto._run_probe.cache_clear()
        call_count = {"n": 0}

        class FakeResult:
            stdout = "LastBootUpTime\n20261210000000.000000+000\n"

        def fake_run(*args, **kwargs):
            call_count["n"] += 1
            return FakeResult()

        with patch("app.services.license_crypto.subprocess.run", side_effect=fake_run):
            for _ in range(3):
                license_crypto._run_probe(("wmic", "os", "get", "LastBootUpTime"))

        license_crypto._run_probe.cache_clear()
        assert call_count["n"] == 1
