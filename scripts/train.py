"""Train one small context-to-word network per mentor. Uses only the pinned corpus."""

import os

os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
import argparse
import base64
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import time
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "training"
DIM = 32
WIDTH = 6
BLOCK = 96
STOP = set("""
able about academic academy accepted access accessibility accessible across actually additional
advertise advertising after again against agree alex allow almost also although always america
among amount andrew andy another answer answers anything anyway appearing apple april archive
arent around articles asked asking attention attia audio august author available away back
based basically because become becoming been before being believe below best better between
beyond bill billion billions blog book books both brad bringing browser button california call
called came cant cases certain certainly chan channel chapter chapters charles cherry choose
chris citation clara classes clear click code college come comes coming comment comments common
complete consider considered contact conversation copy copyright correct could couple course
creator current custom data david days december depends didnt difference different differently
direction discussion does doesn doing done dont doth down download each early easy edition
editor editors eight either elon else email ending enough entire entirely episode episodes eric
especially etcetera even ever every everyone everything exactly example experiment facebook
fact fairly false father february feel few figure final find fine first five follow following
footnotes found foundation four francis francisco frankl free friend from full further game
gates general geoffrey gets getting github give given gives glad gmail goes goggins going gonna
good google gotta great guess guest guide guy guys happened happens happy hardly hast hath have
having heard help here herself high himself home homepage host huberman idea im important
include including inside instagram interesting interview into intro introduction its itself
itunes james jan january javascript jensen jeremy jerzy jocko john johnathan jordan julian july
june just keep keeps kind know known large last later latest leader lecture lectures legend
lets level library like line link linkedin listen listening literally little live longer look
louis mainly make makes making manual many march marcus mary material materials matter matthew
may maybe mean media member members message messages michael might million minute minutes
modern moment moments month months more most move moved much musk must name names naval need
never news next nine note notes november nvidia obvious obviously october offers official often
okay older oliver once online only original other others ought over paper part particular
people perhaps person peter physics picture place playing please podcast podcasts point policy
popular possible post posted power press pretty prior priority privacy private probably
problems process product professor professors program publication questions quiet quite quote
rather ray read reader real really reasonably recent referred remember replies request retired
right robert rogan role rose said same saying says search second section see seeing seem seen
self send september settings seven several shall share shared shawn short should show shown
shows sides sign significant similar simply since single smith some somebody someone something
sometimes somewhat sorry sort sound source speaker speaking specific speech sponsor sponsored
sponsors start started starts statement states step stephen steve steven still story strong
stuff subscribed subscribers subscription such sure table take talk talking talks tell telling
terms text than thank thanks that thats thee their them then there therefore theres these they
theyre theyve thing things thinking third this thomas those thou thought thoughts thousand
three through thus times timothy title today together tools topics total transcript transcripts
truly tucker twice twitter two type understand understood united update updated updates upon
used useful username users using usually very video voice wait want wanted wants watch way
website websites week welcome well went were what whatever whats when where which while who
whole whose will william williamson with within without word would write writer writing written
yeah year youd youll your youre yourself youtube youve
""".split())
# Freeze the training vocabulary filter so adding a profile cannot change existing splits.
STOP.update(
    "marcus aurelius naval ravikant james clear warren buffett andrew huberman alex hormozi david goggins cal newport robert greene jocko willink jordan b. peterson carl gustav jung nassim nicholas taleb chris williamson charlie munger ray dalio viktor frankl seneca richard feynman peter attia elon musk bill gates jensen huang".split()
)
# Keep subject words that distinguish the disciplines.
STOP.difference_update(
    "health economics physics attention decision risk habit experiment science software business money training school information education writing feedback growth work learning opportunity action game industry systems focus history research data freedom power process company problem future environment idea practice tools material class student students".split()
)


def sha(s):
    return hashlib.sha256(s.encode()).hexdigest()


def get_text(item, cache, fetch):
    path = cache / (item["sha256"] + ".txt")
    if not path.exists() and fetch:
        from extract import extract
        from verify_sources import extract as download

        time.sleep(1)
        cleaned = extract(download(item["url"]), item["method"])
        if sha(cleaned) != item["sha256"]:
            raise ValueError("Source changed. Review and repin " + item["url"])
        cache.mkdir(exist_ok=True, parents=True)
        path.write_text(cleaned)
    if not path.exists():
        raise FileNotFoundError("Missing pinned text for " + item["url"])
    text = path.read_text()
    if sha(text) != item["sha256"] or len(text.split()) != item["words"]:
        raise ValueError("Invalid snapshot for " + item["url"])
    return text


def blocks(records, cache, fetch):
    seen = set()
    result = []
    for r in records:
        words = re.findall(r"\b[a-z]{4,18}\b", get_text(r, cache, fetch).lower())
        words = [
            w
            for w in words
            if w not in STOP
            and not re.search(
                r"fuck|shit|bitch|asshole|bastard|cunt|porn|penis|vagina|pussy|bitches|airbnb|squarespace|audible|nordvpn|athleticgreens|levelshealth|password",
                w,
            )
        ]
        for start in range(0, len(words), BLOCK):
            part = words[start : start + BLOCK]
            key = tuple(part[:14])
            if len(part) > WIDTH and key not in seen:
                result.append(part)
                seen.add(key)
    return result


def encode(matrix):
    scale = max(float(abs(matrix).max()) / 127, 1e-8)
    return {
        "scale": scale,
        "data": base64.b64encode(
            np.rint(matrix / scale).astype("int8").tobytes()
        ).decode(),
    }


