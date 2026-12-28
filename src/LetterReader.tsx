import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ArrowUpRight,
} from "lucide-react";
import { letterGuide, letters, splitLetters } from "./letters";
import passages from "./rockefeller.json";
import type { Reading } from "./shared";

const key = "mentor-council.letters.v1";
function restored() {
  try {
    const { index, done } = JSON.parse(localStorage.getItem(key) ?? "{}");
    if (Number.isInteger(index) && letters[index] && Array.isArray(done))
      return { index: index as number, done: done as number[] };
  } catch {
    /* Storage may be disabled. */
  }
  return { index: 0, done: [] as number[] };
}
export function Letters({
  initial,
  onOpen,
  notes,
  study,
}: {
  initial?: number;
  onOpen: () => void;
  notes: Reading[];
  study: (s: Reading) => void;
}) {
  const [{ index, done }, set] = useState(() => {
    const prior = restored();
    return { ...prior, index: initial ?? prior.index };
  });
  useEffect(() => {
    if (initial !== undefined) {
      update(initial);
      onOpen();
    }
  }, []);
  const [copy, attach] = useState<Record<number, string>>({});
  const [query, search] = useState("");
  const matches = letters
    .map(([title, summary, prompt], i) => ({
      i,
      title,
      haystack: [title, summary, prompt, passages[i].text, copy[i + 1] ?? ""]
        .join(" ")
        .toLowerCase(),
    }))
    .filter((item) => item.haystack.includes(query.trim().toLowerCase()));
  const [warning, warn] = useState("");
  const [title, summary, question] = letters[index];
  const n = index + 1;
  const passage = passages[index];
  const complete = done.includes(index);
  function update(next: number, list = done) {
    const state = { index: next, done: list };
    set(state);
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      warn("Progress is only available until you close this reader.");
    }
  }
  return (
    <section className="letters">
      <div className="row">
        <img width="72" height="72" alt="" src="/rockefeller.webp" />
        <div>
          <div className="eyebrow">John D. Rockefeller · Reading guide</div>
          <h2>The 38 Letters</h2>
        </div>
      </div>
      <p>
        Explore the collection attributed to Rockefeller in the 2021 edition.
        These are original study notes based on a chapter guide. The authorship
        of the individual letters is unverified, so they are excluded from
        mentor training.
      </p>
      <div className="row between wrap">
        <small>
          {done.length} of {letters.length} studied · Saved in this browser
        </small>
        <a
          className="text"
          target="_blank"
          rel="noreferrer"
          href="https://openlibrary.org/books/OL50534999M"
        >
          Find the edition <ArrowUpRight />
        </a>
      </div>
      <progress
        aria-label="Letter progress"
        value={done.length}
        max={letters.length}
      />
      <details className="paper">
        <summary>Search the 38 letters and study notes</summary>
        <input
          type="search"
          aria-label="Search this reader"
          value={query}
          maxLength={120}
          placeholder="Find a phrase…"
          onChange={(e) => search(e.target.value)}
        />
        <small>
          Search includes memoir passages and any copy you opened here. It stays
          in this tab.
        </small>
        {query.trim() && (
          <div className="reader-results">
            <p>{matches.length} matching sections</p>
            {matches.map(({ i, title }) => (
              <button
                className="text"
                key={i}
                onClick={() => {
                  update(i);
                  search("");
                }}
              >
                Letter {i + 1} · {title}
              </button>
            ))}
          </div>
        )}
      </details>
      <article className="paper">
        <div className="row between">
          <button
            className="icon"
            aria-label="Previous letter"
            disabled={!index}
            onClick={() => update(index - 1)}
          >
            <ArrowLeft />
          </button>
          <select
            aria-label="Choose letter"
            value={index}
            onChange={(e) => update(Number(e.target.value))}
          >
            {letters.map(([t], i) => (
              <option key={t} value={i}>
                {done.includes(i) ? "✓ " : ""}Letter {i + 1} · {t}
              </option>
            ))}
          </select>
          <button
            className="icon"
            aria-label="Next letter"
            disabled={n === letters.length}
            onClick={() => update(index + 1)}
          >
            <ArrowRight />
          </button>
        </div>
        <div className="eyebrow">Letter {n} · Study note</div>
        <h2>{title}</h2>
        <p>{summary}</p>
        {copy[n] && (
          <details className="copy" key={n} open>
            <summary>From your copy · Letter {n}</summary>
            <p>{copy[n]}</p>
          </details>
        )}
        <p className="reflect">{question}</p>
        <div className="row between wrap">
          <button
            className="secondary"
            aria-pressed={complete}
            onClick={() =>
              update(
                index,
                complete ? done.filter((d) => d !== index) : [...done, index],
              )
            }
          >
            <Check />
            {complete ? "Studied" : "Mark studied"}
          </button>
          <a
            className="text"
            href={
              letterGuide +
              "#:~:text=" +
              encodeURIComponent("Chapter " + n + " | LETTER " + n)
            }
            rel="noreferrer"
            target="_blank"
          >
            <BookOpen />
            Bookey · Chapter {n}
          </a>
        </div>
      </article>
      <details className="paper memoir" key={"memoir" + n}>
        <summary>In his own words · Memoir, chapter {passage.chapter}</summary>
        <p>
          Compare this theme with Rockefeller’s account in{" "}
          <em>Random Reminiscences of Men and Events</em> (1909). This excerpt
          comes from the memoir, separate from the attributed letter.
        </p>
        <blockquote>{passage.text}</blockquote>
        <a
          className="text"
          href={
            "https://www.gutenberg.org/cache/epub/17090/pg17090-images.html#CHAPTER_" +
            passage.chapter +
            ":~:text=" +
            encodeURIComponent(passage.text.split(" ").slice(0, 10).join(" "))
          }
          target="_blank"
          rel="noreferrer"
        >
          Read in context <ArrowUpRight />
        </a>
      </details>
      <details className="paper">
        <summary>Read alongside your own copy</summary>
        <p>
          Open an unencrypted EPUB or plain text file with headings like “Letter
          1”, “Letter IV” or “Chapter Thirty-Eight” on separate lines. Your text
          stays in this tab until you leave the reader. Only your place and
          progress are saved.
        </p>
        <input
          type="file"
          aria-label="Open your letters file"
          accept=".txt,.epub,text/plain,application/epub+zip"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              const epub = /\.epub$/i.test(file.name);
              if (file.size > (epub ? 16_000_000 : 4_000_000)) throw Error();
              const text = epub
                ? (await import("./epub")).epubText(
                    new Uint8Array(await file.arrayBuffer()),
                  )
                : await file.text();
              const result = splitLetters(text);
              const first = Number(Object.keys(result)[0]);
              if (!first) throw Error();
              attach(result);
              update(first - 1);
              warn("");
            } catch {
              warn(
                "Use numbered Letter or Chapter headings in a TXT file under 4 MB or a DRM-free EPUB under 16 MB.",
              );
            }
          }}
        />
        {Object.keys(copy).length > 0 && Object.keys(copy).length < 38 && (
          <p>
            Missing from your file or unrecognized headings ·{" "}
            {letters
              .map((_, i) => i + 1)
              .filter((n) => !copy[n])
              .join(", ")}
          </p>
        )}
        {Object.keys(copy).length > 0 && (
          <button
            className="text"
            onClick={() => {
              attach({});
              search("");
            }}
          >
            Close copy ({Object.keys(copy).length} letters)
          </button>
        )}
      </details>
      {warning && <p role="alert">{warning}</p>}
      <p>
        <a
          className="text"
          href="https://archive.org/details/luokefeilexiejie0000luok"
          target="_blank"
          rel="noreferrer"
        >
          Library record · Chinese edition <ArrowUpRight />
        </a>{" "}
        Access depends on library borrowing rights.
      </p>
      <h3>Check the historical record</h3>
      <p>
        For independently edited correspondence, see{" "}
        <a
          className="text"
          rel="noreferrer"
          target="_blank"
          href="https://openlibrary.org/books/OL1083998M"
        >
          Dear Father/Dear Son
        </a>
        , edited by Joseph W. Ernst with the Rockefeller Archive Center in 1994.
        This is a separate collection.
      </p>
      <p>
        Compare a theme with Rockefeller’s 1909 memoir. Select a passage to
        discuss it with his mentor profile.
      </p>
      <div className="row wrap">
        {notes.map((note) => (
          <button
            className="secondary"
            key={note.id}
            onClick={() => study(note)}
          >
            {note.concept}
            <ArrowRight />
          </button>
        ))}
      </div>
    </section>
  );
}
