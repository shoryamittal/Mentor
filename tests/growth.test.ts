import test from "node:test";
import assert from "node:assert/strict";
import {
  goals,
  group,
  deck,
  shift,
  streakInfo,
  metrics,
} from "../src/growth.ts";
delete process.env.OPENAI_API_KEY;
process.env.LOCAL_AI = "off";
const { change, applyChange } = await import("../server/changes.ts");
import { readings } from "../server/library.ts";
import mentors from "../server/canon.json" with { type: "json" };
const { answer } = await import("../server/engine.ts");
import type { State, Question } from "../src/shared.ts";
function empty(): State {
  return {
    name: "New",
    days: [],
    entries: [],
    actions: [],
    chats: [],
    lessons: [],
    memory: false,
  };
}
const date = "2026-09-08";
test("every goal starts a single challenge with a real team and no duplicate awards", () => {
  for (const goal of goals) {
    const state = empty();
    assert.equal(new Set(goal.team).size, 3);
    for (const slug of goal.team)
      assert.ok(mentors.find((m) => m.slug === slug));
    for (let i = 0; i < 2; i++)
      applyChange(
        state,
        change.parse({ op: "welcome", goal: goals.indexOf(goal), date }),
      );
    assert.deepEqual(state.days, [date]);
    assert.equal(state.actions.length, 1);
    assert.equal(state.actions[0].text, goal.action);
  }
  assert.ok(mentors.every((m) => group(m.slug) >= 0));
});
test("5, 15 and 30-card targets cycle through all 120 across midnight, out of order and with duplicate clicks", () => {
  for (const target of [5, 15, 30] as const) {
    const state = empty();
    applyChange(state, { op: "target", target });
    for (let n = 0; n < 120 / target; n++) {
      const today = shift(date, n);
      const cards = deck(mentors, readings, state, today);
      assert.equal(cards.length, target);
      for (const card of cards.reverse()) {
        for (let j = 0; j < 2; j++)
          applyChange(state, { op: "practice", id: card.id, date: today });
      }
    }
    assert.equal(state.practice?.length, 120);
    assert.equal(new Set(state.practice?.map((x) => x.id)).size, 120);
    assert.equal(metrics(state, mentors, readings).xp, 1200);
    assert.equal(
      deck(mentors, readings, state, shift(date, 30)).length,
      target,
    );
  }
});
test("one freeze bridges one missed date without claiming a practice", () => {
  assert.deepEqual(streakInfo([date, shift(date, -2), shift(date, -4)], date), {
    value: 2,
    freeze: shift(date, -1),
  });
  assert.equal(streakInfo([], date).value, 0);
  assert.equal(streakInfo([shift(date, -1)], date).value, 1);
});
test("invalid growth operations are refused", () => {
  for (const body of [
    { op: "target", target: 31 },
    { op: "canvas", doc: { tool: -1 } },
    { op: "practice", id: "invalid", date },
    { op: "welcome", goal: 6, date },
  ])
    assert.ok(!change.safeParse(body).success);
});
test("all three cross examinations only involve the other two original mentors and sources", async () => {
  const q: Question = {
    question: "@Jensen How can we reduce GPU cluster downtime?",
    mode: "Roundtable",
    date,
    chatId: crypto.randomUUID(),
  };
  const t = await answer(q, []);
  for (const seat of t.replies) {
    const follow = {
      ...q,
      question: "What if we have no budget?",
      challenge: { turnId: t.id, slug: seat.slug },
    };
    const response = await answer(follow, [t]);
    assert.deepEqual(
      response.replies.map((r) => r.sourceId),
      t.replies.filter((r) => r !== seat).map((r) => r.sourceId),
    );
    await assert.rejects(answer(follow, []));
  }
});
test("each inspected excerpt contains its original search phrase", () => {
  const normalize = (s: string) => s.toLowerCase().replaceAll("’", "'");
  for (const reading of readings)
    assert.ok(
      normalize(reading.excerpt!).includes(normalize(reading.anchor)),
      reading.id,
    );
});
test("canvas payloads enforce the shape of each tool and editing cannot award XP twice", () => {
  const draft = {
    op: "canvas",
    doc: {
      date,
      title: "Idea",
      tool: 0,
      fields: ["2", "5", "4", "1"],
      id: crypto.randomUUID(),
    },
  };
  const state = empty();
  for (const title of ["Idea", "Revised"])
    applyChange(
      state,
      change.parse({ ...draft, doc: { ...draft.doc, title } }),
    );
  assert.equal(metrics(state, mentors, readings).xp, 30);
  for (const [tool, fields] of [
    [0, ["10", "1", "0", "1"]],
    [1, ["90", "Infinity", "base", "experiment"]],
    [2, ["fail"]],
    [3, ["3not a column"]],
    [4, []],
  ])
    assert.equal(
      change.safeParse({ ...draft, doc: { ...draft.doc, tool, fields } })
        .success,
      false,
    );
});
test("changing target at the cycle boundary never repeats today's completed cards", () => {
  const state = empty();
  for (let i = 0; i < 5; i++) {
    const today = shift(date, i);
    state.target = i < 3 ? 30 : i === 3 ? 15 : 30;
    for (const card of deck(mentors, readings, state, today))
      applyChange(state, { op: "practice", date: today, id: card.id });
  }
  const cards = deck(mentors, readings, state, shift(date, 4));
  assert.equal(cards.length, 30);
  assert.equal(new Set(cards.map((c) => c.id)).size, 30);
});

