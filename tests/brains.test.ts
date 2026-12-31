import test from "node:test";
import assert from "node:assert/strict";
import { brainFor, frameworkFit, validateRealism } from "../server/brains.ts";
import { missingBrief, seatCouncil, makeDossier, dossierMarkdown } from "../server/chair.ts";
import { readings } from "../server/evidence.ts";
import profiles from "../server/canon.json" with { type: "json" };
import type { DecisionBrief } from "../src/shared.ts";

const brief: DecisionBrief = {
  decision: "Choose a launch date", options: ["Pilot with a reversible trial", "Total capital wipeout"],
  metrics: "Pilot cost 100", constraints: "One week", success: "Validate demand by Friday",
  lean: "Pilot because it is reversible", seating: "Full War Room",
};
test("every mentor has five executable source-linked rubrics", () => {
  for (const m of profiles) {
    const b = brainFor(m.slug);
    assert.equal(b.frameworks.length, 5);
    assert.ok(b.frameworks.every((f) => f.variables_required.length >= 2 && f.step_by_step_diagnostic.length >= 3));
    assert.ok(b.adversarial_edges.every((e) => e.peer !== m.slug && profiles.some((p) => p.slug === e.peer)));
    assert.equal(b.cases_and_scars.length, 5);
    assert.equal(validateRealism(m.slug, 'An invented “quotation”'), false);
  }
  assert.ok(frameworkFit("habit stacking", readings.find((r) => r.id === "james-clear/habit-stacking")!) > 0);
});
test("brief intake, distinct seating and explicit downside warnings", () => {
  assert.equal(missingBrief(brief).length, 0);
  assert.equal(missingBrief({ ...brief, metrics: "", lean: "" }).length, 2);
  const seats = seatCouncil("elon-musk", profiles.map((p) => p.slug), brief);
  assert.equal(seats.length, 5);
  assert.equal(new Set(seats).size, 5);
  const notes = seats.map((s) => readings.find((r) => r.slug === s)!);
  const dossier = makeDossier(brief, seats.map((slug, i) => ({
    slug, sourceId: notes[i].id, body: "", step: notes[i].action,
  })), notes);
  assert.ok(dossier.scores[1].warning);
  assert.ok(dossier.scores[1].score <= 35);
  assert.match(dossierMarkdown(dossier), /Cross-examination/);
});
