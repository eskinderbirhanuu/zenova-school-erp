#!/usr/bin/env python3
"""Build one contact sheet per (language, viewport) from the screenshots.

    python scripts/cc-screens/montage.py <screens dir>

Each sheet shows the login page, owner menu, Teams hub, the eight team portals,
the no-access page and the forbidden-portal view, so a whole language/viewport
can be reviewed at a glance. Needs Pillow.
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageDraw

ORDER = [
    "login", "owner-menu", "member-menu", "teams-hub",
    "team-printing", "team-finance", "team-support", "team-operations",
    "team-sales", "team-developer", "team-director", "team-manager",
    "no-access", "forbidden-portal",
]
LANGS = ["en", "am", "om", "ti"]
VIEWPORTS = ["desktop", "mobile"]
COLS = 3
CELL_W, CELL_H = 460, 520
PAD = 10
LABEL_H = 22


def fit(path: Path) -> Image.Image:
    img = Image.open(path).convert("RGB")
    img.thumbnail((CELL_W, CELL_H))
    canvas = Image.new("RGB", (CELL_W, CELL_H), (241, 245, 249))
    canvas.paste(img, ((CELL_W - img.width) // 2, (CELL_H - img.height) // 2))
    return canvas


def main() -> None:
    root = Path(sys.argv[1])
    out = root / "_sheets"
    out.mkdir(exist_ok=True)
    for lang in LANGS:
        for vp in VIEWPORTS:
            present = [name for name in ORDER if (root / f"{name}--{lang}--{vp}.jpg").exists()]
            if not present:
                continue
            rows = (len(present) + COLS - 1) // COLS
            width = COLS * CELL_W + (COLS + 1) * PAD
            height = rows * (CELL_H + LABEL_H) + (rows + 1) * PAD
            sheet = Image.new("RGB", (width, height), (226, 232, 240))
            draw = ImageDraw.Draw(sheet)
            for idx, name in enumerate(present):
                r, c = divmod(idx, COLS)
                x = PAD + c * (CELL_W + PAD)
                y = PAD + r * (CELL_H + LABEL_H + PAD)
                draw.text((x + 4, y + 4), f"{name}  [{lang} / {vp}]", fill=(15, 23, 42))
                sheet.paste(fit(root / f"{name}--{lang}--{vp}.jpg"), (x, y + LABEL_H))
            target = out / f"sheet-{lang}--{vp}.jpg"
            sheet.save(target, quality=78)
            print(target.name, len(present), "shots")


if __name__ == "__main__":
    main()
