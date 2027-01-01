"""A whole school signs in from one NAT address: the per-IP login ceiling must
be school-sized, while a single account keeps its own brute-force bucket."""
from app.core import constants
from app.config import get_settings


def test_per_ip_login_ceiling_fits_a_school_behind_one_nat():
    # A school of 400 signing in over a 5-minute window must not be blocked by
    # the per-IP bucket; brute-force protection is per account instead.
    assert constants.LOGIN_RATE_LIMIT_COUNT >= 100


def test_per_ip_failed_attempt_ceiling_is_school_sized():
    settings = get_settings()
    assert settings.brute_force_max_per_ip >= 60


def test_single_account_still_locked_out_after_five_failures():
    settings = get_settings()
    assert settings.brute_force_max_per_id == 5
