"""Regression tests for Control Center updates upload + customer delete guard.

Covers:
1. Updates upload accepts multipart form fields (the frontend submits FormData).
   Previously the endpoint declared version/changelog as *query* params, so
   every UI upload failed with 422.
2. Update package download is admin-only.
3. delete_customer refuses (409) to delete a school that still has licenses —
   License.customer_id has no DB cascade, so the delete would otherwise
   IntegrityError or orphan license history.
"""
import io

import pytest


def _admin_headers(token):
    return {"Authorization": f"Bearer {token}"}


def _create_customer(client, admin_token, name="Test School", domain=None, code=None):
    suffix = name.lower().replace(" ", "-")
    resp = client.post(
        "/api/v1/customers",
        json={
            "name": name,
            "domain": domain or f"{suffix}.example.com",
            "email": f"admin@{suffix}.example.com",
            "school_code": code or f"SCH-{suffix.upper()[:8]}",
        },
        headers=_admin_headers(admin_token),
    )
    assert resp.status_code in (200, 201), resp.text
    return resp.json()


def _create_license(client, admin_token, customer_id):
    resp = client.post(
        "/api/v1/licenses",
        json={
            "customer_id": customer_id,
            "license_type": "main",
            "plan": "standard",
            "seats": 100,
            "expires_at": "2099-01-01T00:00:00Z",
        },
        headers=_admin_headers(admin_token),
    )
    assert resp.status_code in (200, 201), resp.text
    return resp.json()


class TestUpdatesUpload:
    def test_upload_accepts_multipart_form_fields(self, client, admin_token):
        """Frontend submits FormData; the endpoint must read Form fields."""
        resp = client.post(
            "/api/v1/updates",
            data={
                "version": "9.9.9-test",
                "changelog": "regression test upload",
                "is_mandatory": "true",
                "min_version": "1.0.0",
            },
            files={"file": ("zenova-9.9.9-test.tar.gz", io.BytesIO(b"fake-package-bytes"), "application/gzip")},
            headers=_admin_headers(admin_token),
        )
        assert resp.status_code == 200, resp.text
        data = resp.json()
        assert data["version"] == "9.9.9-test"
        assert data["checksum"]  # sha256 recorded

        listed = client.get("/api/v1/updates", headers=_admin_headers(admin_token)).json()
        assert any(u["version"] == "9.9.9-test" for u in listed)

    def test_upload_duplicate_version_rejected(self, client, admin_token):
        payload = {
            "data": {"version": "9.9.8-test", "changelog": "", "min_version": "1.0.0"},
            "files": {"file": ("u.tar.gz", io.BytesIO(b"x"), "application/gzip")},
            "headers": _admin_headers(admin_token),
        }
        assert client.post("/api/v1/updates", **payload).status_code == 200
        assert client.post("/api/v1/updates", **payload).status_code == 400

    def test_upload_requires_auth(self, client):
        resp = client.post(
            "/api/v1/updates",
            data={"version": "1.2.3"},
            files={"file": ("u.tar.gz", io.BytesIO(b"x"), "application/gzip")},
        )
        assert resp.status_code == 401

    def test_download_requires_auth(self, client, admin_token):
        client.post(
            "/api/v1/updates",
            data={"version": "9.9.7-test"},
            files={"file": ("u.tar.gz", io.BytesIO(b"x"), "application/gzip")},
            headers=_admin_headers(admin_token),
        )
        updates = client.get("/api/v1/updates", headers=_admin_headers(admin_token)).json()
        target = next(u for u in updates if u["version"] == "9.9.7-test")
        assert client.get(f"/api/v1/updates/{target['id']}/download").status_code == 401


class TestLatestVersionSelection:
    """`/updates/latest` must compare versions numerically and serve the
    highest version, not the most recently uploaded one."""

    def _upload(self, client, admin_token, version, min_version="0.0.0"):
        import io
        resp = client.post(
            "/api/v1/updates",
            data={"version": version, "changelog": "", "min_version": min_version},
            files={"file": ("u.tar.gz", io.BytesIO(b"x"), "application/gzip")},
            headers=_admin_headers(admin_token),
        )
        assert resp.status_code == 200, resp.text
        return resp.json()

    def test_higher_version_beats_lexically_smaller_one(self, client, admin_token):
        # "1.10.0" must be chosen over "1.2.0" even though "1.2.0" was uploaded
        # last; a string sort would pick the wrong one.
        self._upload(client, admin_token, "1.2.0")
        self._upload(client, admin_token, "1.10.0")
        data = client.get("/api/v1/updates/latest?current_version=1.0.0").json()
        assert data["update_available"] is True
        assert data["version"] == "1.10.0"

    def test_min_version_is_compared_numerically(self, client, admin_token):
        # min_version "1.10.0": a school on 1.2.0 is below the minimum and must
        # NOT receive the update. Under string comparison "1.10.0" <= "1.2.0"
        # is True (because '1' < '2'), so the buggy code would serve it.
        self._upload(client, admin_token, "2.0.0", min_version="1.10.0")
        below = client.get("/api/v1/updates/latest?current_version=1.2.0").json()
        assert below["update_available"] is False
        # A school already at 1.10.0 (or above) receives it.
        at_min = client.get("/api/v1/updates/latest?current_version=1.10.0").json()
        assert at_min["update_available"] is True
        assert at_min["version"] == "2.0.0"

    def test_already_up_to_date_reports_no_update(self, client, admin_token):
        self._upload(client, admin_token, "3.0.0")
        data = client.get("/api/v1/updates/latest?current_version=3.0.0").json()
        assert data["update_available"] is False

    def test_no_candidates_returns_unavailable(self, client, admin_token):
        data = client.get("/api/v1/updates/latest?current_version=0.0.0").json()
        # Either no updates at all or none eligible — both mean unavailable.
        assert data["update_available"] is False


class TestCustomerDeleteGuard:
    def test_delete_customer_without_licenses_succeeds(self, client, admin_token):
        customer = _create_customer(client, admin_token, name="Delete Me School")
        resp = client.delete(f"/api/v1/customers/{customer['id']}", headers=_admin_headers(admin_token))
        assert resp.status_code == 200, resp.text

    def test_delete_customer_with_licenses_rejected(self, client, admin_token):
        customer = _create_customer(client, admin_token, name="Licensed School")
        _create_license(client, admin_token, customer["id"])
        resp = client.delete(f"/api/v1/customers/{customer['id']}", headers=_admin_headers(admin_token))
        assert resp.status_code == 409, resp.text
        assert "license" in resp.json()["detail"].lower()
        # The customer and its license history are untouched.
        still_there = client.get(
            f"/api/v1/customers/{customer['id']}", headers=_admin_headers(admin_token)
        )
        assert still_there.status_code == 200

    def test_delete_missing_customer_404(self, client, admin_token):
        assert client.delete("/api/v1/customers/999999", headers=_admin_headers(admin_token)).status_code == 404
