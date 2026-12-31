"""Fetch only manifest-pinned snapshots needed to audit the reading excerpts."""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import hashlib
from pathlib import Path
import time
from urllib.parse import urlsplit

from check_quotes import ROOT, DATA, load
from extract import extract
from verify_sources import extract as download


def cache_host(pins):
    ok, errors = 0, []
    for pin in pins:
        path = DATA / "cache" / (pin["sha256"] + ".txt")
        if path.exists():
            continue
        try:
            text = extract(download(pin["url"]), pin["method"]).encode("utf-8")
            if hashlib.sha256(text).hexdigest() != pin["sha256"]:
                raise ValueError("snapshot differs from pinned digest")
            path.write_bytes(text)
            ok += 1
        except Exception as exc:
            errors.append((pin["url"], str(exc)))
        time.sleep(1)
    return ok, errors


if __name__ == "__main__":
    notes = load(ROOT / "server/sources.json")
    manifest = load(DATA / "manifest.json")
    needed = {(n["slug"], n["url"]) for n in notes}
    hosts = defaultdict(list)
    for pin in manifest:
        if (pin["slug"], pin["url"]) in needed:
            hosts[urlsplit(pin["url"]).hostname].append(pin)
    (DATA / "cache").mkdir(exist_ok=True)
    with ThreadPoolExecutor(6) as pool:
        results = list(pool.map(cache_host, hosts.values()))
    print("Downloaded", sum(r[0] for r in results))
    for _, errors in results:
        for url, error in errors:
            print("Pending", url, error)
