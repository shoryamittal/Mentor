"""Re-score the shipped models on disjoint blocks from the pinned texts."""

from train import DATA, DIM, ROOT, blocks, windows, sha, loss, np, encode
from pathlib import Path
from collections import Counter
import json
import argparse
import base64
import math


def evaluate(model, records, cache):
    slug = model["slug"]
    units = blocks(records, cache, False)
    rng = np.random.default_rng(int(sha(slug)[:8], 16))
    rng.shuffle(units)
    split = max(1, len(units) // 10)
    training = units[2 * split :]
    counts = Counter(w for p in training for w in p)
    top = counts.most_common(min(1536, max(150, counts.total() // 20)))
    vocabulary = {word: i for i, (word, _) in enumerate(top)}
    test = windows(units[:split], vocabulary)
    prior = np.log(np.array([n / counts.total() for _, n in top], dtype=np.float32))

    def decode(field):
        packed = model[field]
        buf = base64.b64decode(packed["data"], validate=True)
        return (
            np.frombuffer(buf, dtype="int8").astype(np.float32).reshape(len(top), DIM)
            * packed["scale"]
        )

    e, w = decode("context"), decode("prediction")
    baseline = loss(test, np.zeros_like(e), w, prior)
    result = loss(test, e, w, prior)
    expected = {
        "vocab": list(vocabulary),
        "documents": len(records),
        "heldOut": len(test),
        "validation": min(3072, len(windows(units[split : 2 * split], vocabulary))),
        "examples": len(windows(training, vocabulary)),
        "words": sum(r["words"] for r in records),
        "digest": sha("".join(r["sha256"] for r in records)),
        "prior": encode(prior),
    }
    for key, value in expected.items():
        if model[key] != value:
            raise ValueError(f"{slug} failed {key} verification")
    for key, value in [("baseline", baseline), ("loss", result)]:
        if not math.isclose(model[key], value, abs_tol=2e-5):
            raise ValueError(f"{slug} failed {key} verification")
    print(slug, len(test), baseline, result, flush=True)
    return result < baseline


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--cache", type=Path, default=DATA / "cache")
    args = p.parse_args()
    records = json.loads((DATA / "manifest.json").read_text())
    models = json.loads((DATA / "weights.json").read_text())
    if [m["slug"] for m in models] != [
        m["slug"] for m in json.loads((ROOT / "server/canon.json").read_text())
    ]:
        raise ValueError("Model roster mismatch")
    wins = sum(
        evaluate(m, [r for r in records if r["slug"] == m["slug"]], args.cache)
        for m in models
    )
    print(f"{wins}/{len(models)} models below the frequency baseline in held-out loss")
