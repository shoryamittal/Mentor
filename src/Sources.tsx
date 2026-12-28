import { createContext, useContext, useState, useEffect } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  MessageCircle,
  Search,
  Shuffle,
} from "lucide-react";
import type { TrainingReport, Reading, Mentor } from "./shared";

type Study = (source: Reading) => void;
function Origin({ source: s }: { source: Reading }) {
  const url = new URL(s.url);
  if (!url.pathname.endsWith(".pdf"))
    url.hash = ":~:text=" + encodeURIComponent(s.anchor);
  return (
    <a href={url.href} rel="noreferrer" target="_blank" className="text">
      Open source <ArrowUpRight />
    </a>
  );
}

type IndexResults = {
  total: number;
  pages: {
    words?: number;
    check?: string;
    title: string;
    url: string;
    kind: string;
    slug: string;
  }[];
};
function Further({
  trainingOnly = false,
  query = "",
  slug = "",
  related,
  mentors,
}: {
  trainingOnly?: boolean;
  query?: string;
  slug?: string;
  related?: string;
  mentors?: Mentor[];
}) {
  const [limit, more] = useState(12);
  const [results, set] = useState<IndexResults>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    fail(false);
    const params = new URLSearchParams({
      set: trainingOnly ? "training" : "all",
      query,
      slug,
      limit: String(limit),
    });
    if (related) params.set("related", related);
    const timer = setTimeout(async () => {
      try {
        if (
          import.meta.env.MODE === "standalone" ||
          import.meta.env.MODE === "render"
        ) {
          const r = (await import("./standalone")).findPages(params);
          if (!c.signal.aborted) set(r);
          return;
        }
        const res = await fetch("/api/catalog?" + params, { signal: c.signal });
        if (!res.ok) throw Error();
        const r = await res.json();
        if (!c.signal.aborted) set(r);
      } catch {
        if (!c.signal.aborted) fail(true);
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [query, slug, related, limit, trainingOnly]);
  if (failed) return <small>Further reading unavailable.</small>;
  if (!results) return <small>Searching the index…</small>;
  if (!results.total) return related ? null : <p>No matching pages.</p>;
  return (
    <div className="further">
      {related ? (
        <small>Further reading · separate from this citation</small>
      ) : trainingOnly ? (
        <p>
          {results.total.toLocaleString()} training{" "}
          {results.total === 1 ? "source" : "sources"} · The links open the
          original pages. Word counts refer to the selected text, including
          evaluation samples.
        </p>
      ) : (
        <p>
          {results.total.toLocaleString()} indexed links · Includes publication
          records, episodes and commentary. Index entries can include guests and
          different editions of a work. See Checked passages for evidence used
          in answers. A title or metadata match confirms a record, not
          authorship.
        </p>
      )}
      {results.pages.map((p) => (
        <a target="_blank" rel="noreferrer" href={p.url} key={p.slug + p.url}>
          <span>
            {p.title}
            <small>
              {mentors && mentors.find((m) => m.slug === p.slug)?.name + " · "}
              {p.kind} ·{" "}
              {!trainingOnly && (p.check ?? "Unconfirmed record") + " · "}
              {p.words && p.words.toLocaleString() + " words · "}
              {new URL(p.url).hostname.replace(/^www\./, "")}
            </small>
          </span>
          <ArrowUpRight />
        </a>
      ))}
      {!related && limit < results.total && (
        <button className="text" onClick={() => more((n) => n + 24)}>
          Show more <ChevronDown />
        </button>
      )}
    </div>
  );
}

export const InspectSource = createContext<Study | undefined>(undefined);
export function Inspector({
  source: s,
  study,
}: {
  source: Reading;
  study: Study;
}) {
  return (
    <div className="inspector">
      <div className="eyebrow">Source Inspector</div>
      <h2>{s.title}</h2>
      <small>
        {s.kind} · {s.locator}
      </small>
      <blockquote>…{s.excerpt ?? s.anchor}…</blockquote>
      <small>Find in the text</small>
      <mark>{s.anchor}</mark>
      <h3>{s.concept}</h3>
      <p>{s.claim}</p>
      <Origin source={s} />
      <button className="primary full" onClick={() => study(s)}>
        Pin to Direct Chat
      </button>
      <h3>Further reading</h3>
      <Further related={s.id} />
    </div>
  );
}
export function Citation({
  source: s,
  showClaim = true,
}: {
  source: Reading;
  showClaim?: boolean;
}) {
  const inspect = useContext(InspectSource);
  const [open, expand] = useState(false);
  return (
    <div className="basis">
      {showClaim && <p>{s.claim}</p>}
      <details onToggle={(e) => expand(e.currentTarget.open)}>
        <summary
          onClick={(e) => {
            if (inspect) {
              e.preventDefault();
              inspect(s);
            }
          }}
        >
          <BookOpen />
          <span>
            {s.title} <span>· {s.locator}</span>
          </span>
          <ChevronDown />
        </summary>
        {!inspect && (
          <div className="citation-body">
            <small>
              {s.kind} · {new URL(s.url).hostname.replace(/^www\./, "")}
            </small>
            <small>
              Find in the text <mark>{s.anchor}</mark>
            </small>
            <Origin source={s} />
            {open && <Further related={s.id} />}
          </div>
        )}
      </details>
    </div>
  );
}

export function ReadingList({
  sources,
  study,
}: {
  sources: Reading[];
  study: Study;
}) {
  return (
    <div className="reading-list">
      {sources.map((s) => (
        <details key={s.id}>
          <summary>
            {s.concept}
            <ChevronDown />
          </summary>
          <div>
            <small>
              {s.kind} · {s.title} · {s.locator}
            </small>
            <p>{s.claim}</p>
            <div className="row wrap">
              <Origin source={s} />
              <button className="text" onClick={() => study(s)}>
                <MessageCircle />
                Ask about this
              </button>
            </div>
          </div>
        </details>
      ))}
    </div>
  );
}

export function TrainingSummary({ report }: { report: TrainingReport }) {
  return (
    <details className="training-summary">
      <summary>
        How this mentor was trained <ChevronDown />
      </summary>
      <p>
        This mentor’s word model learned from{" "}
        {report.documents.toLocaleString()}{" "}
        {report.documents === 1 ? "source" : "sources"} with{" "}
        {report.wordCount.toLocaleString()} words before filtering. Training
        used {report.examples.toLocaleString()} prediction examples.
      </p>
      <p>
        {report.loss < report.baseline
          ? "The model predicted words in held-out text more accurately than a frequency baseline."
          : "The model did not beat a frequency baseline on held-out text. Its influence on generation is limited."}{" "}
        The test used {report.heldOut.toLocaleString()} word predictions.{" "}
        {report.heldOut < 100 &&
          "That sample is too small to draw a strong conclusion. "}
        The mentor’s views still need to be checked against the cited text.
      </p>
    </details>
  );
}
export function Library({
  training,
  mentors,
  sources,
  study,
}: {
  mentors: Mentor[];
  training: TrainingReport[];
  sources: Reading[];
  study: Study;
}) {
  const [index, browse] = useState("notes");
  const [query, setQuery] = useState("");
  const [author, setAuthor] = useState("");
  const filtered = sources.filter(
    (s) =>
      (!author || s.slug === author) &&
      [
        mentors.find((m) => m.slug === s.slug)?.name,
        s.concept,
        s.locator,
        s.title,
        s.kind,
        s.claim,
        s.tags,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="library">
      <p>
        Trace each idea to its source. The summaries and practice exercises are
        written for the Council.
      </p>
      <div className="row filters">
        <label className="search">
          <Search />
          <input
            type="search"
            maxLength={200}
            placeholder="Search ideas and works"
            aria-label="Search ideas and works"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter by mentor"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
        >
          <option value="">All mentors</option>
          {mentors.map((m) => (
            <option key={m.slug} value={m.slug}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
      <div className="row switch-list">
        <button
          aria-pressed={index === "notes"}
          onClick={() => browse("notes")}
        >
          Checked passages
        </button>
        <button
          aria-pressed={index === "training"}
          onClick={() => browse("training")}
        >
          Training sources
        </button>
        <button aria-pressed={index === "all"} onClick={() => browse("all")}>
          Further reading
        </button>
      </div>
      {index === "training" && author && (
        <TrainingSummary report={training.find((t) => t.slug === author)!} />
      )}
      {index !== "notes" ? (
        <Further
          trainingOnly={index === "training"}
          key={index + author + ":" + query}
          query={query}
          slug={author}
          mentors={mentors}
        />
      ) : (
        <>
          <small>
            {filtered.length} reading{filtered.length === 1 ? "" : "s"} ·{" "}
            {new Set(filtered.map((s) => s.url)).size} distinct links
          </small>
          {mentors.map((m) => {
            const group = filtered.filter((s) => s.slug === m.slug);
            return group.length ? (
              <section className="paper" key={m.slug}>
                <h2>{m.name}</h2>
                <ReadingList sources={group} study={study} />
              </section>
            ) : null;
          })}
          {!filtered.length && (
            <p className="empty">
              No matches. Try a broader term or another mentor.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function quiz(sources: Reading[], previous?: Reading) {
  const available = sources.filter((s) => s !== previous);
  const target = available[Math.floor(Math.random() * available.length)];
  const choices = sources.filter((s) => s.slug === target.slug);
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return { target, choices };
}
export function Recall({
  mentors,
  sources,
  study,
}: {
  mentors: Mentor[];
  sources: Reading[];
  study: Study;
}) {
  const [{ target, choices }, set] = useState(() => quiz(sources));
  const [chosen, choose] = useState<Reading>();
  const [total, score] = useState([0, 0]);
  return (
    <section className="paper recall">
      <div className="row between">
        <span className="eyebrow">
          Practice · {mentors.find((m) => m.slug === target.slug)?.name}
        </span>
        <small>
          {total[0]} / {total[1]} correct
        </small>
      </div>
      <h2>Which idea does this exercise apply?</h2>
      <p>{target.action}</p>
      {choices.map((s) => (
        <button
          key={s.id}
          disabled={!!chosen}
          className={
            chosen && s.id === target.id ? "right" : chosen === s ? "wrong" : ""
          }
          onClick={() => {
            choose(s);
            score([total[0] + Number(s === target), total[1] + 1]);
          }}
        >
          {s.concept}
          {chosen && target === s && <Check />}
        </button>
      ))}
      {chosen && (
        <div role="status">
          <h4>
            {target === chosen
              ? "Correct"
              : "The best match is " + target.concept + "."}
          </h4>
          <Citation source={target} />
          {target !== chosen && (
            <p>
              <strong>{chosen.concept}</strong> · {chosen.claim}
            </p>
          )}
          <div className="row between wrap">
            <button className="text" onClick={() => study(target)}>
              Discuss this idea <ArrowUpRight />
            </button>
            <button
              className="primary"
              onClick={() => {
                choose(undefined);
                set(quiz(sources, target));
              }}
            >
              <Shuffle />
              Next exercise
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
