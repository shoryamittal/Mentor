import type { State } from "./shared.ts";

export const outcomes = [
  "Helped",
  "Mixed",
  "Didn’t help",
  "Didn’t try it",
] as const;
export type Outcome = (typeof outcomes)[number];
export type PickRecord = {
  date: string;
  key: string;
  side: 0 | 1;
  outcome?: Outcome;
};
type Path = [source: string, label: string, move: string];
type Duel = { key: string; question: string; paths: [Path, Path] };
const match = (key: string, question: string, a: Path, b: Path): Duel => ({
  key,
  question,
  paths: [a, b],
});

// Each row follows the onboarding goal order. The choices are editorial exercises.
export const duels = [
  match(
    "pay",
    "You want to earn more. Where do you start?",
    [
      "naval-ravikant/specific-knowledge",
      "Find your rare skill",
      "Ask a colleague what they come to you for. Turn their answer into one service you could offer.",
    ],
    [
      "alex-hormozi/choosing-a-market",
      "Find a paying customer",
      "Ask one potential customer what problem they already spend money trying to solve.",
    ],
  ),
  match(
    "start",
    "You have an hour and zero motivation. First move?",
    [
      "james-clear/two-minute-rule",
      "Make it tiny",
      "Open the project and spend two minutes on the smallest possible piece. You can stop there.",
    ],
    [
      "cal-newport/time-blocking",
      "Protect the hour",
      "Reserve the hour on your calendar. Put one specific deliverable in the title and silence alerts.",
    ],
  ),
  match(
    "rejection",
    "Your application got rejected. What now?",
    [
      "david-goggins/the-cookie-jar",
      "Recall a comeback",
      "Write down one past rejection you recovered from. Repeat the first useful step you took then.",
    ],
    [
      "jocko-willink/extreme-ownership",
      "Own one change",
      "Circle one weak spot you can improve. Rewrite that part of your application before the next submission.",
    ],
  ),
  match(
    "energy",
    "Your mornings feel sluggish. What would you change?",
    [
      "andrew-huberman/circadian-timing",
      "Start with daylight",
      "Plan a short outdoor break after waking. Notice your energy later in the morning.",
    ],
    [
      "james-clear/habit-stacking",
      "Pair two routines",
      "After your first drink of water, take a short walk. Use the drink as your reminder.",
    ],
  ),
  match(
    "launch",
    "You have a weekend to test an idea. What comes first?",
    [
      "charlie-munger/inversion",
      "Find the fatal flaw",
      "Imagine nobody uses it. Write down the most likely reason and ask a potential user about it.",
    ],
    [
      "elon-musk/first-principles",
      "Strip it down",
      "List what the user actually needs. Build the smallest version that delivers just that.",
    ],
  ),
  match(
    "message",
    "A message makes you angry. How do you reply?",
    [
      "seneca/delay-before-judgment",
      "Buy some time",
      "Save the reply as a draft. Walk away and read it again before you send it.",
    ],
    [
      "marcus-aurelius/judgment-under-pressure",
      "Check your story",
      "Copy the exact words you received. Write your interpretation separately and ask one clarifying question.",
    ],
  ),
  match(
    "spending",
    "Your paycheck seems to disappear. What do you check?",
    [
      "john-d-rockefeller/ledger-a",
      "Follow the money",
      "Estimate yesterday’s spending from memory, then compare it with your receipts. Flag the biggest surprise.",
    ],
    [
      "naval-ravikant/choosing-desires",
      "Question a want",
      "Look at one planned purchase. Write down the desire behind it and decide whether it still matters.",
    ],
  ),
  match(
    "distraction",
    "Your phone keeps winning. What do you try?",
    [
      "james-clear/designing-the-environment",
      "Change the room",
      "Move your charger outside your workspace. Start your next task with the phone out of reach.",
    ],
    [
      "cal-newport/training-concentration",
      "Train your focus",
      "Choose ten minutes of uninterrupted work. Each time you want to switch, return to the same paragraph.",
    ],
  ),
  match(
    "stage",
    "You have to speak in front of a crowd. How do you prepare?",
    [
      "jordan-peterson/reading-an-audience",
      "Read the room",
      "Rehearse your opening with one listener. Watch where they lean in or lose interest, then adjust.",
    ],
    [
      "viktor-frankl/situational-meaning",
      "Picture one listener",
      "Think of one person who needs this talk. Write the sentence that would help them most.",
    ],
  ),
  match(
    "fitness",
    "You want movement to be a habit. What will guide you?",
    [
      "peter-attia/backcasting-healthspan",
      "Picture your future",
      "Name an activity you want to enjoy decades from now. Pick one small piece of it to practice today.",
    ],
    [
      "james-clear/identity-based-habits",
      "Act like that person",
      "Finish the sentence “I’m someone who moves by…” and do one easy version of that activity.",
    ],
  ),
  match(
    "deadline",
    "A project is slipping. Where do you intervene?",
    [
      "jocko-willink/prioritize-and-execute",
      "Pick one priority",
      "Choose the single delay blocking everyone else. Tell the team what you’ll handle first.",
    ],
    [
      "ray-dalio/systems-design",
      "Fix the handoff",
      "Trace one late task from start to finish. Give the slowest handoff a clear owner and trigger.",
    ],
  ),
  match(
    "comparison",
    "Everyone online seems ahead of you. What helps?",
    [
      "chris-williamson/comparison-groups",
      "Change the comparison",
      "Compare your work with someone who started when you did. Identify one habit you can learn from them.",
    ],
    [
      "carl-jung/persona",
      "Look behind the image",
      "Write down what your own public profile leaves out. Consider what you might be missing in someone else’s.",
    ],
  ),
  match(
    "career",
    "Two job offers, similar pay. How do you choose?",
    [
      "robert-greene/apprenticeship",
      "Look for a teacher",
      "Ask each manager who would review your work and how often you would get feedback.",
    ],
    [
      "warren-buffett/durable-advantage",
      "Look for staying power",
      "Find one reason customers might still choose each company five years from now. Check it against a customer review.",
    ],
  ),
  match(
    "overload",
    "You have six unfinished projects. What has to go?",
    [
      "cal-newport/slow-productivity",
      "Pause a project",
      "Move one project to a later date. Tell the people involved when you will reconsider it.",
    ],
    [
      "seneca/time-as-property",
      "Protect your time",
      "Review tomorrow’s calendar. Reclaim one commitment that serves no clear purpose.",
    ],
  ),
  match(
    "stuck",
    "You’ve been avoiding a hard conversation. How do you begin?",
    [
      "jordan-peterson/voluntary-challenge",
      "Take a smaller risk",
      "Practice saying the hardest sentence privately. Then ask the other person for a time to talk.",
    ],
    [
      "robert-greene/strategic-empathy",
      "Take their side",
      "Write the strongest version of their concern. Open by asking whether you understood it correctly.",
    ],
  ),
  match(
    "winddown",
    "Work follows you into the evening. What will you do?",
    [
      "cal-newport/shutdown-ritual",
      "Close the day",
      "List every unfinished task and schedule the first one for tomorrow. Close your work tabs.",
    ],
    [
      "naval-ravikant/attention-to-the-present",
      "Return to the moment",
      "Spend five minutes on an ordinary evening activity without checking work. Notice when your attention wanders.",
    ],
  ),
  match(
    "risk",
    "A side project could get expensive. What’s your rule?",
    [
      "nassim-taleb/avoiding-ruin",
      "Set a hard limit",
      "Decide how much time or money you could lose without affecting essentials. Write down your stopping point.",
    ],
    [
      "elon-musk/budgeting-for-failed-attempts",
      "Plan for retries",
      "Estimate the cost of a failed trial. Shrink the first test until you have room to try again.",
    ],
  ),
  match(
    "silence",
    "A close friend hasn’t replied in days. What now?",
    [
      "carl-jung/competing-explanations-for-withdrawal",
      "Consider other causes",
      "Write down two explanations for the silence that have nothing to do with you.",
    ],
    [
      "seneca/help-before-the-request",
      "Offer something small",
      "Send a low-pressure offer of practical help that your friend can easily decline.",
    ],
  ),
  match(
    "clients",
    "Your first client is happy. What do you ask next?",
    [
      "alex-hormozi/referrals-as-product-feedback",
      "Learn what stood out",
      "Ask what would make this work worth recommending to a friend. Listen for a specific benefit.",
    ],
    [
      "naval-ravikant/repeated-games",
      "Build a relationship",
      "Ask what the client needs next month. Make one small promise you can reliably keep.",
    ],
  ),
  match(
    "study",
    "An exam is coming up. How do you test yourself?",
    [
      "richard-feynman/explanatory-compression",
      "Teach it simply",
      "Explain the hardest concept in three plain sentences. Revisit the first point where you needed jargon.",
    ],
    [
      "david-goggins/reconstructing-a-page",
      "Rebuild from memory",
      "Close your notes and reconstruct one page from memory. Check the original and mark the gaps.",
    ],
  ),
  match(
    "setback",
    "A team experiment failed. How do you recover?",
    [
      "bill-gates/sharing-what-failed",
      "Share the lesson",
      "Write a short note about what failed and what you wish another team had told you before you began.",
    ],
    [
      "ray-dalio/radical-open-mindedness",
      "Invite disagreement",
      "Ask someone who doubted the plan which early signal they noticed. Listen before defending your choice.",
    ],
  ),
  match(
    "trend",
    "A new wellness trend is everywhere. What do you check?",
    [
      "peter-attia/checking-study-populations",
      "Check who was studied",
      "Find the original study. Compare the participants and their circumstances with yours before drawing conclusions.",
    ],
    [
      "richard-feynman/intellectual-honesty",
      "Look for contrary evidence",
      "Search for a result that contradicts the headline. Write down the biggest uncertainty you find.",
    ],
  ),
  match(
    "tools",
    "Your team wants a faster tool. What should you measure?",
    [
      "jensen-huang/design-from-the-workload",
      "Start with the user",
      "Trace one real job from request to delivery. Identify the wait that the customer actually experiences.",
    ],
    [
      "bill-gates/measurement-loops",
      "Run a comparison",
      "Time one task with the current tool and the proposed replacement. Compare error counts as well as speed.",
    ],
  ),
  match(
    "waiting",
    "A big decision is out of your hands. Where do you put your energy?",
    [
      "marcus-aurelius/limits-of-control",
      "Name what you control",
      "Split your worries into what you can influence and what you cannot. Schedule one action from the first list.",
    ],
    [
      "viktor-frankl/freedom-within-constraints",
      "Choose your response",
      "Name the constraint, then write one way you want to treat the people around you while you wait.",
    ],
  ),
];

export function duelFor(state: State, date: string) {
  const history = state.duels ?? [];
  const played = history.find((p) => p.date === date);
  if (played) return duels.find((d) => d.key === played.key)!;
  const start = Math.max(0, state.welcome ?? 0);
  return duels[(start + history.length) % duels.length];
}
export function chosen(p: PickRecord) {
  return duels.find((d) => d.key === p.key)!.paths[p.side];
}
