"""A key issued here must be usable at the school, so the request carries the school.

The school installer learns nothing from a bare key: it needs the school code to
bind and the school name to create its own record. The Control Center therefore
sends both when it asks the licence authority for a key.
"""
from unittest.mock import AsyncMock, patch

import pytest

from app.models.customer import Customer
from app.models.license import License


def _payload(**overrides):
    payload = {
        "name": "Authority Binding School",
        "domain": "authority-binding.example.com",
        "email": "admin@authority-binding.example.com",
        "school_code": "BIND1",
        "license_type": "main",
        "plan": "standard",
        "seats": 25,
        "expires_at": "2027-06-30T23:59:59Z",
    }
    payload.update(overrides)
    return payload


def test_school_code_and_name_travel_with_the_licence_request(client, admin_token):
    fake = AsyncMock(return_value={"key": "ZNV-M-BINDING-CONTRACT-0001"})
    with patch("app.api.v1.endpoints.customers.generate_license_on_server", fake):
        resp = client.post(
            "/api/v1/customers/school-with-license",
            json=_payload(),
            headers={"Authorization": f"Bearer {admin_token}"},
        )
    assert resp.status_code == 200, resp.text
    kwargs = fake.await_args.kwargs
    assert kwargs["school_code"] == "BIND1"
    assert kwargs["school_name"] == "Authority Binding School"
    assert kwargs["max_users"] == 25
    assert kwargs["valid_until"] == "2027-06-30T23:59:59Z"


def test_the_response_states_the_licence_status(client, admin_token):
    """The page that just issued the key must not show 'unknown'."""
    fake = AsyncMock(return_value={"key": "ZNV-M-BINDING-CONTRACT-0002"})
    with patch("app.api.v1.endpoints.customers.generate_license_on_server", fake):
        resp = client.post(
            "/api/v1/customers/school-with-license",
            json=_payload(domain="authority-binding-2.example.com", school_code="BIND2"),
            headers={"Authorization": f"Bearer {admin_token}"},
        )
    assert resp.status_code == 200, resp.text
    assert resp.json()["customer"]["license_status"] == "active"
