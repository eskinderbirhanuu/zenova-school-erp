"""Route-order guard across every endpoint router (audit ZEN-001/002/003).

FastAPI matches routes in declaration order, so a static path declared *after*
a parameterized sibling is unreachable: ``GET /students/{student_id}`` swallows
``GET /students/export-excel``, ``GET /licenses/{license_id}`` swallows
``GET /licenses/device-changes``, and ``PATCH /teachers/{teacher_id}`` swallows
``PATCH /teachers/me`` — the caller gets a 422/404 for a route that exists.

This test walks each endpoint router's own flat, declaration-ordered route list
(FastAPI >= 0.138 wraps included routers in ``_IncludedRouter`` on the app, so
the router itself is the stable surface — same approach as
``test_my_wallet_transactions.py``) and asserts that the first FULL match for
every static route is that route. It fails the moment a new static route is
declared after a parameterized one that captures it.
"""
import importlib
import pkgutil
import re

from fastapi.routing import APIRoute
from starlette.routing import Match

from app.api.v1 import endpoints as endpoints_pkg

# Sample values used to turn a parameterized path into a concrete request path.
_PARAM_SAMPLE = "sample-value"
_PARAM_SAMPLE_PATH = "sample/value"


def _sample_path(route_path: str) -> str:
    tmp = route_path.replace("{path:path}", _PARAM_SAMPLE_PATH)
    return re.sub(r"\{[^}]+\}", _PARAM_SAMPLE, tmp)


def _endpoint_routers():
    """Every endpoint module that exposes an APIRouter, in package order."""
    for module_info in pkgutil.iter_modules(endpoints_pkg.__path__):
        module = importlib.import_module(f"{endpoints_pkg.__name__}.{module_info.name}")
        router = getattr(module, "router", None)
        if router is not None and getattr(router, "routes", None):
            yield module_info.name, router


def _api_routes(router):
    return [route for route in router.routes if isinstance(route, APIRoute)]


def _first_full_match(routes, method: str, path: str):
    """The route FastAPI would actually dispatch to, honouring declaration order."""
    scope = {"type": "http", "method": method, "path": path, "headers": []}
    for route in routes:
        match, _child_scope = route.matches(scope)
        if match is Match.FULL:
            return route
    return None


def test_no_static_route_is_shadowed_by_an_earlier_route():
    shadowed = []
    for module_name, router in _endpoint_routers():
        routes = _api_routes(router)
        for route in routes:
            if "{" in route.path:
                continue
            for method in sorted(route.methods - {"HEAD", "OPTIONS"}):
                winner = _first_full_match(routes, method, route.path)
                if winner is route:
                    continue
                winner_path = getattr(winner, "path", None)
                if winner_path is None:
                    shadowed.append(
                        f"{module_name}: {method} {route.path} ({route.name}) matches nothing"
                    )
                else:
                    shadowed.append(
                        f"{module_name}: {method} {route.path} ({route.name}) is shadowed "
                        f"by {method} {winner_path} ({winner.name})"
                    )
    assert not shadowed, (
        "Static route(s) unreachable because an earlier route captures them — "
        "move the static declaration above the parameterized one:\n" + "\n".join(shadowed)
    )


def test_parameterized_routes_still_receive_their_own_paths():
    """The mirror image of the guard above: moving a static route up must not
    start swallowing real ids. ``PATCH /teachers/me`` now precedes
    ``PATCH /teachers/{teacher_id}`` — a real teacher id has to keep reaching
    the permission-checked handler."""
    hijacked = []
    for module_name, router in _endpoint_routers():
        routes = _api_routes(router)
        for route in routes:
            if "{" not in route.path:
                continue
            sample = _sample_path(route.path)
            for method in sorted(route.methods - {"HEAD", "OPTIONS"}):
                winner = _first_full_match(routes, method, sample)
                if winner is not route:
                    winner_path = getattr(winner, "path", None)
                    hijacked.append(
                        f"{module_name}: {method} {sample} reaches {winner_path} "
                        f"({getattr(winner, 'name', '?')}) instead of {route.path} ({route.name})"
                    )
    assert not hijacked, (
        "Route(s) no longer receive their own paths — a static sibling is too greedy:\n"
        + "\n".join(hijacked)
    )
