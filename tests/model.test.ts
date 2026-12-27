import { test } from "node:test";
import assert from "node:assert/strict";
import profiles from "../server/canon.json" with { type: "json" };
process.env.OPENAI_API_KEY = "mock";
const { answer, lesson } = await import("../server/engine.ts");
const q = {
  chatId: crypto.randomUUID(),
  date: "2026-03-01",
  mode: "Roundtable" as const,
  question: "Help me with AI chips",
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
    {
      replies: panel.map((slug) => ({
        slug,
        body: "Guidance",
        step: "Test a prototype",
      })),
      verdict: "Compare results",
    },
    {
      idea: "Idea",
      modern: "Application",
      step: "Practice",
      reflection: "Question",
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
