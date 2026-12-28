import { chosen } from "./duels.ts";
import { day, type State, type Mentor, type Reading } from "./shared.ts";
export type Write = (body: object, message?: string) => Promise<boolean>;
export type CanvasDoc = {
  id: string;
  tool: number;
  date: string;
  title: string;
  fields: string[];
};
export const categories = [
  "Business",
  "Wealth",
  "Health",
  "Mindset",
  "Strategy",
  "Philosophy",
];
const groups = [
  "alex-hormozi jocko-willink bill-gates jensen-huang",
  "warren-buffett naval-ravikant john-d-rockefeller",
  "peter-attia andrew-huberman",
  "david-goggins james-clear chris-williamson jordan-peterson cal-newport",
  "robert-greene charlie-munger nassim-taleb ray-dalio elon-musk richard-feynman",
  "marcus-aurelius seneca viktor-frankl carl-jung",
].map((x) => x.split(" "));
export const group = (slug: string) =>
  groups.findIndex((g) => g.includes(slug));
export const category = (slug: string) => categories[group(slug)];
export const goals = [
  {
    label: "Money & Career",
    team: ["naval-ravikant", "warren-buffett", "john-d-rockefeller"],
    reasons: [
      "Find an advantage in the skills you already have.",
      "Judge opportunities by what lasts.",
      "See exactly where your money goes.",
    ],
    action:
      "Ask a colleague which task they would trust you with first. Write down one way to turn that skill into paid work.",
  },
  {
    label: "Focus & Procrastination",
    team: ["cal-newport", "james-clear", "andrew-huberman"],
    reasons: [
      "Protect time for one difficult task.",
      "Make starting almost effortless.",
      "Notice what helps your attention return.",
    ],
    action:
      "Block 20 minutes on your calendar for the task you keep postponing. Silence notifications and finish one small piece.",
  },
  {
    label: "Mental Toughness & Confidence",
    team: ["david-goggins", "jocko-willink", "viktor-frankl"],
    reasons: [
      "Recall a hard thing you already did.",
      "Take ownership of the next move.",
      "Find a reason to keep going.",
    ],
    action:
      "Write down one difficult thing you finished before. Use the same tactic to start a task you have been avoiding.",
  },
  {
    label: "Health & Energy",
    team: ["andrew-huberman", "peter-attia", "james-clear"],
    reasons: [
      "Observe the timing of your energy.",
      "Connect daily movement to long-term goals.",
      "Attach a simple habit to your routine.",
    ],
    action:
      "Record your waking time, first daylight and afternoon energy. Pick one routine you want to understand better.",
  },
  {
    label: "Strategy & Decisions",
    team: ["charlie-munger", "nassim-taleb", "richard-feynman"],
    reasons: [
      "Work backward from a bad outcome.",
      "Limit losses you cannot recover from.",
      "Test your most important assumption.",
    ],
    action:
      "Write down three ways your next decision could go wrong. Put one safeguard in place before committing.",
  },
  {
    label: "Peace & Self-Control",
    team: ["marcus-aurelius", "seneca", "carl-jung"],
    reasons: [
      "Separate events from your judgments.",
      "Give a strong emotion time to settle.",
      "Identify a pattern in your reactions.",
    ],
    action:
      "Describe a stressful event in two lines. Underline the facts and circle the assumptions before you respond.",
  },
];
export function shift(date: string, n: number) {
  const d = new Date(date + "T12:00:00");
  d.setDate(d.getDate() + n);
  return day(d);
}
export function streakInfo(days: string[], today: string) {
  const seen = new Set(days);
  let value = 0,
    freeze = "",
    d = seen.has(today) ? today : shift(today, -1);
  // Bridge one missed day per streak, never turn a missed day into activity.
  while (seen.has(d) || (!freeze && seen.has(shift(d, -1)))) {
    if (!seen.has(d)) freeze = d;
    else value++;
    d = shift(d, -1);
  }
  return { value, freeze };
}
export const ranks = [
  "Initiate",
  "Practitioner",
  "Strategist",
  "Polymath",
  "Sovereign",
];
export function metrics(state: State, mentors: Mentor[], notes: Reading[]) {
  const counts = categories.map(() => 0);
  const add = (slug?: string) => {
    if (slug && group(slug) >= 0) counts[group(slug)]++;
  };
  for (const entry of state.duels ?? []) add(chosen(entry)[0].split("/")[0]);
  for (const item of state.practice ?? [])
    add(notes.find((r) => r.id === item.id)?.slug);
  for (const doc of state.canvases ?? []) add(tools[doc.tool]?.slugs[0]);
  const done = state.actions.filter((a) => a.done);
  for (const a of done) add(mentors.find((m) => m.name === a.source)?.slug);
  const xp =
    (state.duels?.length ?? 0) * 10 +
    (state.practice?.length ?? 0) * 10 +
    done.length * 20 +
    (state.canvases?.length ?? 0) * 30;
  const levels = [0, 50, 250, 750, 2000],
    index = levels.findLastIndex((x) => x <= xp);
  return { counts, xp, rank: ranks[index], next: levels[index + 1], done };
}
export const tools = [
  {
    name: "Value Equation Builder",
    slugs: ["alex-hormozi"],
    hint: "What makes the result worth the effort? Rate each factor from 1 to 10.",
  },
  {
    name: "Barbell Risk Allocator",
    slugs: ["nassim-taleb"],
    hint: "Protect a base and limit the cost of an experiment. The split is illustrative.",
  },
  {
    name: "Pre-Mortem & Inversion Board",
    slugs: ["charlie-munger", "seneca"],
    hint: "Imagine the plan failed. Pair each cause with a safeguard you can put in place.",
  },
  {
    name: "Dichotomy of Control Sorter",
    slugs: ["marcus-aurelius"],
    hint: "Drag or tap a concern to move it. Focus your next step on what you can change.",
  },
  {
    name: "First-Principles Deconstructor",
    slugs: ["elon-musk", "richard-feynman"],
    hint: "Separate the things you assume from what you can demonstrate.",
  },
];
export function validFields(tool: number, f: string[]) {
  const number = (v: string, max: number) =>
    /^\d+$/.test(v) && +v > 0 && +v <= max;
  if (
    f.length !== [4, 4, 6, f.length, 4][tool] ||
    !f.length ||
    !f.every((s) => s.trim())
  )
    return false;
  if (tool === 0) return f.every((s) => number(s, 10));
  if (tool === 1)
    return (
      number(f[0], 99) &&
      /^\d+(?:\.\d+)?$/.test(f[1]) &&
      +f[1] > 0 &&
      +f[1] <= 1e12
    );
  if (tool === 3)
    return (
      f.length <= 12 && f.every((s) => /^[01]/.test(s) && s.slice(1).trim())
    );
  return true;
}
export function deck(
  mentors: Mentor[],
  notes: Reading[],
  state: State,
  today: string,
) {
  const all = mentors.map((m) => notes.filter((n) => n.slug === m.slug));
  const cycle = Array.from(
    { length: notes.length },
    (_, i) => all[i % all.length][Math.floor(i / all.length)],
  );
  const history = state.practice ?? [];
  const current = history.filter((h) => h.date === today);
  const used = new Set(
    history
      .slice(history.length - (history.length % cycle.length))
      .map((h) => h.id),
  );
  const done = current.map((h) => notes.find((n) => n.id === h.id)!);
  for (const h of current) used.add(h.id);
  const upcoming = cycle.filter((n) => !used.has(n.id));
  // Finish this cycle before exposing the next one.
  return [...done, ...upcoming].slice(
    0,
    Math.max(done.length, state.target ?? 5),
  );
}
