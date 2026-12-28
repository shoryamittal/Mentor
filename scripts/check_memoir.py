"""Verify each study pairing against the public-domain 1909 edition."""

import json
from pathlib import Path

import requests
from bs4 import BeautifulSoup

url = "https://www.gutenberg.org/cache/epub/17090/pg17090-images.html"
response = requests.get(url, timeout=45)
response.raise_for_status()
document = BeautifulSoup(response.content, "lxml")
for tag in document.select(".pagenum"):
    tag.decompose()
chapters = {}
for title in document.select('h2 a[id^="CHAPTER_"]'):
    paragraphs = []
    for sibling in title.parent.find_next_siblings():
        if sibling.name == "h2":
            break
        paragraphs.append(sibling.get_text())
    chapters[title["id"].split("_")[1]] = " ".join(" ".join(paragraphs).split())
path = Path(__file__).resolve().parents[1] / "src/rockefeller.json"
passages = json.loads(path.read_text())
if len(set(p["text"] for p in passages)) != 38:
    raise ValueError("Expected 38 distinct passages")
for i, passage in enumerate(passages, 1):
    if passage["text"] not in chapters[passage["chapter"]]:
        raise ValueError(f"Check pairing {i} in the memoir")
print("38/38 passages match their memoir chapters")
