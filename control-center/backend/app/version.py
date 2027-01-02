"""Control Center build identity — the answer to "did the new build deploy?".

`VERSION` is the product version of the Control Center itself. `GIT_SHA` and
`BUILD_TIME` are injected by the image build (`scripts/deploy-cc.sh` passes
them as docker build args). They carry no secrets: a short commit SHA and a
UTC timestamp.
"""

from __future__ import annotations

import os

# Control Center version. Bump on a user-visible change (semantic versioning).
VERSION = "1.3.0"


def version_info() -> dict:
    sha = (os.getenv("GIT_SHA") or "").strip()
    built_at = (os.getenv("BUILD_TIME") or "").strip()
    return {
        "service": "zenova-control-center",
        "version": VERSION,
        "git_sha": sha,
        "git_sha_short": sha[:7],
        "built_at": built_at,
    }
