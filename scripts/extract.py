"""Extract only the section or speaker designated by the offline source manifest."""

import re


def before(text, stop):
    return re.split(stop, text, maxsplit=1, flags=re.I | re.M)[0]


def after(text, start):
    parts = re.split(start, text, maxsplit=1, flags=re.I | re.M)
    return parts[-1] if len(parts) > 1 else ""


def speaker(text, label, layout):
    # Never default to the full transcript if a speaker marker disappears.
    labels = {s.casefold() for s in label.split("|")}
    patterns = {
        "timestamp": r"^([^\n:]{1,100})\n(?=\(\d+:\d+:\d+\))",
        "line": r"^([^\n:]{1,100}):[ \t]*$",
        "colon": r"^([\w .’'()\-]{2,70}):(?=\s|$)",
    }
    if layout == "line":
        # A few transcripts splice a second speaker into an otherwise valid turn.
        # End the turn there, even if a later part of the line returns to the host.
        text = re.sub(
            r"(?m)(?<=\s)\[?(?:Dr\. )?[A-Z][^\W\d_]+ (?:[A-Z]\. )?[A-Z][\w’'\-]+:[ \t]+[^\n]+",
            "\nOther speaker:",
            text,
        )
    parts = re.split(patterns[layout], text, flags=re.M)
    turns = []
    for name, turn in zip(parts[1::2], parts[2::2]):
        if name.strip().casefold() in labels:
            turns.append(turn.strip())
    return "\n".join(turns)


