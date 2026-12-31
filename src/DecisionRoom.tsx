import type { ChairMode, DecisionBrief, DecisionDossier, Mentor } from "./shared";
import { dossierMarkdown } from "../server/chair";

export const emptyBrief = (): DecisionBrief => ({
  decision: "", options: ["", ""], metrics: "", constraints: "",
  success: "", lean: "", seating: "Recommended", custom: [],
});
export function BriefForm({ value, change, mentors }: {
  value: DecisionBrief; change: (b: DecisionBrief) => void; mentors: Mentor[];
}) {
  const update = (key: keyof DecisionBrief, v: DecisionBrief[typeof key]) =>
    change({ ...value, [key]: v });
  return <section className="decision-brief">
    <h3>Decision brief</h3>
    <p>Give the Chair enough context to challenge your current lean.</p>
    {([
      ["decision", "Decision in one sentence"],
      ["metrics", "Numbers or observations"],
      ["constraints", "Time, money and energy limits"],
      ["success", "Success and deadline"],
      ["lean", "Your current lean and why"],
    ] as const).map(([key, label]) => <label key={key}>{label}
      <input value={value[key]} maxLength={1000} onChange={(e) => update(key, e.target.value)} />
    </label>)}
    <label>Options, one per line (include the status quo)
      <textarea value={value.options.join("\n")} maxLength={4000}
        onChange={(e) => update("options", e.target.value.split("\n").slice(0, 7))} />
    </label>
    <label>Council seating
      <select value={value.seating} onChange={(e) => update("seating", e.target.value as ChairMode)}>
        {(["Recommended", "Quick Clash", "Full War Room", "Custom"] as const).map((s) =>
          <option key={s}>{s}</option>)}
      </select>
    </label>
    {value.seating === "Custom" && <fieldset><legend>Choose 2–7 mentors</legend>
      {mentors.map((m) => <label key={m.slug}>
        <input type="checkbox" checked={value.custom?.includes(m.slug) ?? false}
          disabled={!value.custom?.includes(m.slug) && (value.custom?.length ?? 0) >= 7}
          onChange={(e) => update("custom", e.target.checked
            ? [...(value.custom ?? []), m.slug] : value.custom?.filter((s) => s !== m.slug) ?? [])} />
        {m.name}
      </label>)}
    </fieldset>}
  </section>;
}
export function Dossier({ value, mentors }: { value: DecisionDossier; mentors: Mentor[] }) {
  function download() {
    const url = URL.createObjectURL(new Blob([dossierMarkdown(value)], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url; a.download = "decision-dossier.md"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="decision-dossier">
    <h2>Decision dossier</h2>
    <p>{value.brief.decision}</p>
    <div className="row wrap dossier-actions">
      <button onClick={download}>Download Markdown</button>
      <button onClick={() => window.print()}>Print / save PDF</button>
    </div>
    <div className="dossier-print">
      <h3>Brief</h3>
      <p>Options · {value.brief.options.join(" / ")}</p>
      <p>Evidence · {value.brief.metrics}</p>
      <p>Constraints · {value.brief.constraints}</p>
      <p>Success · {value.brief.success}</p>
      <p>Current lean · {value.brief.lean}</p>
      {value.rounds.map((r, i) => <details key={r.title} open={i === 0}>
        <summary>Round {i + 1} · {r.title}</summary>
        {r.entries.map((e, j) => <p key={j}>{e.replace(value.seats[j] ?? "", mentors.find((m) => m.slug === value.seats[j])?.name ?? "")}</p>)}
      </details>)}
      <h3>Indicative option scores</h3>
      {value.scores.map((s, i) => <p key={i}>{s.option} · {s.score}/100 {s.warning && <strong>{s.warning}</strong>}</p>)}
      <small>Editorial heuristics. Verify assumptions before acting.</small>
    </div>
  </section>;
}
