#!/usr/bin/env bash
# Physical server (192.168.1.6) = ZENOVA SCHOOL ERP only.
# Org/Demo belongs on the VirtualBox VM. This script:
#  1. verifies school stack health + auth state
#  2. removes org-deployment leftovers from the buggy earlier script
set -u

echo "========== SCHOOL ERP HEALTH =========="
echo "--- health/live ---"
curl -sk https://localhost/api/v1/health/live; echo
echo "--- setup/status ---"
curl -sk https://localhost/api/v1/setup/status; echo

echo "========== USERS IN DB =========="
docker exec deploy-backend-1 python - <<'PY'
from app.database import SessionLocal
from app.models.user import User
from app.models.role import Role
from app.models.server import ServerIdentity
db = SessionLocal()
users = db.query(User, Role).join(Role, User.role_id == Role.id, isouter=True).all()
print("TOTAL_USERS:", len(users))
for u, r in users:
    print(f"USER: {u.email} | role={r.name if r else None} | active={u.is_active} | school={u.school_id}")
iden = db.query(ServerIdentity).all()
for i in iden:
    print(f"IDENTITY: server_id={i.server_id} role={i.server_role} school={i.school_id}")
PY

echo "========== ORG-ON-PHYSICAL LEFTOVER CLEANUP =========="
# systemd service created by buggy script
if [ -f /etc/systemd/system/zenova-org.service ]; then
    sudo systemctl stop zenova-org 2>/dev/null
    sudo systemctl disable zenova-org 2>/dev/null
    sudo rm -f /etc/systemd/system/zenova-org.service
    sudo systemctl daemon-reload
    echo "REMOVED: systemd zenova-org.service"
else
    echo "OK: no zenova-org.service"
fi

# buggy netplan file
if [ -f /etc/netplan/01-zenova-two-ip.yaml ]; then
    sudo rm -f /etc/netplan/01-zenova-two-ip.yaml
    sudo netplan apply 2>&1 | tail -2
    echo "REMOVED: /etc/netplan/01-zenova-two-ip.yaml + applied"
else
    echo "OK: no two-ip netplan file"
fi

# org deploy dir + its compose artifacts
if [ -d /home/p/deploy-org ]; then
    rm -rf /home/p/deploy-org
    echo "REMOVED: /home/p/deploy-org"
else
    echo "OK: no /home/p/deploy-org"
fi

# buggy script itself
rm -f /home/p/zenova_fix.sh /tmp/inspect.sh /tmp/inspection_output.txt
echo "REMOVED: /home/p/zenova_fix.sh, /tmp inspect artifacts"

echo "========== NETPLAN STATE AFTER =========="
ls -la /etc/netplan/ 2>/dev/null || echo "netplan dir empty (NM-managed)"
nmcli device status
echo "========== DOCKER STATE =========="
docker ps --format '{{.Names}} | {{.Status}}'
echo "========== IMAGES =========="
docker images | grep -E "zenova/(backend|frontend)"
echo "========== DONE =========="
