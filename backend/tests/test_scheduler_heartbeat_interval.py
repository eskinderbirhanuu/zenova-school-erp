"""The heartbeat schedule and the heartbeat rule must be the same interval.

The cron was hard-coded to every 6 hours while `run_heartbeat_if_due` used
`HEARTBEAT_INTERVAL_HOURS = 1`, so a school reported at most four hours late and
an operator watching "last seen" saw healthy schools as silent.
"""
from app.core import scheduler
from app.core.constants import HEARTBEAT_INTERVAL_HOURS


def test_heartbeat_cron_matches_the_interval_constant():
    trigger = scheduler.heartbeat_trigger()
    assert f"*/{HEARTBEAT_INTERVAL_HOURS}" in str(trigger)
    assert "minute='0'" in str(trigger)


def test_the_interval_is_one_hour():
    # Changing this value is a product decision; the scheduler follows it.
    assert HEARTBEAT_INTERVAL_HOURS == 1
