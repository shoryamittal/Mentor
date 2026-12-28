import assert from "node:assert/strict";
import { questions } from "./questions.ts";
import {
  contextFor,
  selectReading,
  staysOnTopic,
  checkApplication,
  supportedNumbers,
} from "../server/library.ts";
import profiles from "../server/canon.json" with { type: "json" };
const url = `http://127.0.0.1:${Number(process.env.PORT || 10000)}/api/application`;
const answers = new Set();
for (const [i, m] of profiles.entries()) {
  const question = questions[i];
  const q = { question, slug: m.slug, mode: "Direct" };
  const reading = selectReading(m, q, []);
  assert.ok(contextFor(m, reading, q, []).lexicalBias.length);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, slug: m.slug, sourceId: reading.id }),
  });
  if (res.status === 422) {
    console.log(m.slug, "exercise");
    continue;
  }
  assert.equal(res.status, 200);
  const { body, sourceId } = await res.json();
  assert.equal(sourceId, reading.id);
  assert.ok(
    checkApplication(m, body) &&
      supportedNumbers(body, question, reading) &&
      staysOnTopic(reading, body),
  );
  assert.ok(!answers.has(body));
  answers.add(body);
  console.log(m.slug, body);
}
console.log(answers.size, "distinct generated applications");
assert.ok(answers.size >= 20);
