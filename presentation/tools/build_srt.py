"""Build presentation/subtitles.srt from presentation/narration.json.

Timing model: narration reads at ~150 words per minute; long paragraphs are split
into sentence-group cues of at most ~15 words so no cue exceeds a readable length.
A 0.3 s gap is left between cues. Cues are placed sequentially from each scene's
planned start time.

Usage: python presentation/tools/build_srt.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NARRATION = ROOT / "presentation" / "narration.json"
OUT = ROOT / "presentation" / "subtitles.srt"

WPS = 2.5          # 150 words per minute
GAP = 0.3          # seconds between cues
MAX_WORDS = 15     # max words per cue

SENT_RE = re.compile(r"[^.!?]+[.!?]?[\"']?\s*")


def split_cues(text: str) -> list[str]:
    sentences = [s.strip() for s in SENT_RE.findall(text) if s.strip()]
    cues, buf, words = [], [], 0
    for s in sentences:
        n = len(s.split())
        if buf and words + n > MAX_WORDS:
            cues.append(" ".join(buf))
            buf, words = [], 0
        buf.append(s)
        words += n
    if buf:
        cues.append(" ".join(buf))
    return cues


def fmt(t: float) -> str:
    ms = int(round(t * 1000))
    h, ms = divmod(ms, 3600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def main() -> None:
    data = json.loads(NARRATION.read_text(encoding="utf-8"))
    entries = []  # (start, end, text)
    for scene in data["scenes"]:
        t = float(scene["start"])
        for para in scene["paragraphs"]:
            for cue in split_cues(para):
                dur = max(1.6, len(cue.split()) / WPS)
                entries.append((t, t + dur, cue))
                t += dur + GAP
        # keep scene boundaries: never run into the next scene's start
        if entries and entries[-1][1] > scene["end"]:
            entries[-1] = (entries[-1][0], scene["end"], entries[-1][2])

    lines = []
    for i, (a, b, text) in enumerate(entries, 1):
        lines += [str(i), f"{fmt(a)} --> {fmt(b)}", text, ""]
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"wrote {len(entries)} subtitle cues to {OUT.name} "
          f"(ends at {fmt(entries[-1][1])})")


if __name__ == "__main__":
    main()
