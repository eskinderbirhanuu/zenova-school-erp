"""Control Center teams and their least-privilege permission matrix.

A team is a property of a staff account (`StaffUser.team`). The owner/admin
team is `None` (unrestricted). Every team endpoint asks for one permission key
and the matrix below decides; a test walks the whole matrix so a new endpoint
cannot quietly become open.
"""

from __future__ import annotations

# Permission keys, one per capability the team dashboards expose.
PERM_FINANCE_VIEW = "finance.view"
PERM_PRINT_VIEW = "print.view"
PERM_SUPPORT_VIEW = "support.view"
PERM_OPS_VIEW = "ops.view"
PERM_SALES_VIEW = "sales.view"
PERM_DEV_VIEW = "dev.view"
# Director: read-only executive overview across the company. No writes, no keys.
PERM_EXEC_VIEW = "exec.view"
# Manager: operations oversight (approvals queue, workload) and limited,
# audited actions (assign a ticket or a print job to a member of staff).
PERM_MGMT_VIEW = "mgmt.view"
PERM_MGMT_ACT = "mgmt.act"
# Partner feed management (Control Center partners page). Granted to the owner/
# admin and the sales team only — see `can_manage_partners`.
PERM_PARTNERS_MANAGE = "partners.manage"
# New departments (v1.3.0). Each one is its own permission so the matrix test
# keeps proving that no two teams share a capability.
PERM_IMPL_VIEW = "impl.view"
PERM_CS_VIEW = "cs.view"
PERM_SECURITY_VIEW = "security.view"
PERM_MARKETING_VIEW = "marketing.view"
PERM_HARDWARE_VIEW = "hardware.view"

ALL_PERMISSIONS = frozenset({
    PERM_FINANCE_VIEW,
    PERM_PRINT_VIEW,
    PERM_SUPPORT_VIEW,
    PERM_OPS_VIEW,
    PERM_SALES_VIEW,
    PERM_DEV_VIEW,
    PERM_EXEC_VIEW,
    PERM_MGMT_VIEW,
    PERM_MGMT_ACT,
    PERM_PARTNERS_MANAGE,
    PERM_IMPL_VIEW,
    PERM_CS_VIEW,
    PERM_SECURITY_VIEW,
    PERM_MARKETING_VIEW,
    PERM_HARDWARE_VIEW,
})

TEAMS: dict[str, frozenset[str]] = {
    "finance": frozenset({PERM_FINANCE_VIEW}),
    "printing": frozenset({PERM_PRINT_VIEW}),
    "support": frozenset({PERM_SUPPORT_VIEW}),
    "operations": frozenset({PERM_OPS_VIEW}),
    "sales": frozenset({PERM_SALES_VIEW}),
    "developer": frozenset({PERM_DEV_VIEW}),
    # Director reads the executive overview only.
    "director": frozenset({PERM_EXEC_VIEW}),
    # Manager reads the operations overview and may assign work (audited).
    "manager": frozenset({PERM_MGMT_VIEW, PERM_MGMT_ACT}),
    # New departments (v1.3.0): honest first-version workspaces.
    "implementation": frozenset({PERM_IMPL_VIEW}),
    "customer-success": frozenset({PERM_CS_VIEW}),
    "security": frozenset({PERM_SECURITY_VIEW}),
    "marketing": frozenset({PERM_MARKETING_VIEW}),
    "hardware": frozenset({PERM_HARDWARE_VIEW}),
}

# Permission required to open each team workspace (`/workspace/<team>/*`).
WORKSPACE_PERMISSIONS: dict[str, str] = {
    "finance": PERM_FINANCE_VIEW,
    "printing": PERM_PRINT_VIEW,
    "support": PERM_SUPPORT_VIEW,
    "operations": PERM_OPS_VIEW,
    "sales": PERM_SALES_VIEW,
    "developer": PERM_DEV_VIEW,
    "director": PERM_EXEC_VIEW,
    "manager": PERM_MGMT_VIEW,
    "implementation": PERM_IMPL_VIEW,
    "customer-success": PERM_CS_VIEW,
    "security": PERM_SECURITY_VIEW,
    "marketing": PERM_MARKETING_VIEW,
    "hardware": PERM_HARDWARE_VIEW,
}

# Who may see or copy the raw licence key (masked on every read path).
# Owner/admin always may. Support handles recovery calls and Sales hands keys
# over, so both may. Finance records payments without needing the key and
# Developer is read-only: neither may ever read a key.
LICENSE_KEY_REVEAL_TEAMS = frozenset({"support", "sales"})


def can_reveal_license_key(team: str | None) -> bool:
    normalised = normalise_team(team)
    if normalised is None:
        return True
    return normalised in LICENSE_KEY_REVEAL_TEAMS


# The owner team (StaffUser.team is None or "owner") is unrestricted.
OWNER_TEAM_ALIASES = {None, "", "owner", "admin"}

TEAM_TITLES: dict[str, str] = {
    "finance": "Finance",
    "printing": "Printing",
    "support": "Support",
    "operations": "Operations",
    "sales": "Sales",
    "developer": "Developer",
    "director": "Director",
    "manager": "Manager",
    "implementation": "Implementation",
    "customer-success": "Customer Success",
    "security": "Security",
    "marketing": "Marketing",
    "hardware": "Hardware",
}

# Ordered list used by the Teams hub, the menu and the owner's team screens.
TEAM_ORDER: tuple[str, ...] = (
    "printing",
    "finance",
    "support",
    "operations",
    "sales",
    "developer",
    "director",
    "manager",
    "implementation",
    "customer-success",
    "security",
    "marketing",
    "hardware",
)


def normalise_team(team: str | None) -> str | None:
    """Lower-case a team name; empty/owner values collapse to None (owner)."""
    if team is None:
        return None
    value = team.strip().lower()
    if value in OWNER_TEAM_ALIASES:
        return None
    return value


def is_owner(team: str | None) -> bool:
    return normalise_team(team) is None


def permissions_for(team: str | None) -> frozenset[str]:
    """Permissions of a team. The owner gets everything."""
    normalised = normalise_team(team)
    if normalised is None:
        return ALL_PERMISSIONS
    return TEAMS.get(normalised, frozenset())


def team_allows(team: str | None, permission: str) -> bool:
    return permission in permissions_for(team)


# Teams allowed to manage the partner feed: owner/admin (unrestricted) + sales.
PARTNER_MANAGER_TEAMS = frozenset({"sales"})


def can_manage_partners(team: str | None) -> bool:
    """Owner/admin and the sales team may create, edit and delete partners."""
    if is_owner(team):
        return True
    return normalise_team(team) in PARTNER_MANAGER_TEAMS


def workspace_permission(team: str) -> str | None:
    """The permission that opens a team workspace, or None for an unknown team."""
    return WORKSPACE_PERMISSIONS.get((team or "").strip().lower())
