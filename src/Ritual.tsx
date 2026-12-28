import { DuelHistory } from "./Duel";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Check,
  Flame,
  Bookmark,
  Timer,
  RotateCcw,
  ArrowUpRight,
} from "lucide-react";
import {
  forReading,
  type State,
  type Mentor,
  type Reading,
  type Lesson,
} from "./shared";
import {
  categories,
  deck,
  metrics,
  shift,
  streakInfo,
  type Write,
} from "./growth";
import { Share, Listen } from "./Artifact";
import { Citation } from "./Sources";
import { Portrait } from "./Portrait";
type Props = {
  mentors: Mentor[];
  notes: Reading[];
  today: string;
  state: State;
  study: (s: Reading) => void;
};
function Reflection() {
  const [end, start] = useState(0),
    [time, set] = useState(60);
  useEffect(() => {
    if (!end) return;
    const id = setInterval(() => {
      const n = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      set(n);
      if (!n) start(0);
    }, 250);
    return () => clearInterval(id);
  }, [end]);
  return (
    <div className="row clock">
      <button
        className="text"
        onClick={() => {
          if (!time) set(60);
          start(end ? 0 : Date.now() + (time || 60) * 1000);
        }}
      >
        <Timer />
        {end
          ? "Pause"
          : time === 60
            ? "Reflect"
            : time
              ? "Resume"
              : "Time’s up"}{" "}
        · {Math.floor(time / 60)}:{String(time % 60).padStart(2, "0")}
      </button>
      {time < 60 && (
        <button
          className="icon"
          aria-label="Reset timer"
          onClick={() => {
            start(0);
            set(60);
          }}
        >
          <RotateCcw />
        </button>
      )}
    </div>
  );
}
export function Daily({
  mentors,
  notes,
  state,
  today,
  study,
  reflect,
  saveAction,
  write,
  busy,
  progress,
  personalize,
  custom,
}: Props & {
  reflect: (text: string) => void;
  saveAction: (step: string, name: string) => ReactNode;
  write: Write;
  busy: boolean;
  progress: () => void;
  personalize: (m: Mentor) => ReactNode;
  custom?: Lesson;
}) {
  const cards = deck(mentors, notes, state, today);
  const completed =
    state.practice?.filter((e) => e.date === today).map((e) => e.id) ?? [];
  const [index, go] = useState(completed.length),
    [flip, reveal] = useState(false);
  const touch = useRef(0);
  const i = Math.min(index, cards.length - 1),
    r = cards[i],
    m = forReading(
      mentors.find((a) => a.slug === r.slug)!,
      r,
    );
  const done = completed.includes(r.id),
    saved = !!state.saved?.includes(r.id);
  function move(delta: number) {
    go(Math.max(0, Math.min(cards.length - 1, i + delta)));
    reveal(false);
  }
  function save() {
    write(
      { op: "save", id: r.id, saved: !saved },
      saved ? "Removed from Playbook" : "Saved to Playbook",
    );
  }
  async function complete() {
    if (done || busy) return;
    if (
      await write(
        { op: "practice", id: r.id, date: today },
        "Practice complete · +10 XP",
      )
    ) {
      reveal(false);
      go(completed.length + 1);
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.repeat ||
        document.querySelector("dialog[open]") ||
        (e.target as HTMLElement)?.matches(
          "input,textarea,select,[contenteditable]",
        )
      )
        return;
      switch (e.key.toLowerCase()) {
        case "arrowleft":
          move(-1);
          break;
        case "arrowright":
          move(1);
          break;
        case " ":
          reveal(!flip);
          break;
        case "s":
          save();
          break;
        case "c":
          complete();
          break;
        default:
          return;
      }
      e.preventDefault();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <section className="ritual">
      <div className="row between wrap">
        <h1>Daily 1%</h1>
        <button className="text" onClick={progress}>
          Your progress <ArrowUpRight />
        </button>
      </div>
      <div className="tabs">
        {[5, 15, 30].map((n, j) => (
          <button
            key={n}
            aria-pressed={(state.target ?? 5) === n}
            disabled={busy}
            onClick={async () => {
              if (await write({ op: "target", target: n })) {
                go(completed.length);
                reveal(false);
              }
            }}
          >
            {["Quick 5", "Deep 15", "Full 30 Sprint"][j]}
          </button>
        ))}
      </div>
      <div className="row between">
        <div className="eyebrow">
          {today} · {completed.length} / {cards.length} complete
        </div>
        <Reflection key={r.id} />
      </div>
      <progress value={completed.length} max={cards.length} />
      {completed.length === cards.length && (
        <button className="text" onClick={progress}>
          <Check />
          Sprint complete · View your streak
        </button>
      )}
      <div
        className="stack"
        key={r.id}
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - touch.current;
          if (Math.abs(dx) > 65) move(dx < 0 ? 1 : -1);
        }}
      >
        <div className="row between">
          <div className="person">
            <Portrait m={m} />
            <span>
              {m.name}
              <small>{m.topic}</small>
            </span>
          </div>
          <span className="eyebrow">
            {i + 1} / {cards.length}
          </span>
        </div>
        <h2>{r.concept}</h2>
        <p className="lead">{r.claim}</p>
        <Citation source={r} showClaim={false} />
        <button
          className="text"
          aria-expanded={flip}
          onClick={() => reveal(!flip)}
        >
          <RotateCcw />
          {flip ? "Hide exercise" : "Reveal exercise"}
        </button>
        {flip && (
          <div className="step">
            <p>{r.action}</p>
            <p className="reflect">{r.probe}</p>
            {custom?.slug === m.slug && custom.idea === m.idea && (
              <p>{custom.modern}</p>
            )}
            <div className="row wrap">
              {saveAction(r.action, m.name)}
              <button className="text" onClick={() => reflect(r.probe)}>
                Reflect in journal
              </button>
            </div>
            {personalize(m)}
          </div>
        )}
        <div className="row wrap tools">
          <button className="text" onClick={save} aria-pressed={saved}>
            <Bookmark />
            {saved ? "Saved to Playbook" : "Save to Playbook"}
          </button>
          <button className="text" onClick={() => study(r)}>
            Ask Mentor Deeper <ArrowUpRight />
          </button>
          <Listen
            text={[m.name, r.concept, r.claim, r.action, r.probe].join(". ")}
          />
          <Share
            title={m.name + " · " + r.concept}
            text={r.claim}
            notes={[r]}
          />
        </div>
      </div>
      <div className="row between">
        <button
          className="secondary"
          aria-label="Previous card"
          disabled={!i}
          onClick={() => move(-1)}
        >
          <ChevronLeft />
        </button>
        <button className="primary" disabled={done || busy} onClick={complete}>
          <Check />
          {done ? "Completed today" : "Complete today’s practice"}
        </button>
        <button
          className="secondary"
          aria-label="Next card"
          disabled={i === cards.length - 1}
          onClick={() => move(1)}
        >
          <ChevronRight />
        </button>
      </div>
      <small className="keys">
        ← → Navigate　 Space Reveal　 S Save　 C Complete
      </small>
    </section>
  );
}
function Radar({ counts }: { counts: number[] }) {
  const point = (i: number, r: number) => [
    180 + Math.sin((i * Math.PI) / 3) * r,
    130 - Math.cos((i * Math.PI) / 3) * r,
  ];
  const shape = (r: number) =>
    counts.map((_, i) => point(i, r).join(",")).join(" ");
  return (
    <svg
      className="radar"
      viewBox="0 0 360 260"
      aria-label="Domain balance"
      role="img"
    >
      {[22, 44, 66, 88].map((r) => (
        <polygon key={r} points={shape(r)} fill="none" stroke="var(--border)" />
      ))}
      <polygon
        points={counts
          .map((n, i) => point(i, (n * 88) / Math.max(1, ...counts)).join(","))
          .join(" ")}
        stroke="var(--accent)"
        fill="var(--gold)"
        fillOpacity=".2"
      />
      {counts.map((n, i) => {
        const [x, y] = point(i, 116),
          [a, b] = point(i, 88);
        return (
          <g key={i}>
            <path d={`M180 130 L${a} ${b}`} stroke="var(--border)" />
            <text
              x={x}
              y={y + 4}
              textAnchor="middle"
              fontSize="12"
              fill="var(--text)"
            >
              {categories[i]} · {n}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
export function Progress({ mentors, notes, state, today, study }: Props) {
  const [query, search] = useState("");
  const info = streakInfo(state.days, today),
    stats = metrics(state, mentors, notes);
  const dates = Array.from({ length: 365 }, (_, i) => shift(today, i - 364));
  const tally = new Map(state.days.map((d) => [d, 1]));
  for (const e of [...(state.practice ?? []), ...(state.canvases ?? [])])
    tally.set(e.date, (tally.get(e.date) ?? 0) + 1);
  for (const e of stats.done) tally.set(e.done, (tally.get(e.done) ?? 0) + 1);
  const saved = notes.filter(
    (n) =>
      state.saved?.includes(n.id) ||
      (state.lessons.includes(n.slug) &&
        mentors.find((m) => m.slug === n.slug)?.framework === n.concept),
  );
  const matches = (t: string) =>
    t.toLowerCase().includes(query.toLowerCase().trim());
  const ref =
    notes.find((n) => n.id === state.practice?.at(-1)?.id) ??
    notes.find((n) => n.concept === "Habit stacking")!;
  return (
    <div className="progress-view">
      <h1>Progress</h1>
      <div className="paper stats">
        <div>
          <div className="eyebrow">Current streak</div>
          <h2>
            <Flame />
            {info.value} {info.value === 1 ? "day" : "days"}
          </h2>
          <small>
            {info.freeze
              ? "Grace freeze used on " + info.freeze
              : "One missed day protected per streak"}
          </small>
        </div>
        <div>
          <div className="eyebrow">Rank · {stats.xp} XP</div>
          <h2>{stats.rank}</h2>
          <small>
            {stats.next
              ? stats.next - stats.xp + " XP to next rank"
              : "Highest rank reached"}
          </small>
        </div>
        <Share
          title={stats.rank + " · " + stats.xp + " XP"}
          text={
            info.value +
            (info.value === 1 ? " day" : " days") +
            " of practice. " +
            ref.claim
          }
          notes={[ref]}
        />
      </div>
      <small>
        Daily card or duel +10 XP · Completed action +20 XP · Saved canvas +30
        XP
      </small>
      <DuelHistory
        state={state}
        mentors={mentors}
        notes={notes}
        study={study}
      />
      <div className="paper">
        <h2>365 days of practice</h2>
        <small>
          {dates.filter((d) => tally.has(d)).length} active days · through{" "}
          {today}
        </small>
        <div className="heat" role="img" aria-label="365 day activity heatmap">
          {dates.map((d) => (
            <i
              key={d}
              title={d + " · " + (tally.get(d) ?? 0)}
              data-level={Math.min(4, tally.get(d) ?? 0)}
            />
          ))}
        </div>
        <h2>Domain balance</h2>
        <Radar counts={stats.counts} />
        <small>
          Completed cards, mentor actions and saved frameworks by domain.
        </small>
      </div>
      <h2>Personal Playbook</h2>
      <input
        type="search"
        placeholder="Search your Playbook"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {saved
        .filter((r) =>
          matches(
            r.concept + " " + r.claim + " " + r.slug.replaceAll("-", " "),
          ),
        )
        .map((r) => (
          <button className="list" key={r.id} onClick={() => study(r)}>
            <span>
              {r.concept}
              <small>{r.claim}</small>
            </span>
            <ArrowUpRight />
          </button>
        ))}
      {stats.done
        .filter((a) => matches(a.text + a.source))
        .map((a) => (
          <p key={a.id} className="step">
            {a.text}
            <small>
              {a.source} · {a.done}
            </small>
          </p>
        ))}
      {!saved.length && !stats.done.length && (
        <p>
          Save daily cards, finish lessons or check off actions to collect them
          here.
        </p>
      )}
    </div>
  );
}
