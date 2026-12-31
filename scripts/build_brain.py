"""Build editorial brains and optionally verify existing pinned source snapshots."""
import argparse
import hashlib
import json
import subprocess
import time
from pathlib import Path
from check_quotes import ROOT, DATA, audit, load


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mentor", required=True)
    parser.add_argument("--depth", choices=("quick", "standard", "deep"), default="standard")
    parser.add_argument("--fetch", action="store_true", help="Fetch only URLs already pinned in the training manifest")
    args = parser.parse_args()
    profiles = load(ROOT / "server/canon.json")
    if args.mentor not in {m["slug"] for m in profiles}:
        parser.error("Unknown mentor")
    if args.fetch:
        from verify_sources import extract as download
        from extract import extract
        pins = load(DATA / "manifest.json")
        (DATA / "cache").mkdir(exist_ok=True)
        for pin in (p for p in pins if p["slug"] == args.mentor):
            path = DATA / "cache" / (pin["sha256"] + ".txt")
            if path.exists():
                continue
            time.sleep(1)
            text = extract(download(pin["url"]), pin["method"]).encode("utf-8")
            if hashlib.sha256(text).hexdigest() != pin["sha256"]:
                raise ValueError("Source changed; review before repinning " + pin["url"])
            path.write_bytes(text)
    if args.depth != "quick":
        verified, failures = audit(args.mentor)
        if args.depth == "deep" and failures:
            raise SystemExit("Unverified excerpts: " + "; ".join(failures))
        subprocess.run(["python3", "scripts/check_quotes.py", "--mentor", args.mentor, "--write"], cwd=ROOT, check=True)
    subprocess.run(["node", "scripts/compile-brains.mjs"], cwd=ROOT, check=True)


if __name__ == "__main__":
    main()
