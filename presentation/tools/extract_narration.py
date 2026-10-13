"""Extract narration scripts from PRESENTATION_STORYBOARD.md into narration.json.

Parses each "## Scene" heading (with its timestamp range) and the blockquote lines
that follow it, producing a JSON file that drives SRT generation and TTS.

Usage: python presentation/tools/extract_narration.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STORYBOARD = ROOT / "PRESENTATION_STORYBOARD.md"
OUT = ROOT / "presentation" / "narration.json"

SCENE_RE = re.compile(r"^## Scene (\d+) — (.+?) \((\d{2}:\d{2})–(\d{2}:\d{2})\)\s*$")


def ts_to_seconds(t: str) -> int:
    m, s = t.split(":")
    return int(m) * 60 + int(s)


def main() -> None:
    lines = STORYBOARD.read_text(encoding="utf-8").splitlines()
    scenes = []
    current = None
    for line in lines:
        m = SCENE_RE.match(line)
        if m:
            if current:
                scenes.append(current)
            current = {
                "id": int(m.group(1)),
                "title": m.group(2).strip(),
                "start": ts_to_seconds(m.group(3)),
                "end": ts_to_seconds(m.group(4)),
                "paragraphs": [],
                "in_narration": False,
            }
        elif current is not None and line.startswith(">"):
            text = line[1:].lstrip()
            if text.startswith("Narration"):
                current["in_narration"] = True
                continue
            if text.strip():
                current["paragraphs"].append(text.rstrip())
        elif line.strip() == "---" and current is not None:
            current["in_narration"] = False
        elif current is not None and line.strip() and not line.startswith(">"):
            current["in_narration"] = False
    if current:
        scenes.append(current)

    scenes = [s for s in scenes if s["paragraphs"]]
    OUT.write_text(
        json.dumps({"scenes": scenes}, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    total_words = sum(len(" ".join(s["paragraphs"]).split()) for s in scenes)
    total_seconds = sum(s["end"] - s["start"] for s in scenes)
    print(f"extracted {len(scenes)} scenes, {total_words} narration words, "
          f"{total_seconds // 60}:{total_seconds % 60:02d} planned timeline")


if __name__ == "__main__":
    main()
