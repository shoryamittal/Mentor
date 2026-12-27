import { test } from "node:test";
import assert from "node:assert/strict";
import { streak, type State } from "../src/shared.ts";
import { openStore } from "../server/store.ts";
import profiles from "../server/canon.json" with { type: "json" };
delete process.env.OPENAI_API_KEY;
process.env.LOCAL_AI = "off";
const { createApp } = await import("../server/index.ts");
const { answer, rank, tagged } = await import("../server/engine.ts");
const date = "2026-01-01";
test("all 24 profiles support direct questions, tags and distinct debate panels", async () => {
  assert.equal(new Set(profiles.map((m) => m.slug)).size, 24);
  for (const m of profiles) {
    assert.equal(tagged("Ask @" + m.slug)?.slug, m.slug);
    for (const text of Object.values(m)) assert.ok(text.length);
    const turn = await answer(
      {
        mode: "Roundtable",
        question: "@" + m.slug + " What should I do?",
        chatId: crypto.randomUUID(),
        date,
      },
      [],
    );
    assert.equal(turn.replies[0].slug, m.slug);
    assert.equal(new Set(turn.replies.map((r) => r.slug)).size, 3);
    assert.ok(turn.verdict);
    assert.ok(turn.replies.every((r) => r.step.length > 20));
  }
});
test("routing and direct mentions", () => {
  for (const [text, slug] of [
    ["a better daily habit", "james-clear"],
    ["investing savings", "warren-buffett"],
    ["sleep and energy", "andrew-huberman"],
    ["NVIDIA GPUs and AI", "jensen-huang"],
    ["rocket engineering cost", "elon-musk"],
    ["Microsoft and philanthropy", "bill-gates"],
    ["feeling overwhelmed", "marcus-aurelius"],
    ["risk of ruin", "nassim-taleb"],
    ["How can I protect my focus from constant distractions?", "cal-newport"],
  ]) {
    const scores = rank(text);
    assert.equal(scores.length, 24);
    assert.equal(scores[0].slug, slug);
  }
  assert.equal(tagged("@Bill Gates")?.slug, "bill-gates");
  assert.equal(tagged("@Hormozi")?.slug, "alex-hormozi");
  assert.equal(tagged("test@example.com"), undefined);
});
test("streak uses local days, allows incomplete today and stops at gaps", () => {
  const now = new Date(2026, 0, 1, 1);
  assert.equal(streak(["2025-12-31", "2025-12-30", "2025-12-28"], now), 2);
  assert.equal(streak([date, "2025-12-31"], now), 2);
  assert.equal(streak(["2025-12-29"], now), 0);
});
test("stale writes fail without losing data or journal index", () => {
  const s = openStore(":memory:");
  const { state } = s.read("a");
  state.entries.push({ id: "id", type: "Goal", text: "Run a marathon", date });
  s.update("a", state, 0, true);
  assert.throws(
    () => s.update("a", { ...state, entries: [] }, 0, true),
    /conflict/,
  );
  assert.equal(s.recall("a", state.entries, "marathons")?.id, "id");
  assert.equal(s.recall("b", state.entries, "marathons"), undefined);
  s.db.close();
});
test("HTTP validation, session isolation, journal recall and deletion", async (t) => {
  const { app, store } = await createApp(":memory:");
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  t.after(() => {
    server.close();
    store.db.close();
  });
  const address = server.address();
  if (!address || typeof address === "string") throw Error();
  const url = "http://127.0.0.1:" + address.port + "/api/";
  const initial = await fetch(url + "data");
  const data = await initial.json();
  assert.equal(data.training.length, data.mentors.length);
  assert.equal((await fetch(url + "catalog?set=invalid")).status, 400);
  for (const model of data.training) {
    const result = await (
      await fetch(url + "catalog?set=training&limit=2&slug=" + model.slug)
    ).json();
    assert.equal(result.total, model.documents);
    assert.equal(result.pages.length, Math.min(2, model.documents));
    for (const page of result.pages) {
      assert.equal(page.slug, model.slug);
      assert.ok(page.words > 0 && page.title && !page.sha256);
    }
  }
  const cookie = initial.headers.get("set-cookie")!.split(";")[0];
  const post = async (path: string, body: object) =>
    fetch(url + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify(body),
    });
  assert.equal((await post("chat", { question: " " })).status, 400);
  assert.equal(
    (await post("chat", { mode: "Direct", question: "Help" })).status,
    400,
  );
  assert.equal(
    (await post("chat", { question: "Help", slug: "fake" })).status,
    400,
  );
  const note = "jensen-huang/physical-constraints-on-ai";
  for (const endpoint of ["chat", "chat/route", "lesson"]) {
    const bad = await post(endpoint, {
      slug: "bill-gates",
      mode: "Direct",
      sourceId: note,
      question: "Teach me",
    });
    assert.equal(bad.status, 400);
  }
  const learned = await post("lesson", {
    slug: "jensen-huang",
    sourceId: note,
  });
  assert.equal(learned.status, 200);
  assert.match((await learned.json()).idea, /Huang frames AI/);
  assert.equal((await fetch(url + "catalog?slug=unknown")).status, 400);
  assert.equal((await fetch(url + "catalog?limit=-1")).status, 400);
  assert.equal((await fetch(url + "catalog?related=fake")).status, 404);
  const entry = {
    type: "Setback",
    text: "I lost focus in a meeting",
    id: crypto.randomUUID(),
    date,
  };
  assert.ok((await post("change", { op: "journal", entry })).ok);
  const question = "How do I focus?";
  const ask = async () =>
    ((await (await post("chat", { question })).json()) as State).chats[0]
      .turns[0];
  assert.equal((await ask()).memory, entry.id);
  assert.equal(
    (await (await fetch(url + "data")).json()).state.entries.length,
    0,
  );
  await post("change", { op: "profile", name: "Test", memory: false });
  assert.equal((await ask()).memory, undefined);
  await post("change", { op: "profile", name: "Test", memory: true });
  await post("change", { op: "delete", key: "entries", id: entry.id });
  assert.equal((await ask()).memory, undefined);
  const route = await (await post("chat/route", { question })).json();
  assert.equal(route.primaryMentorSlug, "cal-newport");
  assert.ok(route.routingRationale);
});
