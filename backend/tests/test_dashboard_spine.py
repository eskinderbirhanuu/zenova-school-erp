"""The shared dashboard spine: period numbering, day statuses, rank, behaviour.

Pure-function tests so the spine's rules stay pinned without a live database.
"""
from datetime import date, time

from app.api.v1.endpoints import director as director_endpoint
from app.services import behavior_service, rank_service, timetable_service


class _Entry:
    def __init__(self, start, end=None):
        self.start_time = start
        self.end_time = end or start


def test_period_numbers_follow_the_clock():
    entries = [_Entry(time(9, 0)), _Entry(time(8, 0)), _Entry(time(8, 0)), _Entry(time(10, 0))]
    assert timetable_service.period_numbers(entries) == {
        time(8, 0): 1,
        time(9, 0): 2,
        time(10, 0): 3,
    }


def test_statuses_mark_one_current_and_one_next():
    keys = [
        (1, time(8, 0), time(8, 45)),
        (2, time(9, 0), time(9, 45)),
        (3, time(10, 0), time(10, 45)),
        (4, time(11, 0), time(11, 45)),
    ]
    statuses = timetable_service._statuses(keys, time(9, 10))
    assert statuses == {1: "past", 2: "current", 3: "next", 4: "upcoming"}


def test_statuses_before_the_day_starts_mark_the_first_as_next():
    keys = [(1, time(8, 0), time(8, 45)), (2, time(9, 0), time(9, 45))]
    assert timetable_service._statuses(keys, time(7, 0)) == {1: "next", 2: "upcoming"}


def test_summary_names_the_running_period_and_the_next():
    periods = [
        {"status": "past", "subject": "Civics"},
        {"status": "current", "subject": "Maths"},
        {"status": "next", "subject": "English"},
        {"status": "upcoming", "subject": "Sport"},
    ]
    summary = timetable_service.summarize(periods)
    assert summary["total"] == 4
    assert summary["past"] == 1
    assert summary["current"]["subject"] == "Maths"
    assert summary["next"]["subject"] == "English"


def test_behaviour_points_defaults_per_category_and_accept_an_override():
    assert behavior_service.points_for("positive") == 1
    assert behavior_service.points_for("neutral") == 0
    assert behavior_service.points_for("warning") == -1
    assert behavior_service.points_for("negative") == -3
    assert behavior_service.points_for("negative", 5) == 5
    assert behavior_service.points_for("unknown") == 0


def test_ranks_are_per_section_with_ties_sharing_a_place():
    rows = [
        {"name": "Dawit", "total": 70.0},
        {"name": "Hanna", "total": 80.0},
        {"name": "Abel", "total": 90.0},
        {"name": "Mimi", "total": 80.0},
    ]
    rank_service.assign_ranks(rows)
    assert [row["name"] for row in rows] == ["Abel", "Hanna", "Mimi", "Dawit"]
    assert [row["rank"] for row in rows] == [1, 2, 2, 4]


def test_the_director_date_parameter_falls_back_to_today():
    assert director_endpoint._day(None) == date.today()
    assert director_endpoint._day("2026-10-10") == date(2026, 10, 10)
    assert director_endpoint._day("not-a-date") == date.today()
