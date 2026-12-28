"""Match the catalog against saved publisher exports and pinned training text.

Run with a directory containing refs/, research/ and corpus/. The private
snapshot files are not redistributed. Matching checks bibliographic identity
only. A book record may represent an edition and an interview may have guests.
"""
import argparse
import collections
import hashlib
import html
import json
import re
from pathlib import Path
from urllib.parse import quote
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]


def clean(text):
    return " ".join(html.unescape(re.sub("<[^>]+>", " ", text)).casefold().split())


def match(cache):
    records = set()
    feeds = set()
    texts = set()
    for row in json.loads((ROOT / "training/manifest.json").read_text()):
        raw = (cache / "corpus" / (row["sha256"] + ".txt")).read_bytes()
        assert hashlib.sha256(raw).hexdigest() == row["sha256"]
        assert len(raw.decode().split()) == row["words"]
        texts.add((row["slug"], row["url"]))

    for profile in json.loads((ROOT / "server/canon.json").read_text()):
        slug = profile["slug"]

        def add(title, url, group=records):
            if title and url:
                group.add((slug, clean(title), url.rstrip("/")))

        episodes = {}
        for path in sorted((cache / "refs").glob("*-" + slug)):
            kind = path.name.split("-")[0]
            if kind.startswith(("rss", "map", "test")):
                continue
            data = json.loads(path.read_text())
            if kind.startswith(("market", "apple", "episodes")):
                for ep in data.get("results", []):
                    url = ep.get("trackViewUrl", "").split("&")[0]
                    add(ep.get("trackName"), url)
                    if ep.get("episodeGuid") and kind == "episodes":
                        episodes[ep["episodeGuid"]] = url
            if kind in ("cr", "cross"):
                for doc in data["message"]["items"]:
                    add(" ".join(doc.get("title", [])), "https://doi.org/" + doc["DOI"])
            if kind == "guardian":
                for url, title in data.items():
                    add(title, url)
            if kind == "ol" or kind.startswith("books"):
                for doc in data["docs"]:
                    add(doc.get("title"), "https://openlibrary.org" + doc["key"])
            if kind == "ia":
                for doc in data["response"]["docs"]:
                    if isinstance(doc.get("title"), str):
                        add(doc["title"], "https://archive.org/details/" + quote(doc["identifier"]))
            if kind in ("pm", "europe"):
                for doc in data["resultList"]["result"]:
                    if doc.get("source") == "MED":
                        add(doc.get("title"), "https://pubmed.ncbi.nlm.nih.gov/" + doc["id"])
            if kind == "sch":
                for doc in data["data"]:
                    add(doc.get("title"), doc["url"])
        if slug == "viktor-frankl":
            for doc in json.loads((cache / "refs/end-core").read_text())["results"]:
                add(doc["title"], "https://core.ac.uk/works/" + str(doc["id"]))
        for path in (cache / "refs").glob("rss*-" + slug):
            for item in ElementTree.parse(path).findall(".//item"):
                title = item.findtext("title")
                add(title, item.findtext("link", "").split("?")[0], feeds)
                add(title, episodes.get(item.findtext("guid")), feeds)
                for enclosure in item.findall("enclosure"):
                    add(title, enclosure.get("url"), feeds)

    pages = set()
    for path in (cache / "research").glob("*.json"):
        text = path.with_suffix("")
        if not text.is_file() or text.stat().st_size < 400:
            continue
        row = json.loads(path.read_text())
        if isinstance(row, list) and len(row) >= 3 and isinstance(row[2], str):
            for url in row[:2]:
                if isinstance(url, str):
                    pages.add((clean(row[2]), url.rstrip("/")))

    # Headings from direct page rechecks, excluding short or blocked pages.
    with (cache / "rechecks.jsonl").open() as log:
        for line in log:
            url, headings, final_url, length = json.loads(line)
            if length >= 400 and final_url.startswith("https://"):
                for title in headings:
                    title = clean(title).replace("–", "-")
                    pages.add((title, url.rstrip("/")))
                    short = re.split(r" — almanack of naval ravikant| - echelonfront.com| \| ", title)[0]
                    pages.add((short, url.rstrip("/")))
                    if url.startswith("https://www.forbes.com/profile/"):
                        pages.add(("forbes profile · " + short, url.rstrip("/")))

    index = ROOT / "server/catalog.json"
    items = json.loads(index.read_text())
    for row in items:
        slug, url = row["slug"], row["url"]
        key = (slug, clean(row["title"]), url.rstrip("/"))
        row.pop("check", None)
        if (slug, url) in texts:
            row["check"] = "Training text hash matched"
        elif key in feeds:
            row["check"] = "Publisher feed matched"
        elif key in records:
            row["check"] = "Catalog metadata matched"
        elif (key[1].replace("–", "-"), key[2]) in pages:
            row["check"] = "Page title matched"
    return index, items


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("cache", type=Path)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    path, items = match(args.cache)
    print(collections.Counter(r.get("check", "No match") for r in items))
    if args.write:
        path.write_text(json.dumps(items, ensure_ascii=False, separators=(",", ":")) + "\n")
    elif items != json.loads(path.read_text()):
        raise ValueError("Snapshot differs from saved matches")
