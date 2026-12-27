import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import mentors from "../server/canon.json" with { type: "json" };
import manifest from "../training/manifest.json" with { type: "json" };
import { training, trainedWords, affinity } from "../server/models.ts";
import { searchCatalog } from "../server/catalog.ts";
import { readings, contextFor, staysOnTopic } from "../server/library.ts";
import { questions } from "./questions.ts";

const packed = JSON.parse(
  readFileSync(new URL("../training/weights.json", import.meta.url), "utf8"),
);
test("all trained networks have distinct parameters and match the pinned source hashes", () => {
  assert.deepEqual(
    training.map((m) => m.slug),
    mentors.map((m) => m.slug),
  );
  assert.equal(new Set(manifest.map((m) => m.sha256)).size, manifest.length);
  assert.equal(
    new Set(manifest.map((m) => m.slug + " " + m.url)).size,
    manifest.length,
  );
  assert.equal(
    new Set(packed.map((p: { context: { data: string } }) => p.context.data))
      .size,
    mentors.length,
  );
  assert.equal(
    manifest.length,
    training.reduce((a, m) => a + m.documents, 0),
  );
  for (const [i, m] of training.entries()) {
    const records = manifest.filter((r) => r.slug === m.slug);
    const model = packed[i];
    assert.equal(records.length, m.documents);
    assert.equal(
      records.reduce((a, r) => a + r.words, 0),
      m.wordCount,
    );
    assert.equal(
      createHash("sha256")
        .update(records.map((r) => r.sha256).join(""))
        .digest("hex"),
      model.digest,
    );
    assert.ok(model.vocab.length >= 100 && model.vocab.length <= 1536);
    assert.equal(new Set(model.vocab).size, model.vocab.length);
    assert.ok(
      m.loss > 0 &&
        m.loss < m.baseline &&
        m.heldOut >= 20 &&
        m.examples > m.heldOut,
      m.slug,
    );
    assert.ok(model.validation > 0);
    const index = searchCatalog("", m.slug, 5000, "", true);
    assert.equal(index.total, m.documents);
    for (const [j, doc] of records.entries()) {
      assert.match(doc.sha256, /^[0-9a-f]{64}$/);
      assert.ok(doc.words > 0);
      assert.equal(index.pages[j].url, doc.url);
      assert.equal(index.pages[j].slug, m.slug);
      assert.doesNotMatch(doc.url, /forbes\.com\/profile/);
    }
  }
  assert.throws(() => trainedWords("missing", "question", "answer"));
});
test("each source only contributes bounded biases for its own checked words", () => {
  for (const [i, m] of mentors.entries()) {
    const prompts = new Set<string>();
    for (const s of readings) {
      if (s.slug !== m.slug) {
        assert.throws(
          () => affinity(m.slug, questions[i], s),
          /owner mismatch/,
        );
        continue;
      }
      const q = {
        question: questions[i],
        mode: "Direct" as const,
        slug: m.slug,
        chatId: crypto.randomUUID(),
        date: "2026-10-11",
      };
      const { lexicalBias } = contextFor(m, s, q, []);
      const note = [s.concept, s.claim, s.action, s.probe].join(" ");
      assert.deepEqual(lexicalBias, trainedWords(m.slug, q.question, note));
      const words: string[] =
        note.toLowerCase().match(/\b[a-z]{4,18}\b/g) ?? [];
      assert.ok(lexicalBias.length > 0 && lexicalBias.length <= 10, s.id);
      for (const { word, logit } of lexicalBias) {
        assert.ok(words.includes(word) && packed[i].vocab.includes(word));
        assert.ok(logit >= 0 && logit <= 0.46);
      }
      prompts.add(JSON.stringify(lexicalBias));
    }
    assert.ok(prompts.size >= 5, m.slug);
  }
});
test("generic repetitions or contradictory advice fail the reading check", () => {
  for (const [id, text] of [
    [
      "jocko-willink/decentralized-command",
      "Limit the number of decisions your team can make.",
    ],
    ["cal-newport/slow-productivity", "Prioritize low-value tasks."],
    ["alex-hormozi/risk-reversal", "Avoid the risk of missing deadlines."],
    [
      "peter-attia/long-horizon-prevention",
      "Avoid risk when setting your goals.",
    ],
    [
      "david-goggins/testing-a-perceived-limit",
      "Ignore pain to find your limit.",
    ],
  ]) {
    assert.equal(
      staysOnTopic(
        readings.find((r) => r.id === id)!,
        text,
      ),
      false,
      id,
    );
  }
});
