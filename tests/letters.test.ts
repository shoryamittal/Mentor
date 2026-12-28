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
test("Roman, English and numbered editions keep all 38 sections private and distinct", () => {
  const roman =
    "I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX XXI XXII XXIII XXIV XXV XXVI XXVII XXVIII XXIX XXX XXXI XXXII XXXIII XXXIV XXXV XXXVI XXXVII XXXVIII".split(
      " ",
    );
  const words =
    "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twenty-one twenty-two twenty-three twenty-four twenty-five twenty-six twenty-seven twenty-eight twenty-nine thirty thirty-one thirty-two thirty-three thirty-four thirty-five thirty-six thirty-seven thirty-eight".split(
      " ",
    );
  for (const names of [
    roman,
    words,
    letters.map((_, i) => "No. " + String(i + 1).padStart(2, "0")),
  ]) {
    const found = splitLetters(
      names
        .map(
          (n, i) =>
            "LETTER " +
            n +
            " — title\nUnique text " +
            i +
            "\nLetter from a friend",
        )
        .join("\n"),
    );
    assert.equal(Object.keys(found).length, 38);
    for (let i = 0; i < 38; i++)
      assert.equal(found[i + 1], "Unique text " + i + "\nLetter from a friend");
  }
});
