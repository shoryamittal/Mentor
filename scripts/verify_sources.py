"""Recheck short source anchors. Requires requests, beautifulsoup4, lxml and pdftotext."""

from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import time
from urllib.parse import urlsplit

from bs4 import BeautifulSoup
import requests


def normalize(value):
    return " ".join(value.casefold().replace("’", "'").split())


def extract(url):
    response = requests.get(url, timeout=35)
    response.raise_for_status()
    if response.content.startswith(b"%PDF"):
        return subprocess.check_output(
            ["pdftotext", "-", "-"], input=response.content, timeout=30
        ).decode()
    html = BeautifulSoup(response.content, "lxml")
    for element in html.select("script, style, nav, footer, header, svg"):
        element.decompose()
    return "\n".join(
        line.strip() for line in html.get_text("\n").splitlines() if line.strip()
    )


def check_host(pages):
    passed = 0
    for url, notes in pages.items():
        try:
            try:
                page = normalize(extract(url))
            except (
                requests.Timeout,
                requests.ConnectionError,
                requests.HTTPError,
            ) as exc:
                if exc.response is not None and exc.response.status_code < 500:
                    raise
                time.sleep(3)
                page = normalize(extract(url))
            for note in notes:
                if normalize(note["anchor"]) in page and normalize(note["excerpt"]) in page:
                    passed += 1
                else:
                    print("Missing", note["id"], url)
        except Exception as exc:
            print("Unavailable", url, exc)
        time.sleep(1)
    return passed


if __name__ == "__main__":
    notes = json.loads(
        (Path(__file__).resolve().parents[1] / "server/sources.json").read_text()
    )
    hosts = defaultdict(lambda: defaultdict(list))
    for note in notes:
        url = note["url"]
        hosts[urlsplit(url).hostname][url].append(note)
    with ThreadPoolExecutor(6) as workers:
        passed = sum(workers.map(check_host, hosts.values()))
    print(
        f"{passed}/{len(notes)} anchors found across {sum(map(len, hosts.values()))} URLs"
    )
    raise SystemExit(passed != len(notes))