import { chosen, duels, duelFor, outcomes } from "../src/duels.ts";
test("duel choices cover the entire roster with readings from distinct mentors in every pair", () => {
  assert.equal(duels.length, 24);
  assert.equal(new Set(duels.map((d) => d.key)).size, 24);
  const seen = new Set<string>();
  for (const duel of duels) {
    const pair = duel.paths.map(
      ([id]) => readings.find((r) => r.id === id)!.slug,
    );
    assert.notEqual(...(pair as [string, string]));
    pair.forEach((s) => seen.add(s));
  }
  assert.deepEqual(seen, new Set(mentors.map((m) => m.slug)));
});
test("one duel per active day, from any starter goal, with no repeats or duplicate XP", () => {
  for (let start = -1; start < goals.length; start++) {
    const state = empty();
    state.welcome = start;
    const cycle = new Set<string>();
    for (let i = 0; i < 24; i++) {
      const today = shift(date, 2 * i);
      const d = duelFor(state, today);
      if (!i) assert.equal(d, duels[Math.max(0, start)]);
      cycle.add(d.key);
      const op = { op: "duel", key: d.key, date: today, side: i % 2 };
      applyChange(state, change.parse(op));
      applyChange(state, change.parse({ ...op, side: 1 - (i % 2) }));
      assert.equal(chosen(state.duels!.at(-1)!), d.paths[i % 2]);
      assert.equal(duelFor(state, today), d);
    }
    assert.equal(cycle.size, 24);
    assert.equal(duelFor(state, shift(date, 50)), duels[Math.max(0, start)]);
    assert.equal(metrics(state, mentors, readings).xp, 240);
    assert.equal(state.days.length, 24);
  }
});
test("duel reviews must follow a choice, do not overwrite feedback, and give no extra XP", () => {
  const state = empty();
  const op = {
    op: "duel",
    date,
    key: duelFor(state, date).key,
    side: 0,
  } as const;
  assert.ok(!change.safeParse({ ...op, side: 2 }).success);
  applyChange(state, { ...op, key: "unknown" });
  assert.equal(state.duels?.length ?? 0, 0);
  applyChange(state, op);
  const tomorrow = shift(date, 1);
  const review = {
    op: "reviewDuel",
    date,
    played: date,
    outcome: outcomes[1],
  } as const;
  applyChange(state, review);
  assert.equal(state.duels?.[0]?.outcome, undefined);
  for (const outcome of [outcomes[1], ...outcomes])
    applyChange(state, change.parse({ ...review, date: tomorrow, outcome }));
  assert.deepEqual(state.days, [date, tomorrow]);
  assert.equal(metrics(state, mentors, readings).xp, 10);
  assert.equal(state.duels?.[0]?.outcome, "Mixed");
});
