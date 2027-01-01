"""A whole school signs in from one NAT address: the per-IP login ceiling must
be school-sized, while a single account keeps its own brute-force bucket.

The thresholds asserted here are the code defaults (`Settings.model_fields`),
not the loaded `.env`: a deployment may raise a limit deliberately, and this
test guards the shipped default a new install receives.
"""
from app.core import constants
from app.config import Settings


def test_per_ip_login_ceiling_fits_a_school_behind_one_nat():
    # A school of 400 signing in over a 5-minute window must not be blocked by
    # the per-IP bucket; brute-force protection is per account instead.
    assert constants.LOGIN_RATE_LIMIT_COUNT >= 100


def test_per_ip_failed_attempt_ceiling_is_school_sized():
    assert Settings.model_fields["brute_force_max_per_ip"].default >= 60


def test_single_account_still_locked_out_after_five_failures():
    assert Settings.model_fields["brute_force_max_per_id"].default == 5