def extract(raw, rule):
    kind, _, label = rule.partition("/")
    text = raw.replace("\r", "").replace("\xa0", " ")
    if kind in ("timestamp", "line", "colon"):
        text = before(
            text,
            r"^Become a Huberman|^Related Posts|^Share this:|^LATEST POSTS:|^More from this podcast|^All Episodes$",
        )
        text = speaker(text, label, kind)
    elif kind == "marcus":
        text = before(after(text, "^Table of Contents"), "^Table of Contents")
    elif kind == "clear":
        text = before(
            after(text, "^written by\nJames Clear"),
            "^About the Author|^Footnotes|^Read Next",
        )
    elif kind == "newport":
        text = before(
            after(text, "^Blog\n»\n[^\n]+"),
            "^\\d+ thoughts? on|^Leave a (?:Comment|Reply)|^Categories|^Previous Post|^About Cal|^Subscribe|^Reader Comments|^Related Posts",
        )
        if "\nReply\n" in text:
            return ""
    elif kind == "greene":
        text = before(
            after(text, "^Δ"),
            "^\\d+ thoughts? on|^Leave a Comment|^Comments are closed|^Previous Post|^Related posts|^vote on netscape|^© 20",
        )
    elif kind == "letter":
        text = before(
            after(text, r"to the shareholders of berkshire hathaway"),
            r"chairman of the board|vice chairman.s thoughts",
        )
    elif kind == "munger":
        text = before(
            after(text, "Vice Chairman.s Thoughts – Past and Future"),
            "Charles T. Munger",
        )
    elif kind == "speech":
        text = before(
            after(text, "Copied to clipboard"), "^Sign up for|^More from|^Read next"
        )
        if not re.search("Bill Gates", text[:600], re.I) or re.search(
            "Melinda Gates:|Q&A|interviewer:", text, re.I
        ):
            return ""
    elif kind == "course":
        text = before(
            after(text, "^Full transcript. Select[^\n]*"),
            "^Related|^Continue the course",
        )
        if not re.search("Hormozi", raw, re.I):
            return ""
    elif kind == "huang":
        text = before(
            after(text, "^Skip to content"),
            "^Categories:|^Related|^The Best of GTC|^Recent News|^Share this Article",
        )
        text = re.sub(
            r"^Your browser does not support the video tag\.$|^NVIDIA founder and CEO Jensen Huang sent[^\n]*",
            "",
            text,
            flags=re.M,
        )
    elif kind == "paper":
        intro = before(text, "View a PDF|View PDF|Abstract:")
        if "Taleb" not in intro:
            return ""
        text = before(after(text, "Abstract:"), "^Subjects:|^Comments:")
    elif kind == "attia":
        head = before(text, "^Read Time")
        if re.search(
            r"^#\d+|\b(?:clip|podcast|episode|transcript|rebroadcast|show notes|AMA)\b",
            head + " " + after(text, "^Read Time")[:280],
            re.I,
        ):
            return ""
        if len(head) > 1300 or not re.search(
            r"\n(?:By: |by\n)Peter Attia(?:, M.D.)?\n[^\n]{5,24}$", head.strip(), re.I
        ):
            return ""
        text = before(
            after(text, "^Read Time"),
            "^References|^Disclaimer:|^Become a|^Related|^Subscribe|^Comments|^The Peter Attia Drive|^Want to learn more|^Get exclusive|^Join the|^You might also like|^Sign up|^Read more|^Further Reading",
        )
    elif kind == "lecture":
        text = after(text, r"^\d+–1$")
        text = re.sub(r"\$[^$]*\$", " ", text)
    elif kind == "solo":
        text = before(
            after(text, r"^00:00$"), "^There aren.t comments|^More from this podcast"
        )
    elif kind == "talk":
        text = before(
            after(text, "^TRANSCRIPT:"), "^SUMMARY:|^Related Posts|^LATEST POSTS:"
        )
    elif kind == "frankl":
        text = before(after(text, "^Experiences in a Concentration Camp"), "^From$")
    elif kind == "gummere":
        if not re.match(
            r"Moral Letters to Lucilius by Seneca, Chapter \d+ - StoicSource", text
        ):
            return ""
        text = before(after(text, "^.*StoicSource\n"), "^Translator Notes")
    elif kind == "newsletter":
        if not re.search("^sent by\nJames Clear$", text, re.M | re.I):
            return ""
        text = after(text, "^3 ideas from me$")
        if not re.search("^2 quotes from others$", text, re.M | re.I):
            return ""
        # Only the author's own ideas, which the publisher wraps in quotes.
        text = before(text, "^2 quotes from others$").replace("“", "").replace("”", "")
    elif kind == "venture":
        text = after(text, r"^Naval\n·\n[^\n]+, 20\d\d$")
        if "Sign up for updates" not in text:
            return ""
        text = before(text, "^Sign up for updates|^This post is by Naval")
    elif kind == "taleb":
        if "By Nassim Nicholas Taleb" not in text[:300]:
            return ""
        text = before(after(text, r"^1\. What is fragile"), "^The writer is")
        text = re.sub(r"\nJobs\n[\s\S]*?RECRUITERS", " ", text)
    elif kind == "rockefeller":
        # Exclude the contested transaction dossier and a guest letter in the memoir.
        if "BY\nJOHN D. ROCKEFELLER" not in text[:500]:
            return ""
        text = after(text, "^CHAPTER I$")
        text = re.sub(
            r"(?ms)^THE BACKUS PURCHASE.*?^THE QUESTION OF REBATES", " ", text
        )
        text = re.sub(
            r"(?ms)^A WONDERFUL SURGICAL OPERATION.*?^THE FUNDAMENTAL THING IN ALL HELP",
            " ",
            text,
        )
        text = re.sub(r'"[^"]+"|\[\d+\]|\bRockefeller\b', " ", text)
    elif kind == "range":
        # Edition-specific offsets, protected by a content digest in the manifest.
        start, end = map(int, label.split(":"))
        text = raw[start:end]
    else:
        raise ValueError(rule)
    # Remove navigation, transcript timestamps, ads and obvious quoted blocks.
    keep = []
    for line in text.splitlines():
        if re.search(
            r"\b(?:sponsors?|sponsored|sponsoring|promo code|discount code|athletic greens|ag1|insidetracker|subscribe|newsletter|advertisement|vpn|use code|podcastnotes)\b|https?://|www\.",
            line,
            re.I,
        ):
            continue
        if line.strip().startswith(("“", '"', "»", ">")):
            continue
        keep.append(line)
    text = re.sub(r"\(?\b(?:\d{1,2}:){1,2}\d\d\b\)?", " ", "\n".join(keep))
    text = re.sub("“[^”]{1,600}”", " ", text)
    return " ".join(text.split())
