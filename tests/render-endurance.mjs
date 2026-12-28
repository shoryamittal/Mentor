// Local only. Exercise all 120 reading prompts on a single resident model.
import assert from "node:assert/strict";
import { complete } from "../local-ai/render.mjs";
import openings from "../local-ai/openings.json" with { type: "json" };
import { trainedWords } from "../server/models.ts";
import {
  readings,
  checkApplication,
  supportedNumbers,
  staysOnTopic,
} from "../server/evidence.ts";
import profiles from "../server/canon.json" with { type: "json" };
assert.deepEqual(
  Object.keys(openings).sort(),
  readings.map((r) => r.id).sort(),
);
const unique = new Set();
let admitted = 0;
for (const reading of readings) {
  const { slug, probe: question } = reading;
  const m = profiles.find((p) => p.slug === slug);
  const bias = trainedWords(
    slug,
    question,
    [reading.concept, reading.claim, reading.action, reading.probe].join(" "),
  );
  const body = await complete({
    reading,
    question,
    bias,
    signal: AbortSignal.timeout(30000),
  });
  assert.ok(!body || !unique.has(body), "repeated completion " + reading.id);
  if (body) unique.add(body);
  const ok =
    body.length >= 20 &&
    checkApplication(m, body) &&
    supportedNumbers(body, question, reading) &&
    staysOnTopic(reading, body);
  if (ok) admitted++;
  console.log(reading.id, ok, body);
}
const peak = Math.ceil(process.resourceUsage().maxRSS / 1024);
console.log({
  firstPassChecks: admitted,
  distinct: unique.size,
  peakMiB: peak,
});
assert.ok(admitted >= 75);
assert.ok(peak < 512);
