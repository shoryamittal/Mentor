import { useState } from "react";
import {
  ArrowRight,
  ArrowLeftRight,
  Plus,
  Send,
  Check,
  Trash2,
} from "lucide-react";
import {
  tools,
  validFields,
  category,
  group,
  categories,
  type CanvasDoc,
  type Write,
} from "./growth";
import type { Mentor, Reading, State } from "./shared";
import { Portrait } from "./Portrait";
const defaults = [
  ["7", "6", "3", "4"],
  ["90", "100", "", ""],
  ["", "", "", "", "", ""],
  [],
  ["", "", "", ""],
];
const names = [
  ["Dream outcome", "Perceived likelihood", "Time delay", "Effort & sacrifice"],
  ["Protected share", "Available units", "Protected base", "Upside experiment"],
  [
    "Failure 1",
    "Guardrail 1",
    "Failure 2",
    "Guardrail 2",
    "Failure 3",
    "Guardrail 3",
  ],
  [],
  ["Assumption", "Fundamental truth", "Evidence or test", "Rebuilt solution"],
];
export function result(tool: number, f: string[]) {
  if (tool === 0)
    return "Value score · " + ((+f[0] * +f[1]) / (+f[2] * +f[3])).toFixed(2);
  if (tool === 1)
    return (
      ((+f[0] * +f[1]) / 100).toFixed(2) +
      " protected · " +
      (((100 - +f[0]) * +f[1]) / 100).toFixed(2) +
      " at risk"
    );
  return "";
}
// A local stress test remains available even with no generation engine.
function stressTest(tool: number, fields: string[]) {
  switch (tool) {
    case 0: {
      const [outcome, confidence, delay, effort] = fields.map(Number);
      if (confidence < outcome)
        return "The outcome scores higher than confidence in reaching it. What proof could you show someone before they commit?";
      if (delay > effort)
        return "What small result could someone see on the first day while they wait for the full outcome?";
      return "Which step could you remove without reducing the chance of success? Change the effort rating and compare the score.";
    }
    case 1:
      return +fields[0] < 90
        ? "More than a tenth is exposed. If the experiment fails completely, which essential commitment would be affected first?"
        : "Can a failed experiment draw on the protected base through fees, debt or extra time? Set a stopping rule before you begin.";
    case 2:
      return new Set(fields.map((f) => f.trim().toLowerCase())).size < 6
        ? "Two entries repeat. Give each failure a distinct warning sign and one safeguard that addresses it."
        : "Which safeguard takes longest to put in place? Assign it an owner and decide how early you need to act.";
    case 3:
      if (!fields.some((f) => f.startsWith("0")))
        return "Everything sits outside your control. Add one response you can choose even if nothing else changes.";
      if (!fields.some((f) => f.startsWith("1")))
        return "Does any item depend on another person saying yes? Separate your request from their decision.";
      return "Choose one concern outside your control. Which action in the other column would still help if the outcome went against you?";
    default:
      return fields[0].trim().toLowerCase() === fields[1].trim().toLowerCase()
        ? "Your assumption and your fundamental truth match. What could you measure independently to separate them?"
        : "If the assumption turned out to be false, which part of the rebuilt solution would still work? Test that part first.";
  }
}
function summarize(doc: CanvasDoc) {
  const { tool, fields: f } = doc;
  return [
    "Critique my " +
      tools[tool].name +
      " for " +
      doc.title +
      ". What should I change?",
    result(tool, f),
    "Review question — " + stressTest(tool, f),
    ...f.map((s, i) =>
      tool === 3
        ? (s[0] === "0" ? "Within control — " : "Outside control — ") +
          s.slice(1)
        : names[tool][i] + " — " + s,
    ),
  ]
    .filter(Boolean)
    .join("\n");
}
type LabProps = {
  initial: number;
  set: (i: number) => void;
  notes: Reading[];
  study: (s: Reading) => void;
  state: State;
  write: Write;
  today: string;
  launch: (
    q: string,
    slug: string,
    round?: boolean,
    send?: boolean,
    pin?: Reading,
  ) => void;
  busy: boolean;
};
export function Lab({
  initial,
  set,
  notes,
  study,
  state,
  write,
  today,
  launch,
  busy,
}: LabProps) {
  const [doc, edit] = useState<CanvasDoc>(),
    [title, name] = useState(""),
    [fields, fill] = useState(defaults[initial]),
    [stressor, add] = useState("");
  const tool = tools[initial];
  function basis(slug: string) {
    const ids: Record<string, string> = {
      "marcus-aurelius": "limits-of-control",
      seneca: "adversity-and-character",
      "richard-feynman": "imagining-a-testable-law",
    };
    return notes.find(
      (n) => n.slug === slug && (!ids[slug] || n.id === slug + "/" + ids[slug]),
    )!;
  }
  function critique(d: CanvasDoc) {
    const slug = tools[d.tool].slugs[0];
    launch(summarize(d), slug, false, true, basis(slug));
  }
  const select = (i: number, d?: CanvasDoc) => {
    set(i);
    edit(d);
    name(d?.title ?? "");
    fill(d?.fields ?? defaults[i]);
    add("");
  };
  const update = (i: number, v: string) =>
    fill(fields.map((s, j) => (i === j ? v : s)));
  const move = (i: number, k: number) => {
    if (Number.isInteger(i) && fields[i])
      update(i, String(k) + fields[i].slice(1));
  };
  const valid = !!title.trim() && validFields(initial, fields);
  async function save(send: boolean) {
    if (!valid || busy) return;
    const d = {
      id: doc?.id ?? crypto.randomUUID(),
      title,
      tool: initial,
      date: today,
      fields,
    };
    if (await write({ op: "canvas", doc: d }, "Canvas saved")) {
      edit(d);
      if (send) critique(d);
    }
  }
  return (
    <div className="lab">
      <div className="tool-picker">
        {tools.map((t, i) => (
          <button
            key={t.name}
            aria-pressed={initial === i}
            onClick={() => select(i)}
          >
            <small>0{i + 1}</small>
            {t.name}
          </button>
        ))}
      </div>
      <div className="paper">
        <div className="row between wrap">
          <div className="eyebrow">Canvas 0{initial + 1}</div>
          <button className="text" onClick={() => select(initial)}>
            <Plus /> New canvas
          </button>
        </div>
        <h2>{tool.name}</h2>
        <div className="row wrap">
          {tool.slugs.map((s) => {
            const source = basis(s);
            return (
              <button className="text" key={s} onClick={() => study(source)}>
                {s
                  .split("-")
                  .map((w) => w[0].toUpperCase() + w.slice(1))
                  .join(" ")}{" "}
                · {source.concept}
                <ArrowRight />
              </button>
            );
          })}
        </div>
        <p>{tool.hint}</p>
        <label>
          Decision or goal
          <input
            maxLength={120}
            placeholder="Give this canvas a name"
            value={title}
            onChange={(e) => name(e.target.value)}
          />
        </label>
        {initial === 3 ? (
          <>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                if (stressor.trim() && fields.length < 12) {
                  fill([...fields, "0" + stressor.trim()]);
                  add("");
                }
              }}
            >
              <input
                aria-label="Stressor"
                maxLength={230}
                placeholder="Add a stressor"
                value={stressor}
                onChange={(e) => add(e.target.value)}
              />
              <button
                disabled={!stressor.trim() || fields.length >= 12}
                className="secondary"
              >
                Add
              </button>
            </form>
            <div className="sorter">
              {["In My Control", "Outside Control"].map((label, k) => (
                <div
                  key={k}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData("application/concern");
                    if (id) move(+id, k);
                  }}
                >
                  <h3>{label}</h3>
                  {fields.map(
                    (f, i) =>
                      +f[0] === k && (
                        <div className="row" key={i}>
                          <button
                            className="grow"
                            draggable
                            onDragStart={(e) =>
                              e.dataTransfer.setData(
                                "application/concern",
                                String(i),
                              )
                            }
                            onClick={() => move(i, 1 - k)}
                          >
                            {f.slice(1)}
                            <ArrowLeftRight />
                          </button>
                          <button
                            aria-label={"Remove " + f.slice(1)}
                            onClick={() =>
                              fill(fields.filter((_, j) => j !== i))
                            }
                          >
                            <Trash2 />
                          </button>
                        </div>
                      ),
                  )}
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className={"worksheet tool" + initial}>
            {names[initial].map((label, i) => {
              const range = initial === 0 || (initial === 1 && i === 0);
              return (
                <label key={label}>
                  {label}{" "}
                  {range && (
                    <output>
                      {fields[i]}
                      {initial === 1 ? "%" : "/10"}
                    </output>
                  )}
                  {range ? (
                    <input
                      type="range"
                      min={1}
                      max={initial === 0 ? 10 : 99}
                      value={fields[i]}
                      onChange={(e) => update(i, e.target.value)}
                    />
                  ) : initial === 1 && i === 1 ? (
                    <input
                      type="number"
                      min={1}
                      max="1000000000000"
                      value={fields[i]}
                      onChange={(e) => update(i, e.target.value)}
                    />
                  ) : (
                    <textarea
                      rows={2}
                      maxLength={240}
                      value={fields[i]}
                      onChange={(e) => update(i, e.target.value)}
                    />
                  )}
                </label>
              );
            })}
          </div>
        )}
        {initial === 1 && (
          <div className="allocation">
            <div style={{ width: fields[0] + "%" }} />
          </div>
        )}
        {initial <= 1 && <h3 className="result">{result(initial, fields)}</h3>}
        {validFields(initial, fields) && (
          <div className="step">
            <div className="eyebrow">Stress test</div>
            <p>{stressTest(initial, fields)}</p>
          </div>
        )}
        <div className="row wrap">
          <button
            disabled={busy || !valid}
            className="primary"
            onClick={() => save(false)}
          >
            <Check /> Save canvas
          </button>
          <button
            className="secondary"
            disabled={busy || !valid}
            onClick={() => save(true)}
          >
            <Send /> Send to Council for Critique
          </button>
        </div>
      </div>
      <small>
        Critique sends the worksheet as a new chat question. Keep private
        details out of it.
      </small>
      <h2>Saved canvases</h2>
      {!state.canvases?.length && (
        <p>Your completed worksheets will appear here.</p>
      )}
      {state.canvases?.map((d) => (
        <div className="row between" key={d.id}>
          <button
            className="list grow"
            onClick={() => {
              select(d.tool, d);
              document.querySelector("main")?.scrollTo(0, 0);
            }}
          >
            <span>
              {d.title}
              <small>
                {tools[d.tool].name} · {d.date}
              </small>
            </span>
          </button>
          <button className="text" disabled={busy} onClick={() => critique(d)}>
            Critique <Send />
          </button>
        </div>
      ))}
    </div>
  );
}

