import { Consent } from "./Usage";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowLeft,
  Check,
  BriefcaseBusiness,
  Focus,
  Mountain,
  HeartPulse,
  Compass,
  Waves,
  BookOpen,
  Layers,
  UsersRound,
  NotebookPen,
  Search,
} from "lucide-react";
import { goals, tools, type Write } from "./growth";
import type { Mentor, Reading } from "./shared";
import { Portrait } from "./Portrait";

export function Horizon() {
  return (
    <div className="horizon" aria-hidden>
      <div className="sky" />
      <svg
        viewBox="-250 -125 500 150"
        fill="none"
        stroke="currentColor"
        strokeWidth=".55"
      >
        <circle r="103" strokeDasharray="1 4" />
        <circle r="76" opacity=".5" />
        {Array.from({ length: 91 }, (_, i) => (
          <path
            key={i}
            transform={`rotate(${i * 2 - 90})`}
            d={`M0 -48V-${i % 5 ? 66 : 87}`}
            opacity={i % 5 ? 0.55 : 1}
          />
        ))}
        <defs>
          <pattern
            id="striae"
            width="3"
            height="3"
            patternUnits="userSpaceOnUse"
          >
            <path d="M0 0H3" strokeWidth="1.8" />
          </pattern>
        </defs>
        <circle r="43" fill="url(#striae)" />
        <path d="M-236 0H236M-150 -9H150M-118 -17H118" opacity=".5" />
        {[-150, -90, 0, 90, 150].map((x, i) => (
          <path
            key={x}
            fill="currentColor"
            transform={`translate(${x} ${[-36, -76, -102, -76, -36][i]})`}
            d="M0-7Q1 0 5 0Q1 0 0 7Q-1 0-5 0Q-1 0 0-7"
          />
        ))}
      </svg>
      <div className="ranges" />
    </div>
  );
}
const icons = [BriefcaseBusiness, Focus, Mountain, HeartPulse, Compass, Waves];
export function Welcome({
  mentors,
  write,
  today,
  busy,
}: {
  mentors: Mentor[];
  write: Write;
  today: string;
  busy: boolean;
}) {
  const [step, advance] = useState(0),
    [goal, pick] = useState(0);
  const battle = goals[goal];
  const team = battle.team.map((slug) => mentors.find((m) => m.slug === slug)!);
  const finish = (goal: number) => write({ op: "welcome", goal, date: today });
  return (
    <section className="welcome">
      <div className="row between mast">
        <div className="row">
          <img src="/temple.svg" width={36} alt="" />
          The Mentor Council
        </div>
        <button disabled={busy} onClick={() => finish(-1)}>
          Skip for now <ArrowRight />
        </button>
      </div>
      <div className="welcome-inner" key={step}>
        <Horizon />
        <div className="folio">
          0{step + 1} / 03 <span />{" "}
          {["Your focus", "Your council", "Your first step"][step]}
        </div>
        {step === 0 ? (
          <>
            <h1>
              What’s your biggest <em>challenge?</em>
            </h1>
            <p>Choose a focus and we’ll match you with three mentors.</p>
            <div className="battles">
              {goals.map((g, i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={g.label}
                    onClick={() => {
                      pick(i);
                      advance(1);
                    }}
                  >
                    <Icon />
                    <span>{g.label}</span>
                    <ArrowUpRight />
                  </button>
                );
              })}
            </div>
          </>
        ) : step === 1 ? (
          <>
            <h1>
              Meet your <em>starter council.</em>
            </h1>
            <p>Three perspectives on {battle.label.toLowerCase()}.</p>
            <div className="starter">
              {team.map((m, i) => (
                <div key={m.slug}>
                  <Portrait m={m} />
                  <div>
                    <h2>{m.name}</h2>
                    <small>{battle.reasons[i]}</small>
                  </div>
                </div>
              ))}
            </div>
            <button className="primary" onClick={() => advance(2)}>
              Get my first challenge <ArrowRight />
            </button>
          </>
        ) : (
          <>
            <h1>
              Your first <em>24 hours.</em>
            </h1>
            <div className="challenge">
              <Portrait m={team[0]} />
              <div className="eyebrow">
                {team[0].name} · {team[0].framework}
              </div>
              <p>{battle.action}</p>
              <small>Accept to add this action and start your streak.</small>
            </div>
            <button
              className="primary"
              disabled={busy}
              onClick={() => finish(goal)}
            >
              <Check /> Accept Challenge
            </button>
          </>
        )}
        {step > 0 && (
          <button className="back text" onClick={() => advance(step - 1)}>
            <ArrowLeft /> Back
          </button>
        )}
        {import.meta.env.MODE === "render" && <Consent />}
        <div className="progress-dots">
          {[0, 1, 2].map((n) => (
            <i key={n} className={step === n ? "selected" : ""} />
          ))}
        </div>
      </div>
    </section>
  );
}
export function Palette({
  mentors,
  notes,
  direct,
  study,
  lab,
  round,
  journal,
}: {
  mentors: Mentor[];
  notes: Reading[];
  direct: (m: Mentor) => void;
  study: (s: Reading) => void;
  lab: (i: number) => void;
  round: () => void;
  journal: () => void;
}) {
  const [query, search] = useState(""),
    [index, set] = useState(0);
  const items = [
    {
      label: "Launch a Roundtable",
      type: "Council",
      go: round,
      icon: UsersRound,
    },
    {
      label: "Log a Journal reflection",
      type: "Journal",
      go: journal,
      icon: NotebookPen,
    },
    ...tools.map((t, i) => ({
      label: t.name,
      type: "Frameworks Lab",
      go: () => lab(i),
      icon: Layers,
    })),
    ...mentors.map((m) => ({
      label: m.name,
      type: m.topic,
      go: () => direct(m),
      icon: UsersRound,
    })),
    ...notes.map((s) => ({
      label: s.concept,
      type: mentors.find((m) => m.slug === s.slug)!.name,
      go: () => study(s),
      icon: BookOpen,
      extra: s.tags + " " + s.title + " " + s.claim + " " + s.excerpt,
    })),
  ].filter((x) =>
    (x.label + " " + x.type + " " + ("extra" in x ? x.extra : ""))
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="palette">
      <h2>Command palette</h2>
      <label className="search">
        <Search />
        <input
          autoFocus
          placeholder="Mentors, passages, frameworks…"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            set(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") items[index]?.go();
            if (items.length && ["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              const next =
                (index + (e.key === "ArrowDown" ? 1 : -1) + items.length) %
                items.length;
              set(next);
              document
                .getElementById("command-" + next)
                ?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
      </label>
      <div>
        {items.map(({ label, type, go, icon: Icon }, i) => (
          <button
            key={label + type}
            id={"command-" + i}
            className={"list " + (i === index ? "picked" : "")}
            onClick={go}
          >
            <Icon />
            <span className="grow">{label}</span>
            <small>{type}</small>
          </button>
        ))}
        {!items.length && <p>No matching commands</p>}
      </div>
    </div>
  );
}
