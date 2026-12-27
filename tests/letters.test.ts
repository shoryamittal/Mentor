import test from "node:test";
import assert from "node:assert/strict";
import { letters, splitLetters, letterGuide } from "../src/letters.ts";
import manifest from "../training/manifest.json" with { type: "json" };
import { forMentor } from "../server/library.ts";
test("38 distinct letter lessons have no association with training or verified quotations", () => {
  assert.equal(letters.length, 38);
  for (const field of [0, 1, 2])
    assert.equal(new Set(letters.map((l) => l[field])).size, 38);
  const records = manifest.filter((m) => m.slug === "john-d-rockefeller");
  assert.ok(records.length > 0);
  for (const m of records)
    assert.equal(new URL(m.url).hostname, "www.gutenberg.org");
  for (const s of forMentor("john-d-rockefeller"))
    assert.notEqual(s.url, letterGuide);
});
test("extract only numbered letter sections and keep both parts of letter 38", () => {
  const text = letters
    .map((_, i) => "LETTER " + (i + 1) + "\r\nText " + (i + 1))
    .join("\r\n");
  const sections = splitLetters(
    text + "\nChapter 38\nSpeech\nLetter 39\nExtra",
  );
  assert.equal(Object.keys(sections).length, 38);
  assert.equal(sections[38], "Text 38\n\nSpeech");
  assert.equal(sections[1], "Text 1");
  assert.deepEqual(splitLetters("Note about letter 5\ntext"), {});
});