export function links(mentor: Mentor, mentors: Mentor[], notes: Reading[]) {
  const own = notes.filter((s) => s.slug === mentor.slug);
  return mentors
    .filter((m) => m.slug !== mentor.slug)
    .map((m) => {
      const matches = notes
        .filter((n) => n.slug === m.slug)
        .flatMap((to) =>
          own.map((from) => {
            const common = from.tags
              .split(" ")
              .filter((w) => w.length > 3 && to.tags.split(" ").includes(w));
            return { from, to, common };
          }),
        )
        .sort((a, b) => b.common.length - a.common.length);
      return { m, ...matches[0], same: group(m.slug) === group(mentor.slug) };
    })
    .filter((a) => a.same || a.common.length)
    .sort((a, b) => b.common.length - a.common.length);
}
export function Constellation({
  mentors,
  notes,
  study,
}: {
  mentors: Mentor[];
  notes: Reading[];
  study: (s: Reading) => void;
}) {
  const [chosen, pick] = useState(mentors[0]);
  const related = links(chosen, mentors, notes);
  const nodes = mentors.slice().sort((a, b) => group(a.slug) - group(b.slug));
  const point = (i: number) => [
    Math.cos((i * Math.PI) / 12 - Math.PI / 2) * 184 + 300,
    Math.sin((i * Math.PI) / 12 - Math.PI / 2) * 184 + 260,
  ];
  return (
    <section className="constellation">
      <p>
        Explore 24 mentors through 120 readings. Solid lines show shared topics.
        Dotted lines connect a common domain.
      </p>
      <div className="map">
        <svg viewBox="0 0 600 530" aria-label="Mentor connections">
          {[90, 142, 184, 206].map((r) => (
            <circle
              key={r}
              cx="300"
              cy="260"
              r={r}
              fill="none"
              stroke="var(--border)"
              strokeDasharray={r === 206 ? "1 6" : ""}
            />
          ))}
          {nodes.map((m, i) => {
            const [x, y] = point(i);
            const link = related.find((l) => l.m.slug === m.slug);
            return (
              link && (
                <path
                  key={m.slug}
                  d={`M300 260 Q${(x + 300) / 2 + 19} ${(y + 260) / 2 - 14} ${x} ${y}`}
                  fill="none"
                  stroke="var(--accent)"
                  opacity=".6"
                  strokeDasharray={link.common.length ? "" : "4 5"}
                />
              )
            );
          })}
          {nodes.map((m, i) => {
            const [x, y] = point(i);
            const side = x < 270 ? -1 : x > 330 ? 1 : 0;
            const active =
              m === chosen || related.some((l) => l.m.slug === m.slug);
            return (
              <g
                key={m.slug}
                role="button"
                aria-label={m.name + " · " + category(m.slug)}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (["Enter", " "].includes(e.key)) {
                    e.preventDefault();
                    pick(m);
                  }
                }}
                onClick={() => pick(m)}
                transform={`translate(${x} ${y})`}
              >
                <title>
                  {m.name} · {category(m.slug)}
                </title>
                <circle r="22" fill="transparent" />
                <circle
                  r={m === chosen ? 10 : 6}
                  fill={active ? "var(--accent)" : "var(--muted)"}
                />
                <text
                  x={side * 14}
                  y={side ? 5 : y > 260 ? 30 : -18}
                  textAnchor={
                    side === 0 ? "middle" : side > 0 ? "start" : "end"
                  }
                  fontSize="15"
                  fill={active ? "var(--ink)" : "var(--muted)"}
                >
                  {m.name.split(" ").at(-1)}
                </text>
              </g>
            );
          })}
        </svg>
        <div>
          <Portrait m={chosen} />
          <small>{category(chosen.slug)}</small>
        </div>
      </div>
      <select
        aria-label="Explore mentor"
        value={chosen.slug}
        onChange={(e) => pick(mentors.find((m) => m.slug === e.target.value)!)}
      >
        {nodes.map((m) => (
          <option key={m.slug} value={m.slug}>
            {categories[group(m.slug)]} · {m.name}
          </option>
        ))}
      </select>
      <h2>{chosen.name}</h2>
      <div className="row wrap">
        {notes
          .filter((n) => n.slug === chosen.slug)
          .map((n) => (
            <button className="secondary" key={n.id} onClick={() => study(n)}>
              {n.concept}
            </button>
          ))}
      </div>
      {related.map(({ m, from, to, common }) => (
        <div className="connection" key={m.slug}>
          <button className="person" onClick={() => pick(m)}>
            <Portrait m={m} />
            <span>
              {m.name}
              <small>
                {common.length ? common.join(" · ") : category(m.slug)}
              </small>
            </span>
          </button>
          <div className="row wrap">
            <button className="text" onClick={() => study(from)}>
              {from.concept}
            </button>{" "}
            ↔{" "}
            <button className="text" onClick={() => study(to)}>
              {to.concept}
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
