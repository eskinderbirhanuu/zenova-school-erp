# Organization and Permission Review

## Current Model
`School` owns users and branches. `User` has a legacy primary `role_id` plus a many-to-many `user_roles` relationship. `RolePermission` supports database-backed grants, while `ROLE_PERMISSIONS` supplies code defaults. Corporate department and employee models provide a separate organization-oriented area.

## Strengths
- Multi-role union permissions are implemented.
- Permission constants and helper dependencies provide a consistent vocabulary.
- Server and frontend route access both recognize role groups.
- School/branch relationships and many domain `school_id` columns provide a tenant foundation.

## Gaps
- **P1 ORG-001:** default roles and permission grants remain partly code-defined, so genuinely dynamic role creation is not yet demonstrated.
- Campus is represented through branches, but a complete School -> Campus -> Department -> Position -> Role -> Permission -> User model is not visible as one enforced hierarchy.
- Head Office scope and cross-school management boundaries are not demonstrated in the inspected source.
- Frontend `ROLE_PREFIXES` and route-group access duplicate backend authorization concepts.
- **P2 DASH-001:** dashboards use shared widgets/registry but still depend substantially on role/path configuration; a permission-only dashboard generator is not established.

## Recommendations
Define organization scope IDs explicitly, model role assignment scope, distinguish platform versus school administrators, make department/position data-driven, and expose a capability manifest consumed by web/mobile dashboards. Add negative tests for every cross-school and cross-campus object operation.

Support for small, medium, large, and multi-campus schools is **LIKELY** at the data-model level but **UNVERIFIED — requires runtime verification** under realistic datasets.
