export type Reading = {
  probe: string;
  markers: string;
  id: string;
  slug: string;
  title: string;
  locator: string;
  kind: string;
  anchor: string;
  excerpt?: string;
  concept: string;
  tags: string;
  claim: string;
  action: string;
  url: string;
};
export type Mentor = {
  signature: string;
  slug: string;
  name: string;
  topic: string;
  domain: string;
  canon: string;
  models: string;
  voice: string;
  keywords: string;
  framework: string;
  source: string;
  idea: string;
  modern: string;
  step: string;
  challenge: string;
  reflection: string;
};
export type Mode = "Auto" | "Direct" | "Roundtable";
export type Entry = {
  id: string;
  type: "Setback" | "Lesson" | "Goal";
  text: string;
  date: string;
};
export type Action = {
  id: string;
  text: string;
  source: string;
  done: string;
  created: string;
};
export type Turn = {
  id: string;
  question: string;
  mode: Mode;
  date: string;
  rationale: string;
  replies: Reply[];
  verdict?: string;
  live: boolean;
  memory?: string;
  dossier?: DecisionDossier;
};
export type ChairMode = "Recommended" | "Quick Clash" | "Full War Room" | "Custom";
export type DecisionBrief = {
  decision: string; options: string[]; metrics: string; constraints: string;
  success: string; lean: string; seating: ChairMode; custom?: string[];
};
export type DecisionDossier = {
  brief: DecisionBrief;
  seats: string[];
  rounds: { title: string; entries: string[] }[];
  scores: { option: string; score: number; warning?: string }[];
};
export type Reply = {
  further?: { title: string; slug: string; kind: string; url: string };
  sourceId?: string;
  limited?: boolean;
  generated?: boolean;
  slug: string;
  body: string;
  step: string;
};
export type Conversation = { id: string; turns: Turn[] };
export type State = {
  name: string;
  entries: Entry[];
  actions: Action[];
  chats: Conversation[];
  lessons: string[];
  days: string[];
  memory: boolean;
  duels?: import("./duels.ts").PickRecord[];
  welcome?: number;
  target?: 5 | 15 | 30;
  practice?: { date: string; id: string }[];
  saved?: string[];
  canvases?: import("./growth.ts").CanvasDoc[];
};
export type Question = {
  challenge?: { turnId: string; slug: string };
  sourceId?: string;
  question: string;
  mode: Mode;
  slug?: string;
  chatId: string;
  date: string;
  brief?: DecisionBrief;
};
export type TrainingReport = {
  slug: string;
  documents: number;
  wordCount: number;
  examples: number;
  heldOut: number;
  loss: number;
  baseline: number;
};
export type Data = {
  training: TrainingReport[];
  readings: Reading[];
  state: State;
  mentors: Mentor[];
  live: boolean;
  local: boolean;
};
export type Lesson = {
  slug: string;
  idea: string;
  modern: string;
  step: string;
  reflection: string;
  live: boolean;
};
export function day(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function streak(days: string[], now = new Date()) {
  const d = new Date(now);
  if (!days.includes(day(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.includes(day(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function forReading(mentor: Mentor, note: Reading): Mentor {
  if (mentor.slug !== note.slug) throw Error("Reading owner mismatch");
  return mentor.framework === note.concept
    ? mentor
    : {
        ...mentor,
        framework: note.concept,
        source: note.title,
        idea: note.claim,
        step: note.action,
        modern: note.probe,
        reflection: mentor.signature,
      };
}
export function dailyReading(
  date: string,
  mentors: Mentor[],
  notes: Reading[],
) {
  const offset = Math.floor(Date.parse(date) / 86400000);
  const m = mentors[offset % mentors.length];
  const available = notes.filter((s) => s.slug === m.slug);
  return available[Math.floor(offset / mentors.length) % available.length];
}
