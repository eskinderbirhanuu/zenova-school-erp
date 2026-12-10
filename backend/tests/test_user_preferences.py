"""Tests for the per-user preferences endpoints (GET/PUT /users/me/preferences)
— UI audit F1-B cross-device theme sync. The stored blob is a JSON dict on
users.preferences; GET reads it defensively, PUT merges a partial validated
body and persists it."""
import json
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.api.v1.endpoints.users import get_my_preferences, update_my_preferences
from app.schemas.user import UserPreferencesUpdate


def _make_user(preferences=None):
    user = MagicMock()
    user.id = "user-1"
    user.preferences = preferences
    return user


def _db_with_user(user):
    db = MagicMock()
    # db.query(User).filter(...).first() → user: chain filter() to itself so
    # .first() hits the configured return.
    q = db.query.return_value
    q.filter.return_value = q
    q.first.return_value = user
    return db


class TestGetMyPreferences:
    def test_returns_stored_preferences(self):
        user = _make_user(preferences=json.dumps({"theme": "ocean", "surface": "glass"}))
        assert get_my_preferences(current_user=user) == {"theme": "ocean", "surface": "glass"}

    def test_null_preferences_returns_empty_dict(self):
        assert get_my_preferences(current_user=_make_user(preferences=None)) == {}

    def test_invalid_json_returns_empty_dict(self):
        assert get_my_preferences(current_user=_make_user(preferences="not-json")) == {}

    def test_non_dict_json_returns_empty_dict(self):
        assert get_my_preferences(current_user=_make_user(preferences='["theme"]')) == {}


class TestUpdateMyPreferences:
    def test_sets_theme_and_merges_with_existing(self):
        user = _make_user(preferences=json.dumps({"theme": "day"}))
        db = _db_with_user(user)
        result = update_my_preferences(
            UserPreferencesUpdate(theme="ocean", surface="glass"), db=db, current_user=user
        )
        assert result == {"theme": "ocean", "surface": "glass"}
        assert json.loads(user.preferences) == {"theme": "ocean", "surface": "glass"}
        db.commit.assert_called_once()

    def test_partial_update_keeps_other_keys(self):
        user = _make_user(preferences=json.dumps({"theme": "mint", "surface": "clay"}))
        db = _db_with_user(user)
        result = update_my_preferences(UserPreferencesUpdate(theme="sky"), db=db, current_user=user)
        assert result == {"theme": "sky", "surface": "clay"}
        assert json.loads(user.preferences) == {"theme": "sky", "surface": "clay"}

    def test_sets_preferences_when_none_stored(self):
        user = _make_user(preferences=None)
        db = _db_with_user(user)
        result = update_my_preferences(UserPreferencesUpdate(theme="forest"), db=db, current_user=user)
        assert result == {"theme": "forest"}
        assert json.loads(user.preferences) == {"theme": "forest"}

    def test_invalid_theme_rejected(self):
        db = _db_with_user(_make_user())
        with pytest.raises(HTTPException) as exc:
            update_my_preferences(UserPreferencesUpdate(theme="rainbow"), db=db, current_user=_make_user())
        assert exc.value.status_code == 422
        db.commit.assert_not_called()

    def test_invalid_surface_rejected(self):
        db = _db_with_user(_make_user())
        with pytest.raises(HTTPException) as exc:
            update_my_preferences(UserPreferencesUpdate(surface="velvet"), db=db, current_user=_make_user())
        assert exc.value.status_code == 422
        db.commit.assert_not_called()

    def test_unknown_keys_rejected(self):
        with pytest.raises(ValidationError):
            UserPreferencesUpdate(theme="day", color_scheme="dark")

    def test_user_not_found_404(self):
        db = MagicMock()
        q = db.query.return_value
        q.filter.return_value = q
        q.first.return_value = None
        with pytest.raises(HTTPException) as exc:
            update_my_preferences(
                UserPreferencesUpdate(theme="day"), db=db, current_user=_make_user()
            )
        assert exc.value.status_code == 404
        db.commit.assert_not_called()
