import assert from "node:assert/strict";
import { answer, local } from "../server/engine.ts";
import profiles from "../server/canon.json" with { type: "json" };
import {
  readings,
  checkApplication,
  contextFor,
  supportedNumbers,
  staysOnTopic,
} from "../server/library.ts";
assert.ok(local, "run setup:local first");
const shared =
  "I have only 30 minutes a day for a side project after work. What should I prioritize, and what risk should I avoid?";
import { questions } from "./questions.ts";
const answers = new Set();
let generated = 0;
for (let pass = 0; pass < 2; pass++) {
  for (const [i, m] of profiles.entries()) {
    const q = {
      chatId: crypto.randomUUID(),
      date: new Date().toISOString().slice(0, 10),
      mode: "Direct",
      slug: m.slug,
      question: pass ? questions[i] : shared,
    };
    const t = await answer(q, []);
    const r = t.replies[0];
    const reading = readings.find((x) => x.id === r.sourceId);
    assert.equal(t.replies.length, 1);
    assert.equal(r.slug, m.slug);
    assert.equal(reading.slug, m.slug);
    assert.ok(checkApplication(m, r.body));
    const terms = contextFor(m, reading, q, []).lexicalBias;
    assert.ok(terms.length > 0);
    assert.ok(supportedNumbers(r.body, q.question, reading));
    if (t.live) assert.ok(staysOnTopic(reading, r.body));
    if (t.live && pass) generated++;
    assert.ok(!answers.has(r.body), "Duplicate response from " + m.name);
    answers.add(r.body);
    console.log(
      JSON.stringify({
        pass,
        vocabulary: terms.map((t) => t.word),
        slug: r.slug,
        concept: reading.concept,
        generated: t.live,
        body: r.body,
        step: r.step,
      }),
    );
  }
}

console.error(
  "Topic-specific generated replies",
  generated,
  "of",
  profiles.length,
);
assert.ok(generated >= 18, "Review weak generated coverage");