def windows(parts, vocab):
    rows = []
    for p in parts:
        ids = np.array([vocab[w] for w in p if w in vocab], dtype=np.int32)
        if len(ids) > WIDTH:
            rows.append(np.lib.stride_tricks.sliding_window_view(ids, WIDTH + 1))
    if not rows:
        raise ValueError("Insufficient independent contexts")
    return np.concatenate(rows)


def loss(rows, e, w, prior):
    total = 0
    for block in range(0, len(rows), 512):
        part = rows[block : block + 512]
        logits = e[part[:, :-1]].mean(axis=1) @ w.T + prior
        logits -= logits.max(axis=1, keepdims=True)
        total += float(
            (
                np.log(np.exp(logits).sum(axis=1))
                - logits[np.arange(len(part)), part[:, -1]]
            ).sum()
        )
    return round(total / len(rows), 5)


def train(slug, records, cache, fetch):
    rng = np.random.default_rng(int(sha(slug)[:8], 16))
    units = blocks(records, cache, fetch)
    rng.shuffle(units)
    split = max(1, len(units) // 10)
    held = units[:split]
    validation = units[split : 2 * split]
    train = units[2 * split :]
    counts = Counter(w for p in train for w in p)
    top = counts.most_common(min(1536, max(150, counts.total() // 20)))
    vocab = {word: i for i, (word, _) in enumerate(top)}
    rows = windows(train, vocab)
    dev = windows(validation, vocab)[:3072]
    test = windows(held, vocab)
    size = len(vocab)
    prior = np.log(np.array([n / counts.total() for _, n in top], dtype=np.float32))
    e, w = [rng.normal(0, 0.075, (size, DIM)).astype(np.float32) for _ in range(2)]
    # Dense softmax and minibatch Adam. Each context predicts its next content word.
    state = [(np.zeros_like(x), np.zeros_like(x)) for x in (e, w)]
    step = 0
    epochs = 4 if len(rows) > 10000 else 6
    best = (float("inf"), None, None, 0, 0)
    batch = 384 if len(rows) > 10000 else 96 if len(rows) > 1000 else 32
    for epoch in range(epochs):
        rng.shuffle(rows, axis=0)
        for j in range(0, len(rows), batch):
            part = rows[j : j + batch]
            inputs, target = part[:, :-1], part[:, -1]
            hidden = e[inputs].mean(axis=1)
            gradient = hidden @ w.T + prior
            gradient -= gradient.max(axis=1, keepdims=True)
            np.exp(gradient, out=gradient)
            gradient /= gradient.sum(axis=1, keepdims=True)
            gradient[np.arange(len(part)), target] -= 1
            gradient /= len(part)
            de = np.zeros_like(e)
            np.add.at(de, inputs, (gradient @ w / WIDTH)[:, None, :])
            step += 1
            for param, grad, (m, v) in zip((e, w), (de, gradient.T @ hidden), state):
                m *= 0.9
                m += 0.1 * grad
                v *= 0.999
                v += 0.001 * grad * grad
                param -= (
                    0.017
                    * (1 - 0.65 * epoch / epochs)
                    * (m / (1 - 0.9**step))
                    / (np.sqrt(v / (1 - 0.999**step)) + 1e-7)
                )
        # Select checkpoint and residual scale on validation blocks only.
        for scale in (0.10, 0.25, 0.5, 0.75, 1.0):
            score = loss(dev, e, w * scale, prior)
            if score < best[0]:
                best = (score, e.copy(), w * scale, epoch + 1, scale)
    _, e, w, selected_epoch, scale = best
    packed = [encode(x) for x in (e, w)]
    decoded = [
        np.frombuffer(base64.b64decode(x["data"]), dtype="int8")
        .astype(np.float32)
        .reshape(size, DIM)
        * x["scale"]
        for x in packed
    ]
    baseline = loss(test, np.zeros_like(e), w, prior)
    final = loss(test, *decoded, prior)
    print(slug, len(records), len(rows), len(test), baseline, final, flush=True)
    return dict(
        slug=slug,
        documents=len(records),
        words=sum(d["words"] for d in records),
        examples=len(rows),
        validation=len(dev),
        heldOut=len(test),
        epoch=selected_epoch,
        strength=scale,
        baseline=baseline,
        loss=final,
        digest=sha("".join(r["sha256"] for r in records)),
        vocab=list(vocab),
        prior=encode(prior),
        context=packed[0],
        prediction=packed[1],
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--cache", type=Path, default=DATA / "cache")
    p.add_argument(
        "--fetch",
        action="store_true",
        help="Fetch missing pinned documents, stopping on any change",
    )
    p.add_argument("--only", nargs="+")
    args = p.parse_args()
    manifest = json.loads((DATA / "manifest.json").read_text())
    mentors = json.loads((ROOT / "server/canon.json").read_text())
    path = DATA / "weights.json"
    models = (
        {m["slug"]: m for m in json.loads(path.read_text())}
        if args.only and path.exists()
        else {}
    )
    if args.only and not set(args.only) <= set(m["slug"] for m in mentors):
        raise ValueError("Unknown mentor")

    def fit(m):
        slug = m["slug"]
        records = [d for d in manifest if d["slug"] == slug]
        if not args.only or slug in args.only:
            models[slug] = train(slug, records, args.cache, args.fetch)
        if models[slug]["digest"] != sha("".join(d["sha256"] for d in records)):
            raise ValueError("Retrain " + slug + " after source changes")

    # Data and seeds are disjoint. Each mentor owns a separate parameter set.
    from concurrent.futures import ThreadPoolExecutor

    with ThreadPoolExecutor(1 if args.fetch else 2) as executor:
        list(executor.map(fit, mentors))
    staging = path.with_suffix(".tmp")
    staging.write_text(
        json.dumps([models[m["slug"]] for m in mentors], separators=(",", ":")) + "\n"
    )
    staging.replace(path)
