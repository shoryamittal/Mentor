import { test } from "node:test";
import assert from "node:assert/strict";
import profiles from "../server/canon.json" with { type: "json" };
import { readings } from "../server/evidence.ts";
import { forReading } from "../src/shared.ts";
process.env.OPENAI_API_KEY = "mock";
const { answer, lesson } = await import("../server/engine.ts");
const q = {
  chatId: crypto.randomUUID(),
  date: "2026-03-01",
  mode: "Roundtable" as const,
  question: "Help me with AI software performance and feedback",
};
test("structured model routing, scoped context and lesson generation with mocked transport", async (t) => {
  const panel = ["jensen-huang", "elon-musk", "bill-gates"];
  const responses = [
    {
      scores: profiles.map((m) => ({ slug: m.slug, score: 42 })),
      primary: panel[0],
      contrarian: panel[1],
      third: panel[2],
      rationale: "Technical trade-offs",
    },
    { body: "Time the developer setup and compare the first iteration." },
    { body: "Estimate an error range before relying on the demo." },
    { body: "Record a baseline metric for each team." },
    {
      idea: "Idea",
      modern: "Separate the facts of a setback from the judgment you added.",
      step: "Write down the fact and your assumption.",
      reflection: "What judgment can you set aside?",
    },
  ];
  const inputs: string[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      assert.equal(body.store, false);
      inputs.push(body.messages[1].content);
      return Response.json({
        choices: [{ message: { content: JSON.stringify(responses.shift()) } }],
      });
    },
  );
  const turn = await answer(q, [], {
    id: "1",
    date: q.date,
    text: "private detail",
    type: "Goal",
  });
  assert.equal(turn.live, true);
  assert.ok(turn.replies.every((r) => r.generated));
  assert.equal(inputs.length, 4);
  const calls = inputs.slice(1).map((s) => JSON.parse(s));
  assert.deepEqual(
    calls.map((i) => i.principle),
    ["Developer productivity", "Engineering uncertainty", "Measurement loops"],
  );
  for (const [i, input] of calls.entries()) {
    assert.ok(input.focusVocabulary.length > 0);
    assert.ok(!input.lexicalBias);
    assert.equal(input.proposalToChallenge, turn.replies[i - 1]?.step);
    assert.equal(
      input.reasoningMethod,
      profiles.find((m) => m.slug === panel[i])?.voice,
    );
    assert.ok(
      !turn.replies.some((r) => JSON.stringify(input).includes(r.body)),
    );
  }
  assert.ok(!inputs[0].includes("private detail"));
  assert.ok(inputs[1].includes("private detail"));
  assert.deepEqual(
    turn.replies.map((r) => r.slug),
    panel,
  );
  assert.equal((await lesson(profiles[0], "focus")).live, true);
});
test("malformed provider results fall back to curated exercises", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ choices: [] }),
  );
  const turn = await answer(q, []);
  assert.equal(turn.live, false);
  assert.equal(turn.replies.length, 3);
});
test("foreign attributions, fabricated sources and off-topic prose never reach saved answers", async (t) => {
  let payload: object = {};
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [{ message: { content: JSON.stringify(payload) } }],
    }),
  );
  for (const bad of [
    { body: "Bill Gates says to debug your program." },
    { body: "See the developer guide at https://fake.example" },
    { body: "Try a different breakfast." },
    { body: "Developer productivity will rise by 97%." },
    { body: "Focus on programming.", sourceId: "unknown" },
    { body: "I am Jensen, debug the program." },
  ]) {
    payload = bad;
    const result = await answer(
      { ...q, mode: "Direct", slug: "jensen-huang" },
      [],
    );
    assert.equal(result.live, false);
    assert.ok(result.replies[0].sourceId?.startsWith("jensen-huang/"));
    assert.notEqual(result.replies[0].body, bad.body);
  }
});

test("generated lessons retain the selected reading and reject unsupported claims", async (t) => {
  const m = profiles[0];
  let payload = {
    idea: "Historical context",
    modern: "Separate the fact from your judgment of a rejection.",
    step: "Write your assumption down.",
    reflection: "Which judgment can you set aside?",
  };
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [{ message: { content: JSON.stringify(payload) } }],
    }),
  );
  const good = await lesson(m, "handle criticism");
  assert.equal(good.live, true);
  assert.equal(good.modern, payload.modern);
  assert.equal(good.idea, m.idea);
  for (const modern of [
    "Reviewing your judgment increases performance by 97%.",
    "Cook rice and pick a favorite color.",
    "Bill Gates says to examine your judgment.",
  ]) {
    payload = { ...payload, modern };
    const result = await lesson(m, "handle criticism");
    assert.equal(result.live, false, modern);
    assert.equal(result.modern, m.modern);
  }
});

test("a pinned non-default lesson uses that reading's contradiction checks", async (t) => {
  const m = profiles.find((p) => p.slug === "jocko-willink")!;
  const reading = readings.find(
    (r) => r.id === "jocko-willink/decentralized-command",
  )!;
  const pinned = forReading(m, reading);
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              idea: "Delegate",
              modern: "Empower your teammate to decide within the mission.",
              step: "Centralize every decision and require your approval.",
              reflection: "Which decision belongs with the teammate?",
            }),
          },
        },
      ],
    }),
  );
  const result = await lesson(pinned, "delegate effectively");
  assert.equal(result.live, false);
  assert.equal(result.idea, reading.claim);
  assert.equal(result.step, reading.action);
});
