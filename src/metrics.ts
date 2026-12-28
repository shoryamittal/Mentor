// These fixed identifiers are the complete analytics vocabulary.
// Never add free text, mentor names, profile data or book identifiers.
export const labels = {
  daily: "Daily 1% opened",
  academy: "Academy opened",
  lesson: "Lesson opened",
  journalView: "Journal opened",
  duelView: "Duel opened",
  chat: "Council chat",
  round: "Roundtable",
  cross: "Cross-examination",
  duel: "Daily Duel completed",
  review: "Duel follow-up",
  practice: "Daily practice",
  learn: "Lesson completed",
  adapt: "Personalized lesson",
  quiz: "Knowledge quiz",
  lab: "Frameworks Lab",
  canvas: "Worksheet saved",
  map: "Constellation",
  source: "Source inspector",
  library: "Source library",
  letters: "38 Letters",
  mentor: "Mentor profile",
  journal: "Journal saved",
  tasks: "Action list",
  action: "Action saved",
  done: "Action completed",
  checkin: "Accountability check-in",
  playbook: "Saved to Playbook",
  progress: "Progress",
  listen: "Audio briefing",
  share: "Share card exported",
  reminder: "Calendar reminder",
  history: "Chat history",
} as const;
export type Feature = keyof typeof labels;
export const features = Object.keys(labels) as Feature[];
export type MetricDay = {
  date: string;
  visitors: number;
  returning: number;
  previous: number;
  usage: Partial<
    Record<Feature, { uses: number; users: number; back: number }>
  >;
};
export type BackupStatus = {
  latest: number;
  daily: number;
  pending: boolean;
  failed: boolean;
  recovered: number;
  fallback: boolean;
};
export type Report = {
  backup?: BackupStatus;
  asOf: string;
  since: string;
  days: MetricDay[];
};
