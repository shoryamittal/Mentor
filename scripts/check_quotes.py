"""Audit excerpts against pinned local snapshots. Never treats a URL alone as proof."""
import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "training"


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def normalized(text):
    return " ".join(text.split())


def audit(slug=None, require_all=False):
    notes = load(ROOT / "server/sources.json")
    pins = load(DATA / "manifest.json")
    results = {}
    failures = []
    for note in notes:
        if slug and note["slug"] != slug:
            continue
        excerpt = note.get("excerpt", "")
        pin = next((p for p in pins if p["slug"] == note["slug"] and p["url"] == note["url"]), None)
        path = DATA / "cache" / (pin["sha256"] + ".txt") if pin else None
        if not excerpt or not path or not path.exists():
            failures.append(note["id"] + ": no pinned snapshot or excerpt")
            continue
        raw = path.read_bytes()
        if hashlib.sha256(raw).hexdigest() != pin["sha256"]:
            failures.append(note["id"] + ": snapshot digest mismatch")
            continue
        if normalized(excerpt) not in normalized(raw.decode("utf-8")):
            failures.append(note["id"] + ": excerpt not found")
            continue
        results[note["id"]] = {"verified": True, "sha256": pin["sha256"], "excerpt": excerpt}
    return results, failures


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--mentor")
    parser.add_argument("--write", action="store_true")
    parser.add_argument("--require-all", action="store_true")
    args = parser.parse_args()
    results, failures = audit(args.mentor, args.require_all)
    for failure in failures:
        print(failure)
    if args.write:
        path = DATA / "quote-audit.json"
        previous = load(path) if path.exists() else {}
        if args.mentor:
            notes = load(ROOT / "server/sources.json")
            for note in notes:
                if note["slug"] == args.mentor:
                    previous.pop(note["id"], None)
        else:
            previous = {}
        previous.update(results)
        path.write_text(json.dumps(previous, indent=2) + "\n", encoding="utf-8")
    print(f"{len(results)} excerpts verified, {len(failures)} pending or failed")
    if args.require_all and failures:
        raise SystemExit(1)
