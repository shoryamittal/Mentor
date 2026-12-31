import { brainFor } from "./brains.ts";
import type { DecisionBrief, DecisionDossier, Reading, Reply } from "../src/shared.ts";

export function missingBrief(b: DecisionBrief) {
  return [
    !b.decision.trim() && "What decision are you making in one sentence?",
    b.options.filter((x) => x.trim()).length < 2 && "What are the concrete options, including doing nothing?",
    !b.metrics.trim() && "What numbers or observations can you use to compare the options?",
    !b.constraints.trim() && "What limits on time, money or energy matter?",
    !b.success.trim() && "What would success look like, and by when?",
    !b.lean.trim() && "Which option do you lean toward, and why?",
  ].filter((x): x is string => !!x).slice(0, 2);
}
export function seatCouncil(primary: string, ranked: string[], brief?: DecisionBrief) {
  const all = [...new Set(ranked)];
  const edge = brainFor(primary).adversarial_edges[0].peer;
  const guard = ["nassim-taleb", "warren-buffett", "peter-attia", "marcus-aurelius"]
    .find((s) => s !== primary && s !== edge)!;
  if (brief?.seating === "Custom") {
    const chosen = [...new Set(brief.custom ?? [])].filter((s) => {
      try { brainFor(s); return true; } catch { return false; }
    });
    if (chosen.length >= 2) return chosen.slice(0, 7);
  }
  const size = brief?.seating === "Full War Room" ? 5 : 3;
  return [...new Set([primary, guard, edge, ...all])].slice(0, size);
}
// Scores are transparent editorial heuristics, not predictions or historical opinions.
export function makeDossier(brief: DecisionBrief, replies: Reply[], notes: Reading[]): DecisionDossier {
  const seats = replies.map((r) => r.slug);
  const cap = Math.min(...seats.map((s) => brainFor(s).heuristics_and_redlines.risk_cap));
  const rounds = [
    { title: "Independent diagnostic", entries: replies.map((r) => {
      const b = brainFor(r.slug), n = notes.find((s) => s.id === r.sourceId);
      return r.slug + " · " + b.identity.diagnostic_question + (n ? " " + n.concept + " — " + n.probe : "");
    }) },
    { title: "Cross-examination", entries: replies.map((r, i) => {
      const peer = replies[(i + 1) % replies.length].slug;
      const b = brainFor(r.slug);
      const edge = b.adversarial_edges.find((e) => e.peer === peer);
      return r.slug + " → " + peer + " · " + (edge?.disagreement ?? "What evidence would make this proposal fail under " + brainFor(peer).identity.bias.toLowerCase() + "?");
    }) },
    { title: "Decision and next steps", entries: replies.map((r) => r.slug + " · " + r.step) },
  ];
  const scores = brief.options.map((option) => {
    // Flag only explicit, unmitigated risk language supplied by the user.
    const severe = /\b(irreversible catastrophe|total (?:capital )?wipeout|health collapse|ethical breach|bankrupt(?:cy)?)\b/i.test(option);
    const mitigated = /\b(mitigation|insured|reversible|stop.loss|safeguard)\b/i.test(option) && !/\b(no|without|unmitigated)\b/i.test(option);
    const warning = severe && !mitigated ? "Potential irreversible downside in the supplied option. Verify the evidence and mitigation." : undefined;
    const terms = (s: string) => new Set(s.toLowerCase().match(/[a-z]{4,}/g) ?? []);
    const words = terms(option + " " + brief.metrics);
    const weights = replies.map((r, i) => {
      const b = brainFor(r.slug);
      const hits = [...terms(b.identity.pillar + " " + b.voice_dna.signature_lexicon.join(" "))].filter((w) => words.has(w)).length;
      return { weight: i === 0 ? 2 : 1, value: Math.min(85, 45 + hits * 5) };
    });
    const raw = Math.round(weights.reduce((n, w) => n + w.weight * w.value, 0) / weights.reduce((n, w) => n + w.weight, 0));
    return { option, score: warning ? Math.min(raw, cap) : raw, warning };
  });
  return { brief, seats, rounds, scores };
}
export function dossierMarkdown(d: DecisionDossier) {
  return ["# Decision dossier", "## Decision", d.brief.decision,
    "## Brief", "Options: " + d.brief.options.join("; "), "Evidence: " + d.brief.metrics,
    "Constraints: " + d.brief.constraints, "Success and deadline: " + d.brief.success,
    "Current lean: " + d.brief.lean, "Seats: " + d.seats.join(", "),
    ...d.rounds.flatMap((r) => ["## " + r.title, ...r.entries.map((e) => "- " + e)]),
    "## Indicative scores", ...d.scores.map((s) => "- " + s.option + ": " + s.score + "/100" + (s.warning ? " — " + s.warning : "")),
    "Scores are editorial heuristics. Verify assumptions before acting."].join("\n\n");
}
