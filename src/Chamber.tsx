import { useState } from "react";
import { ArrowRight, Check, Scale, Clock, ShieldCheck } from "lucide-react";
import type { Mentor, Reading, State, Reply } from "./shared";
import type { Write } from "./growth";
import { Portrait } from "./Portrait";
export function Trace({
  memory,
  progress,
}: {
  memory: boolean;
  progress: number;
}) {
  const local =
    import.meta.env.MODE === "render" || import.meta.env.MODE === "standalone";
  const labels = [
    "Scanning 120 passages",
    memory
      ? local
        ? "Checking journal"
        : "Checking journal · FTS5"
      : "Journal off",
    "Applying the framework",
  ];
  return (
    <div className="trace" role="status">
      {labels.map((l, i) => (
        <span className={progress && i < 2 ? "checked" : ""} key={l}>
          {progress && i < 2 ? <Check /> : <i />}
          {l}
        </span>
      ))}
    </div>
  );
}
export function Accountability({
  state,
  today,
  write,
  mentors,
  notes,
  close,
}: {
  state: State;
  today: string;
  write: Write;
  mentors: Mentor[];
  notes: Reading[];
  close: () => void;
}) {
  const pending = state.actions.filter((a) => !a.done);
  const [id, select] = useState(pending[0].id),
    [slug, mentor] = useState("jocko-willink"),
    [why, explain] = useState(""),
    [next, plan] = useState("");
  const action = pending.find((a) => a.id === id)!,
    m = mentors.find((m) => m.slug === slug)!;
  const source = notes.find((n) => n.slug === slug)!;
  const prompt =
    slug === "jocko-willink"
      ? "Which part could you have owned sooner? Name the person you need to contact or the decision you can make."
      : slug === "david-goggins"
        ? "Think of a time you faced this obstacle. Which small, safe move helped you get started?"
        : "Separate what happened from what you assumed. What is still in your control?";
  return (
    <form
      className="audit"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!why.trim() || !next.trim()) return;
        if (
          await write(
            {
              op: "journal",
              entry: {
                type: "Setback",
                date: today,
                id: crypto.randomUUID(),
                text: [
                  m.name + " · Accountability check-in",
                  action.text.slice(0, 1000),
                  "Obstacle — " + why,
                  prompt,
                  "Next step — " + next,
                  source.title + " · " + source.locator,
                ].join("\n"),
              },
            },
            "Check-in saved to Journal",
          )
        )
          close();
      }}
    >
      <h2>Accountability Check-In</h2>
      <label>
        Commitment
        <select value={id} onChange={(e) => select(e.target.value)}>
          {pending.map((a) => (
            <option key={a.id} value={a.id}>
              {a.text}
            </option>
          ))}
        </select>
      </label>
      <small>
        {today > action.created ? "Carried over from " : "Added "}
        {action.created}
      </small>
      <label>
        Mentor
        <select value={slug} onChange={(e) => mentor(e.target.value)}>
          {mentors
            .filter((m) =>
              ["jocko-willink", "david-goggins", "marcus-aurelius"].includes(
                m.slug,
              ),
            )
            .map((m) => (
              <option key={m.slug} value={m.slug}>
                {m.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        What got in the way?
        <textarea
          required
          maxLength={700}
          value={why}
          onChange={(e) => explain(e.target.value)}
        />
      </label>
      {why.trim() && (
        <>
          <div className="step">
            <div className="person">
              <Portrait m={m} />
              {m.name} · {source.concept}
            </div>
            <p>
              {/time|schedule|late|busy/i.test(why)
                ? "Your timing slipped. Reserve a smaller window. "
                : /fear|scared|afraid|worry/i.test(why)
                  ? "Start with a reversible test. "
                  : ""}
              {prompt}
            </p>
            <a href={source.url} rel="noreferrer" target="_blank">
              {source.title} · {source.locator}
            </a>
          </div>
          <label>
            What will you change in the next 24 hours?
            <textarea
              required
              maxLength={700}
              value={next}
              onChange={(e) => plan(e.target.value)}
            />
          </label>
          <button className="primary" disabled={!next.trim()}>
            Log takeaway in Journal <ArrowRight />
          </button>
        </>
      )}
    </form>
  );
}
// Editorial orientations describe the trade-off under discussion, not scores of people.
const orientations: Record<string, [string, string]> = {
  Build: ["shipping sooner", "a small experiment"],
  Protect: ["limiting downside", "a clear stopping rule"],
  Examine: ["checking assumptions", "a testable observation"],
  Practice: ["consistent effort", "a repeatable action"],
  Reflect: ["deliberate judgment", "a pause before acting"],
};
export function stance(r: Reply) {
  const s = r.sourceId?.split("/")[1] ?? "";
  if (
    /risk|ruin|limit|failure|shock|tails|control|uncertainty|inversion|supply-chains|debt|prevention|budget|mistake/.test(
      s,
    )
  )
    return "Protect";
  if (
    /test|observ|truth|measure|incentive|rule|honesty|evidence|reports|baseline|first-principles|explanation|expertise|association|judgment-under/.test(
      s,
    )
  )
    return "Examine";
  if (
    /habit|repetition|memory|ritual|working|practice|training|time-block|mastery|reward|attention|discipline/.test(
      s,
    )
  )
    return "Practice";
  if (
    /meaning|persona|love|judgment|empathy|character|accept|projection|desire|gift|social|thought|overthink|comparison/.test(
      s,
    )
  )
    return "Reflect";
  return /aurelius|seneca|frankl|jung|peterson/.test(r.slug)
    ? "Reflect"
    : /clear|huberman|goggins|newport|attia/.test(r.slug)
      ? "Practice"
      : /taleb|buffett/.test(r.slug)
        ? "Protect"
        : /munger|feynman|dalio/.test(r.slug)
          ? "Examine"
          : "Build";
}
export function Tension({
  panel,
  notes,
  mentors,
}: {
  panel: Reply[];
  notes: Reading[];
  mentors: Mentor[];
}) {
  const labels = panel.map(stance);
  const groups = [...new Set(labels)];
  const terms = panel.map(
    (r) =>
      new Set(notes.find((n) => n.id === r.sourceId)?.tags.split(" ") ?? []),
  );
  const common = [...new Set(terms.flatMap((t) => [...t]))].filter(
    (t) => terms.filter((set) => set.has(t)).length >= 2,
  );
  const agreement = groups.find(
    (g) => labels.filter((x) => x === g).length > 1,
  );
  const who = (i: number) =>
    mentors
      .find((m) => m.slug === panel[i].slug)!
      .name.split(" ")
      .at(-1);
  return (
    <section className="matrix">
      <div className="row between">
        <h3>Agreement & tension</h3>
        <small>Reading comparison</small>
      </div>
      <div className="meter">
        {labels.map((label, i) => (
          <div
            key={i}
            style={{
              borderColor: ["#c8a253", "#77ada7", "#bd94da"][
                groups.indexOf(label)
              ],
            }}
          >
            {who(i)} · {label}
          </div>
        ))}
      </div>
      <p>
        <ShieldCheck />{" "}
        {common.length
          ? "Shared themes include " + common.slice(0, 3).join(", ") + ". "
          : ""}
        {agreement
          ? "Shared priority for " +
            labels
              .map((x, i) => (x === agreement ? who(i) : ""))
              .filter(Boolean)
              .join(" and ") +
            " — " +
            orientations[agreement][1] +
            "."
          : !common.length
            ? "These readings propose different tests for your decision."
            : ""}
      </p>
      <p>
        <Scale />
        {groups.length > 1
          ? "Which comes first, " +
            orientations[groups[0]][0] +
            " or " +
            orientations[groups[1]][0] +
            "?"
          : "These readings align on " +
            orientations[groups[0]][0] +
            ". Compare the steps before choosing one."}
      </p>
    </section>
  );
}
export function Pending({
  state,
  open,
  busy,
  today,
}: {
  state: State;
  open: () => void;
  busy: boolean;
  today: string;
}) {
  const tasks = state.actions.filter((a) => !a.done);
  if (!tasks.length) return null;
  const late = tasks.filter((a) => a.created < today).length;
  return (
    <div className="pending">
      <Clock />
      <span>
        Pending Commitments · {tasks.length}
        {late ? " · " + late + " carried over" : ""}
      </span>
      <button disabled={busy} onClick={open}>
        Accountability Check-In <ArrowRight />
      </button>
    </div>
  );
}
