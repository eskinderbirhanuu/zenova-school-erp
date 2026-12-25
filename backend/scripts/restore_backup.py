#!/usr/bin/env python3
"""ZENOVA backup restore CLI — run inside the backend container/host.

Examples (see docs/RECOVERY_RUNBOOK.md):

    # list available backups with health status
    python scripts/restore_backup.py --list

    # verify a backup (checksum + test-restore for JSON backups)
    python scripts/restore_backup.py --file zenova_backup_20260101_030000.sql --verify

    # restore (asks for confirmation unless --yes; takes a pre-restore snapshot first)
    python scripts/restore_backup.py --file zenova_backup_20260101_030000.sql --yes
"""
import argparse
import sys

from app.config import settings
from app.services import backup_service


def main() -> int:
    parser = argparse.ArgumentParser(description="ZENOVA backup restore tool")
    parser.add_argument("--list", action="store_true", help="list backups and health status")
    parser.add_argument("--file", help="backup filename from the manifest (data/backups/)")
    parser.add_argument("--verify", action="store_true", help="verify instead of restore")
    parser.add_argument("--yes", action="store_true", help="skip the confirmation prompt (destructive!)")
    args = parser.parse_args()

    if args.list or not args.file:
        status = backup_service.backup_status()
        print("Backup health:", "HEALTHY" if status["healthy"] else f"UNHEALTHY ({status.get('reason')})")
        print(f"Backups stored: {status['backup_count']}")
        if status.get("latest"):
            print(f"Latest: {status['latest']['filename']} ({status['latest'].get('size_display')}), "
                  f"age {status.get('age_hours')}h")
        print()
        for entry in backup_service.list_backups():
            print(f"  {entry['filename']:45s} {entry.get('size_display', '?'):>10s}  "
                  f"{entry.get('format', '?'):7s}  {'encrypted' if entry.get('encrypted') else ''}")
        if not args.file:
            print("\nPass --file <name> to verify or restore.")
        return 0

    if args.verify:
        result = backup_service.verify_backup(args.file)
        print(("OK" if result.get("ok") else "FAILED") + f" — {result}")
        return 0 if result.get("ok") else 1

    # destructive path
    print(f"Restoring {args.file} into the CURRENT database: {settings.database_url.split('@')[-1]}")
    print("A pre-restore safety snapshot is taken automatically.")
    if not args.yes:
        answer = input("Type RESTORE to continue (anything else aborts): ").strip()
        if answer != "RESTORE":
            print("Aborted.")
            return 1
    result = backup_service.restore_backup(args.file, confirm=True)
    print(f"Restored. Pre-restore snapshot: {result.get('pre_restore_snapshot')}")
    print(f"Health check: {result.get('health')}")
    return 0 if result.get("health", {}).get("ok") else 1


if __name__ == "__main__":
    sys.exit(main())
