const hostedAI = import.meta.env.MODE === "render";
import { Consent, track, trackChange, useVisits } from "./Usage";
import type { Feature } from "./metrics";
import { Letters } from "./LetterReader";
import {
  Inspector,
  InspectSource,
  TrainingSummary,
  Citation,
  Library,
  ReadingList,
  Recall,
} from "./Sources";
import { Portrait } from "./Portrait";
import { Welcome, Palette, Horizon } from "./Welcome";
import { deck, goals, streakInfo } from "./growth";
import { ChartNoAxesCombined, Command } from "lucide-react";

import { useState, useEffect, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  UsersRound,
  GraduationCap,
  Sunrise,
  Plus,
  PanelLeft,
  Flame,
  Settings,
  MessageCircle,
  SquareCheckBig,
  History,
  Sun,
  Moon,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  Check,
  Sparkles,
  UserRound,
  Search,
  X,
  Trash2,
  Pencil,
  Bookmark,
  Menu,
  Compass,
  Download,
  NotebookPen,
  ChevronRight,
  RotateCcw,
  LoaderCircle,
} from "lucide-react";
import { streamChat } from "./stream";
import type {
  Reading,
  Data,
  Reply,
  State,
  Mentor,
  Entry,
  Mode,
  Lesson,
} from "./shared";
import { day, forReading } from "./shared";
import "./style.css";
import "./room.css";
import { DuelBanner, Duel } from "./Duel";
import { Trace, Pending, Tension, stance, Accountability } from "./Chamber";
import { Lab, Constellation } from "./Academy";
import { Daily, Progress } from "./Ritual";
import { Share, Listen } from "./Artifact";
import { BriefForm, Dossier, emptyBrief } from "./DecisionRoom";
import { missingBrief } from "../server/chair";

async function api<T>(path: string, payload?: unknown): Promise<T> {
  if (
    import.meta.env.MODE === "standalone" ||
    import.meta.env.MODE === "render"
  )
    return (await import("./standalone")).request(path, payload) as T;
  const response = await fetch(
    "/api/" + path,
    payload
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      : {},
  );
  if (!response.ok)
    throw Error(
      response.status === 429
        ? "Too many requests. Please wait a minute."
        : (await response.json()).error,
    );
  return response.json();
}
const pages = {
  "Council chat": MessageCircle,
  Mentors: UsersRound,
  Academy: GraduationCap,
  "Daily 1%": Sunrise,
  Journal: BookOpen,
  "Action list": SquareCheckBig,
  History: History,
  Progress: ChartNoAxesCombined,
};
type Page = keyof typeof pages;
const names = Object.keys(pages) as Page[];
const modes = { Auto: Sparkles, Direct: UserRound, Roundtable: UsersRound };
const prompts = [
  [
    "Build better habits",
    "How can I build a habit that lasts even on busy days?",
  ],
  [
    "Make a tough decision",
    "How do I make a tough decision when both options look good?",
  ],
  ["Find my focus", "How can I protect my focus from constant distractions?"],
];
const situations = [
  [
    "I can’t stop procrastinating",
    "How can I start a difficult task when I keep putting it off?",
    "james-clear",
  ],
  [
    "Quit my job or start a side hustle?",
    "How can I test a side business without losing my income?",
    "nassim-taleb",
  ],
  [
    "Recover from a setback",
    "How do I rebuild confidence after a major setback?",
    "david-goggins",
  ],
  [
    "Negotiate higher pay",
    "How can I negotiate a raise while understanding my manager’s incentives?",
    "robert-greene",
  ],
  [
    "I’m overthinking a decision",
    "How do I stop overthinking and test one option?",
    "chris-williamson",
  ],
];
const featured = [0, 1, 2, 20, 3];
let mentors: Mentor[] = [];
function portraitName(m: Mentor) {
  return m.name
    .replace(" Nicholas ", " ")
    .replace(" Gustav ", " ")
    .replace(" B. ", " ");
}
function IconButton({
  label,
  children,
  onClick,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="icon"
      onClick={onClick}
      title={label}
      aria-label={label}
    >
      {children}
    </button>
  );
}
function Modal({
  close,
  children,
}: {
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      aria-label="Details"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal">
        <div className="close">
          <IconButton label="Close" onClick={close}>
            <X />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  );
}
type ModalName =
  | "duel"
  | "palette"
  | "audit"
  | "profile"
  | "select"
  | "mentor"
  | "entry"
  | "lesson"
  | "delete";
function App({ data }: { data: Data }) {
  const [state, set] = useState(data.state),
    [page, setPage] = useState<Page>("Council chat"),
    [modal, show] = useState<ModalName>();
  const [dark, theme] = useState(localStorage.theme !== "light"),
    [collapsed, collapse] = useState(false),
    [mobile, open] = useState(false);
  const [active, view] = useState(mentors[0]),
    [direct, choose] = useState(mentors[0]),
    [mode, setMode] = useState<Mode>("Auto");
  const [briefOn, useBrief] = useState(false);
  const [brief, setBrief] = useState(emptyBrief);
  const [focus, setFocus] = useState(""),
    [chatId, chat] = useState(""),
    [draft, write] = useState(""),
    [search, filter] = useState("");
  const [busy, loading] = useState(false),
    [asking, ask] = useState(false),
    [notice, notify] = useState(""),
    [today, setToday] = useState(day());
  const [edit, editing] = useState<Entry>(),
    [deletion, remove] = useState<{
      key: "actions" | "entries" | "chats";
      id: string;
    }>();
  const [inspected, inspectNote] = useState<Reading>();
  const [challenge, cross] = useState<{ turnId: string; slug: string }>();
  const [letterIndex, openLetter] = useState<number>();
  const [canvas, openTool] = useState(0);
  const [section, sectionTo] = useState("Lessons");
  const [pin, setPin] = useState<Reading>();
  const [compare, comparing] = useState("");
  const sourceFor = (r: Reply) =>
    data.readings.find((s) => s.id === r.sourceId && s.slug === r.slug);
  function study(s: Reading) {
    if (busy) return;
    const mentor = mentors.find((m) => m.slug === s.slug)!;
    start(mentor);
    setPin(s);
  }
  const [custom, customize] = useState<Lesson>();
  const [progress, report] = useState<Reply[]>([]);
  const request = useRef<AbortController>(null);
  const input = useRef<HTMLTextAreaElement>(null),
    end = useRef<HTMLDivElement>(null);
  const dailyCards = deck(mentors, data.readings, state, today);
  const dailyNote =
    dailyCards.find(
      (r) => !state.practice?.some((p) => p.date === today && p.id === r.id),
    ) ?? dailyCards[0];
  const daily = forReading(
    mentors.find((m) => m.slug === dailyNote.slug)!,
    dailyNote,
  );
  const current = state.chats.find((c) => c.id === chatId);
  const isHome = !current && !asking;
  const openTasks = state.actions.filter((a) => !a.done).length;
  const streakDays = streakInfo(state.days, today).value;
  const close = () => {
    show(undefined);
    comparing("");
    setFocus("");
  };
  useVisits();
  useEffect(() => {
    const sections: Record<string, Feature> = {
      "Frameworks Lab": "lab",
      Constellation: "map",
      Sources: "library",
      "Test yourself": "quiz",
      "38 Letters": "letters",
    };
    const views: Partial<Record<Page, Feature>> = {
      "Daily 1%": "daily",
      Progress: "progress",
      History: "history",
      "Action list": "tasks",
      Journal: "journalView",
      Academy: sections[section] ?? "academy",
    };
    const feature = views[page];
    if (feature) track(feature);
  }, [page, section]);
  useEffect(() => {
    if (inspected) track("source");
  }, [inspected]);
  useEffect(() => {
    if (modal === "duel") track("duelView");
    if (modal === "audit") track("checkin");
    if (modal === "mentor" || modal === "lesson") track(modal);
  }, [modal]);
  function navigate(target: Page) {
    customize(undefined);
    setPage(target);
    inspectNote(undefined);
    open(false);
    filter("");
    close();
    document.querySelector("main")?.scrollTo(0, 0);
  }
  function start(m?: Mentor, id = "") {
    if (busy) return;
    cross(undefined);
    chat(id);
    setPin(undefined);
    write("");
    setMode(m ? "Direct" : "Auto");
    if (m) choose(m);
    navigate("Council chat");
    requestAnimationFrame(() => input.current?.focus());
  }
  function inspect(m: Mentor, type: "mentor" | "lesson" = "mentor") {
    view(m);
    customize(undefined);
    show(type);
  }
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (e.key === "Escape") open(false);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (
          !busy &&
          !modal &&
          !inspected &&
          !document.querySelector(".welcome,dialog[open]")
        ) {
          open(false);
          show("palette");
        }
      }
    };
    window.addEventListener("keydown", listener);
    const timer = setInterval(() => setToday(day()), 30000);
    return () => {
      window.removeEventListener("keydown", listener);
      clearInterval(timer);
    };
  });
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => notify(""), 4000);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  useEffect(() => {
    if (page === "Council chat" && (current || asking))
      end.current?.scrollIntoView({ block: "start" });
  }, [current?.turns.length, chatId, asking, page]);
  async function change(body: object, message = "") {
    if (busy) return false;
    loading(true);
    try {
      set(await api<State>("change", body));
      trackChange(body);
      notify(message);
      return true;
    } catch (err) {
      notify((err as Error).message || "Please try again.");
      return false;
    } finally {
      loading(false);
    }
  }
  function confirmDelete(key: "actions" | "entries" | "chats", id: string) {
    remove({ key, id });
    show("delete");
  }
  const swipe = useRef<[number, number] | null>(null);
  const dock: Page[] = [
    "Council chat",
    "Daily 1%",
    "Academy",
    "Journal",
    "Progress",
  ];
  const [queued, queue] = useState(false);
  useEffect(() => {
    if (queued && !busy) {
      queue(false);
      void send();
    }
  }, [queued, busy]);
  function launch(
    question: string,
    slug: string,
    round = false,
    auto = false,
    reading?: Reading,
  ) {
    const m = mentors.find((m) => m.slug === slug)!;
    start(m);
    setPin(reading);
    if (round) setMode("Roundtable");
    write(question);
    queue(auto);
  }
  async function send() {
    if (!draft.trim() || busy) return;
    const id = chatId || crypto.randomUUID();
    const question = draft.trim();
    if (mode === "Roundtable" && briefOn && !challenge) {
      const missing = missingBrief(brief);
      if (missing.length) { notify(missing.join(" ")); return; }
      if (brief.seating === "Custom" && (brief.custom?.length ?? 0) < 2) {
        notify("Choose at least two mentors."); return;
      }
    }
    const tag = question.match(/(?:^|\s)@([\w-]+)/)?.[1]?.toLowerCase();
    const selected =
      !challenge && !queued
        ? mentors.find((m) =>
            [m.slug, ...m.name.toLowerCase().split(" ")].includes(tag ?? ""),
          )
        : undefined;
    if (!queued && !challenge && tag && !selected) {
      notify("Choose a mentor from the @ list.");
      return;
    }
    if (selected && mode === "Direct" && selected.slug !== direct.slug) {
      notify("Select the new mentor from the @ list or switch to Auto first.");
      return;
    }
    const requested = question.match(/\bletter\s*#?\s*(\d+)\b/i);
    if (
      (mode === "Direct"
        ? direct.slug === "john-d-rockefeller"
        : selected?.slug === "john-d-rockefeller" ||
          /\brockefeller\b/i.test(question)) &&
      (requested ||
        /\b38\s+letters\b|\bletters to (?:his|your) son\b/i.test(question))
    ) {
      if (requested && (+requested[1] < 1 || +requested[1] > 38)) {
        notify("Choose a letter from 1 to 38.");
        return;
      }
      openLetter(requested ? +requested[1] - 1 : undefined);
      sectionTo("38 Letters");
      navigate("Academy");
      write("");
      return;
    }
    const targeted = selected && mode !== "Roundtable" ? "Direct" : mode;
    if (selected) {
      choose(selected);
      setMode(targeted);
    }
    chat(id);
    ask(true);
    loading(true);
    report([]);
    const abort = new AbortController();
    request.current = abort;
    try {
      set(
        await streamChat(
          {
            mode: targeted,
            challenge,
            sourceId: targeted === "Direct" ? pin?.id : undefined,
            slug: (selected ?? direct).slug,
            question,
            chatId: id,
            date: today,
          brief: mode === "Roundtable" && briefOn && !challenge ? brief : undefined,
          },
          abort.signal,
          report,
        ),
      );
      track(challenge ? "cross" : targeted === "Roundtable" ? "round" : "chat");
      write("");
      if (briefOn && mode === "Roundtable") { setBrief(emptyBrief()); useBrief(false); }
      cross(undefined);
    } catch (error) {
      if (!abort.signal.aborted) notify((error as Error).message);
    } finally {
      loading(false);
      ask(false);
      report([]);
      request.current = null;
    }
  }
  const find = (s: string, q = search) =>
    s.toLowerCase().includes(q.trim().toLowerCase());
  const filtered = (q: string) =>
    mentors.filter((m) =>
      find([m.name, m.topic, m.domain, m.keywords, m.framework].join(" "), q),
    );
  const matchingChats = state.chats.filter((c) =>
    find(
      c.turns
        .map((t) =>
          [t.question, t.verdict, ...t.replies.map((r) => r.body)].join(" "),
        )
        .join(" "),
    ),
  );
  const buttonSave = (text: string, source: string) => {
    const saved = state.actions.some((a) => a.text === text && !a.done);
    return (
      <button
        className="text"
        disabled={busy}
        onClick={() =>
          saved
            ? navigate("Action list")
            : change(
                { op: "add", text, source, date: today },
                "Saved to your action list",
              )
        }
      >
        {saved ? <Check /> : <Bookmark />}
        {saved ? "View in action list" : "Save action"}
      </button>
    );
  };
  const tagSearch = draft.match(/(?:^|\s)@([\w-]*)$/)?.[1];
  function pick(m: Mentor) {
    cross(undefined);
    choose(m);
    setPin(undefined);
    if (compare) write(compare.replace(/@[\w-]+/g, "").trim());
    setMode("Direct");
    close();
    requestAnimationFrame(() => input.current?.focus());
  }
  function composer() {
    return (
      <div className="composer">
        {hostedAI && (
          <small className="hosted-notice">
            AI runs on Render · Your question and recent context are sent for
            each reply.{state.memory ? " Journal context is on." : ""}
          </small>
        )}
        {challenge && (
          <div className="row between">
            <strong>
              Challenging {mentors.find((m) => m.slug === challenge.slug)?.name}
            </strong>
            <IconButton
              label="Cancel challenge"
              onClick={() => {
                cross(undefined);
                write("");
              }}
            >
              <X />
            </IconButton>
          </div>
        )}
        {mode === "Direct" && (
          <div className="direct-context">
            <Portrait m={direct} />
            <span>
              <strong>{direct.name}</strong>
              <small>{pin?.concept ?? direct.signature}</small>
            </span>
            {pin && (
              <IconButton
                label="Clear reading"
                onClick={() => setPin(undefined)}
              >
                <X />
              </IconButton>
            )}
          </div>
        )}
        {mode === "Roundtable" && !challenge && <>
          <label className="brief-toggle">
            <input type="checkbox" checked={briefOn} onChange={(e) => useBrief(e.target.checked)} />
            Decision Brief &amp; Chair Intake
          </label>
          {briefOn && <BriefForm value={brief} change={setBrief} mentors={mentors} />}
        </>}
        <textarea
          ref={input}
          rows={2}
          value={draft}
          disabled={asking}
          maxLength={4000}
          aria-label="Ask the Council"
          placeholder={
            mode === "Direct"
              ? pin
                ? "How could I apply this idea to…"
                : "Ask " + direct.name + "…"
              : mode === "Roundtable"
                ? "Bring a dilemma to three mentors…"
                : "What’s on your mind? Type @ to mention a mentor"
          }
          onChange={(e) => write(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              void send();
            }
          }}
        />
        {tagSearch !== undefined && !asking && (
          <div className="tags">
            {mentors
              .filter((m) => find(m.name, tagSearch) || find(m.slug, tagSearch))
              .map((m) => (
                <button
                  key={m.slug}
                  onClick={() => {
                    write(
                      draft.slice(0, draft.lastIndexOf("@")) +
                        "@" +
                        m.slug +
                        " ",
                    );
                    if (mode !== "Roundtable") pick(m);
                    input.current?.focus();
                  }}
                >
                  <Portrait m={m} />
                  {m.name}
                </button>
              ))}
          </div>
        )}
        <div className="row controls">
          {(Object.keys(modes) as Mode[]).map((v) => {
            const Icon = modes[v];
            return (
              <button
                key={v}
                aria-pressed={mode === v}
                disabled={asking || !!challenge}
                onClick={() => {
                  if (v === "Direct") show("select");
                  else {
                    setPin(undefined);
                    setMode(v);
                  }
                }}
                title={
                  v === "Roundtable"
                    ? "Three perspectives and a verdict"
                    : v === "Auto"
                      ? "Route to the best-fit mentor"
                      : "Choose one mentor"
                }
              >
                <Icon />
                {v === "Direct" && mode === v
                  ? direct.name.split(" ").at(-1)
                  : v}
                {v === "Direct" && <ChevronDown size={13} />}
              </button>
            );
          })}
          {asking ? (
            <button
              className="send"
              aria-label="Stop generating"
              title="Stop generating"
              onClick={() => request.current?.abort()}
            >
              <X />
            </button>
          ) : (
            <button
              className="send"
              aria-label="Send question"
              disabled={busy || !draft.trim()}
              onClick={send}
            >
              <ArrowUp />
            </button>
          )}
        </div>
      </div>
    );
  }
  function cards(list: Mentor[]) {
    return (
      <div className="cards">
        {list.map((m) => (
          <button className="card" key={m.slug} onClick={() => inspect(m)}>
            <Portrait m={m} />
            <b>{portraitName(m)}</b>
            <small>{m.topic}</small>
          </button>
        ))}
      </div>
    );
  }
  const searchbox = (placeholder: string) => (
    <label className="search">
      <Search />
      <input
        type="search"
        value={search}
        onChange={(e) => filter(e.target.value)}
        placeholder={placeholder}
      />
    </label>
  );
  const empty = (text: string) => <p className="empty">{text}</p>;
  function reflect(text: string) {
    editing({
      type: "Lesson",
      id: crypto.randomUUID(),
      date: today,
      text: text + "\n",
    });
    show("entry");
  }
  function reading(m: Mentor, lesson: Mentor | Lesson) {
    return (
      <>
        <div className="eyebrow">{m.topic}</div>
        <h2>{m.framework}</h2>
        <p className="source">{m.name}</p>
        <Citation
          source={data.readings.find(
            (s) => s.slug === m.slug && s.concept === m.framework,
          )!}
        />
        <h4>In practice</h4>
        <p>{lesson.modern}</p>
        <div className="step">
          <span className="eyebrow">Next 24 hours</span>
          <p>{lesson.step}</p>
          {buttonSave(lesson.step, m.name)}
        </div>
        <p className="reflect">{lesson.reflection}</p>
        <button className="text" onClick={() => reflect(lesson.reflection)}>
          <NotebookPen />
          Reflect in journal
        </button>
      </>
    );
  }
  function content() {
    switch (page) {
      case "Council chat":
        return isHome ? (
          <div className="home">
            <Horizon />
            <div className="intro">
              <div className="folio">The Council Chamber</div>
              <h1>
                Ask the <em>Council</em>
              </h1>
              <p>Bring a decision. Explore the thinking behind each answer.</p>
            </div>
            <div className="center">
              {mode === "Auto" && (
                <DuelBanner
                  mentors={mentors}
                  state={state}
                  today={today}
                  open={() => show("duel")}
                  busy={busy}
                />
              )}
              {mode !== "Direct" && (
                <div className="situations">
                  {situations.map(([title, q, slug], i) => (
                    <button
                      key={title}
                      disabled={busy}
                      onClick={() =>
                        launch(
                          i === 1 ? "@" + slug + " " + q : q,
                          slug,
                          i === 1,
                        )
                      }
                    >
                      {title}
                    </button>
                  ))}
                  {prompts.map(([label, q]) => (
                    <button
                      key={label}
                      onClick={() => {
                        write(q);
                        input.current?.focus();
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {composer()}
              {hostedAI && <Consent />}
              <section className="featured">
                <div className="row between">
                  <h2>
                    {goals[state.welcome ?? -1]
                      ? "Your starter council"
                      : "Featured mentors"}
                  </h2>
                  <button className="text" onClick={() => navigate("Mentors")}>
                    View all mentors <ArrowRight />
                  </button>
                </div>
                {cards(
                  goals[state.welcome ?? -1]?.team.map((slug) =>
                    mentors.find((m) => m.slug === slug)!,
                  ) ?? featured.map((i) => mentors[i]),
                )}
              </section>
            </div>
          </div>
        ) : (
          <div
            className={
              "thread center" +
              (current?.turns.some((t) => t.replies.length > 1) ||
              mode === "Roundtable"
                ? " wide"
                : "")
            }
          >
            {current?.turns.map((t, i) => (
              <article
                key={t.id}
                ref={
                  i === current.turns.length - 1 && !asking ? end : undefined
                }
              >
                <div className="question">{t.question}</div>
                <p className="rationale">
                  <Compass />
                  {t.rationale}
                </p>
                <div
                  className={
                    t.replies.length > 1
                      ? "chamber seats" + t.replies.length
                      : "solo"
                  }
                >
                  {t.replies.map((r) => {
                    const m = mentors.find((x) => x.slug === r.slug)!;
                    const ref = sourceFor(r);
                    return (
                      <div className="reply" key={r.slug}>
                        <button className="person" onClick={() => inspect(m)}>
                          <Portrait m={m} />
                          <span>
                            <b>{m.name}</b>
                            <small>
                              {ref?.concept ?? "Earlier conversation"}
                            </small>
                          </span>
                        </button>
                        {t.replies.length > 1 && (
                          <span className="stance">{stance(r)}</span>
                        )}
                        {ref ? (
                          <Citation source={ref} />
                        ) : (
                          <small>
                            Saved before source tracking was available.
                          </small>
                        )}
                        {ref && (
                          <div className="eyebrow">
                            {r.generated
                              ? "Applied to your question"
                              : r.limited
                                ? "Related idea · indirect match"
                                : "Reflection prompt"}
                          </div>
                        )}
                        <p>{r.body}</p>
                        {r.further && r.further.slug === m.slug && (
                          <a
                            href={r.further.url}
                            className="topic-link"
                            target="_blank"
                            rel="noreferrer"
                          >
                            <BookOpen />
                            <span>
                              <small>Further reading · {r.further.kind}</small>
                              {r.further.title}
                            </span>
                          </a>
                        )}
                        <div className="step">
                          <div className="eyebrow">Next 24 hours</div>
                          <p>{r.step}</p>
                          <div className="row between wrap">
                            {buttonSave(r.step, m.name)}
                            {t.replies.length >= 3 && (
                              <button
                                className="text"
                                disabled={busy}
                                onClick={() => {
                                  cross({ turnId: t.id, slug: m.slug });
                                  setPin(undefined);
                                  setMode("Roundtable");
                                  write(
                                    "What might go wrong if I follow this advice?",
                                  );
                                  requestAnimationFrame(() => {
                                    input.current?.focus();
                                    input.current?.select();
                                  });
                                }}
                              >
                                Cross-Examine <ArrowUpRight />
                              </button>
                            )}
                            <button
                              className="text"
                              disabled={busy}
                              onClick={() => {
                                comparing(t.question);
                                show("select");
                              }}
                            >
                              <UsersRound />
                              Ask another mentor
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {t.replies.length === 3 && (
                  <Tension
                    panel={t.replies}
                    notes={data.readings}
                    mentors={mentors}
                  />
                )}
                {t.verdict && (
                  <div className="verdict">
                    <h2>Council verdict</h2>
                    <small>
                      Combined application of the three readings above
                    </small>
                    <p>{t.verdict}</p>
                    <div className="row wrap">
                      <Listen text={t.verdict} />
                      <Share
                        title="Council verdict"
                        text={t.verdict}
                        notes={t.replies
                          .map(sourceFor)
                          .filter((r): r is Reading => !!r)}
                      />
                    </div>
                  </div>
                )}
                {t.dossier && <Dossier value={t.dossier} mentors={mentors} />}
                <small>
                  {t.live
                    ? "AI interpretation"
                    : hostedAI
                      ? "Curated exercise · No generated answer"
                      : "Guide mode · Curated exercises"}
                  {t.memory ? " · Journal context used" : ""}
                </small>
              </article>
            ))}
            {asking && (
              <article ref={end}>
                <div className="question">{draft}</div>
                {progress.map((r) => (
                  <div className="reply" key={r.slug}>
                    <h2>{mentors.find((m) => m.slug === r.slug)?.name}</h2>
                    {sourceFor(r) && <Citation source={sourceFor(r)!} />}
                    <p>{r.body}</p>
                    {r.step && <div className="step">{r.step}</div>}
                  </div>
                ))}
                <Trace progress={progress.length} memory={state.memory} />
              </article>
            )}
            <div className="sticky">{composer()}</div>
          </div>
        );
      case "Mentors":
        return (
          <>
            <h1>Meet the Council</h1>
            <p>
              Explore different perspectives or choose a mentor for a direct
              chat.
            </p>
            {searchbox("Search by mentor, topic or framework")}
            {cards(filtered(search))}
            {!filtered(search).length && empty("No mentors match that search.")}
          </>
        );
      case "Academy":
        return (
          <>
            <h1>Academy</h1>
            <div className="tabs">
              {[
                "Lessons",
                "Frameworks Lab",
                "Constellation",
                "Sources",
                "Test yourself",
                "38 Letters",
              ].map((label) => (
                <button
                  key={label}
                  aria-pressed={section === label}
                  onClick={() => sectionTo(label)}
                >
                  {label}
                </button>
              ))}
            </div>
            {section === "Frameworks Lab" ? (
              <Lab
                initial={canvas}
                set={openTool}
                state={state}
                today={today}
                notes={data.readings}
                study={study}
                write={change}
                launch={launch}
                busy={busy}
              />
            ) : section === "Constellation" ? (
              <Constellation
                notes={data.readings}
                mentors={mentors}
                study={study}
              />
            ) : section === "38 Letters" ? (
              <Letters
                initial={letterIndex}
                onOpen={() => openLetter(undefined)}
                study={study}
                notes={data.readings.filter(
                  (r) => r.slug === "john-d-rockefeller",
                )}
              />
            ) : section === "Sources" ? (
              <Library
                training={data.training}
                study={study}
                sources={data.readings}
                mentors={mentors}
              />
            ) : section === "Test yourself" ? (
              <Recall study={study} sources={data.readings} mentors={mentors} />
            ) : (
              <>
                <p>
                  Practice one mental model at a time. {state.lessons.length} of{" "}
                  {mentors.length} lessons complete.
                </p>
                <progress max={mentors.length} value={state.lessons.length} />
                {searchbox("Search lessons")}
                {filtered(search).map((m) => (
                  <button
                    className="list person"
                    key={m.slug}
                    onClick={() => inspect(m, "lesson")}
                  >
                    <Portrait m={m} />
                    <span>
                      <b>{m.framework}</b>
                      <small>
                        {m.name} · {m.topic}
                      </small>
                    </span>
                    {state.lessons.includes(m.slug) ? (
                      <Check />
                    ) : (
                      <ChevronRight />
                    )}
                  </button>
                ))}
                {!filtered(search).length &&
                  empty("No lessons match that search.")}
              </>
            )}
          </>
        );
      case "Progress":
        return (
          <Progress
            mentors={mentors}
            notes={data.readings}
            today={today}
            state={state}
            study={study}
          />
        );
      case "Daily 1%":
        return (
          <Daily
            key={today}
            mentors={mentors}
            notes={data.readings}
            today={today}
            state={state}
            write={change}
            busy={busy}
            study={study}
            reflect={reflect}
            saveAction={buttonSave}
            personalize={personalize}
            custom={custom}
            progress={() => navigate("Progress")}
          />
        );
      case "Journal":
        return (
          <>
            <div className="row between">
              <h1>Journal</h1>
              <button
                className="primary"
                onClick={() => {
                  editing(undefined);
                  show("entry");
                }}
              >
                <Plus />
                New entry
              </button>
            </div>
            <p>
              Capture setbacks, lessons and goals.{" "}
              {state.memory
                ? "Relevant entries can inform your chats."
                : "Chat recall is off."}
            </p>
            {state.entries.length
              ? searchbox("Search entries")
              : empty(
                  "Your first entry can be as simple as one thing you’d do differently.",
                )}
            {state.entries
              .filter((e) => find(e.type + " " + e.text))
              .map((e) => (
                <div className="paper" key={e.id}>
                  <div className="row">
                    <span className="eyebrow grow">
                      {e.type} · {e.date}
                    </span>
                    <IconButton
                      label="Edit entry"
                      onClick={() => {
                        editing(e);
                        show("entry");
                      }}
                    >
                      <Pencil />
                    </IconButton>
                    <IconButton
                      label="Delete entry"
                      onClick={() => confirmDelete("entries", e.id)}
                    >
                      <Trash2 />
                    </IconButton>
                  </div>
                  <p>{e.text}</p>
                </div>
              ))}
            {state.entries.length > 0 &&
              !state.entries.some((e) => find(e.type + " " + e.text)) &&
              empty("No matching entries.")}
          </>
        );
      case "Action list":
        return (
          <>
            <h1>Action list</h1>
            <p>
              {openTasks} open · {state.actions.length - openTasks} completed
            </p>
            <form
              className="row add"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                if (
                  await change({
                    op: "add",
                    text: new FormData(form).get("text"),
                    source: "Personal",
                    date: today,
                  })
                )
                  form.reset();
              }}
            >
              <input
                name="text"
                required
                maxLength={1000}
                placeholder="Add a next step"
              />
              <button className="primary" disabled={busy}>
                <Plus />
                Add
              </button>
            </form>
            {!state.actions.length &&
              empty(
                "Save a 24-hour step from a chat or lesson, or add one above.",
              )}
            {[...state.actions]
              .sort((a, b) => Number(!!a.done) - Number(!!b.done))
              .map((a) => (
                <div className="row list" key={a.id}>
                  <label className="row task grow">
                    <input
                      type="checkbox"
                      checked={!!a.done}
                      disabled={busy}
                      onChange={async (event) => {
                        const checked = event.target.checked;
                        set({
                          ...state,
                          actions: state.actions.map((item) =>
                            item.id === a.id
                              ? { ...item, done: checked ? today : "" }
                              : item,
                          ),
                        });
                        if (
                          !(await change({
                            op: "check",
                            id: a.id,
                            date: today,
                            checked,
                          }))
                        )
                          set(state);
                      }}
                    />
                    <span className={a.done ? "done" : ""}>
                      {a.text}
                      <small>
                        {a.source} ·{" "}
                        {a.done ? "Completed " + a.done : "Added " + a.created}
                      </small>
                    </span>
                  </label>
                  <IconButton
                    label="Delete action"
                    onClick={() => confirmDelete("actions", a.id)}
                  >
                    <Trash2 />
                  </IconButton>
                </div>
              ))}
          </>
        );
      case "History":
        return (
          <>
            <h1>History</h1>
            <p>Pick up a conversation where you left off.</p>
            {searchbox("Search past conversations")}
            {matchingChats.map((c) => (
              <div className="row list" key={c.id}>
                <button
                  className="grow history"
                  onClick={() => {
                    const last = c.turns.at(-1)!;
                    start(
                      last.mode === "Direct"
                        ? mentors.find((m) => m.slug === last.replies[0].slug)
                        : undefined,
                      c.id,
                    );
                    setMode(last.mode);
                  }}
                >
                  <MessageCircle />
                  <span>
                    {c.turns[0].question}
                    <small>
                      {c.turns.at(-1)?.date} · {c.turns.length}{" "}
                      {c.turns.length === 1 ? "question" : "questions"}
                    </small>
                  </span>
                </button>
                <IconButton
                  label="Delete chat"
                  onClick={() => confirmDelete("chats", c.id)}
                >
                  <Trash2 />
                </IconButton>
              </div>
            ))}
            {!state.chats.some((c) =>
              find(
                c.turns
                  .map((t) =>
                    [
                      t.question,
                      t.verdict,
                      ...t.replies.map((r) => r.body),
                    ].join(" "),
                  )
                  .join(" "),
                search,
              ),
            ) &&
              empty(
                search
                  ? "No matching conversations."
                  : "Your chats will appear here.",
              )}
          </>
        );
    }
  }
  function personalize(m: Mentor) {
    if (!data.live) return null;
    return (
      <form
        className="add row"
        onSubmit={async (e) => {
          e.preventDefault();
          loading(true);
          try {
            const result = await api<Lesson>("lesson", {
              slug: m.slug,
              sourceId: data.readings.find(
                (s) => s.slug === m.slug && s.concept === m.framework,
              )?.id,
              goal: new FormData(e.currentTarget).get("goal"),
            });
            customize(result);
            if (result.live) track("adapt");
            notify(
              result.live
                ? "Lesson personalized"
                : "AI unavailable. Showing the original lesson.",
            );
          } catch {
            notify("Unable to personalize lesson.");
          } finally {
            loading(false);
          }
        }}
      >
        <input
          name="goal"
          placeholder="Apply to a learning goal…"
          required
          maxLength={500}
        />
        <button className="primary" disabled={busy}>
          {busy ? <LoaderCircle className="spin" /> : <Sparkles />}Adapt
        </button>
      </form>
    );
  }
  function popup() {
    switch (modal) {
      case "duel":
        return (
          <Duel
            key={today}
            state={state}
            today={today}
            mentors={mentors}
            notes={data.readings}
            write={change}
            busy={busy}
            save={buttonSave}
            progress={() => navigate("Progress")}
          />
        );
      case "audit":
        return (
          <Accountability
            state={state}
            today={today}
            write={change}
            mentors={mentors}
            notes={data.readings}
            close={close}
          />
        );
      case "palette":
        return (
          <Palette
            mentors={mentors}
            notes={data.readings}
            direct={start}
            study={study}
            lab={(i) => {
              openTool(i);
              sectionTo("Frameworks Lab");
              navigate("Academy");
            }}
            round={() => {
              start();
              setMode("Roundtable");
            }}
            journal={() => {
              editing(undefined);
              show("entry");
            }}
          />
        );
      case "select":
        return (
          <>
            <h2>
              {compare ? "Same question, new perspective" : "Choose a mentor"}
            </h2>
            <label className="search">
              <Search />
              <input
                type="search"
                autoFocus
                placeholder="Search mentors"
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
              />
            </label>
            {filtered(focus).map((m) => (
              <button
                className="person list"
                key={m.slug}
                onClick={() => pick(m)}
              >
                <Portrait m={m} />
                <span>
                  <b>{m.name}</b>
                  <small>{m.topic}</small>
                </span>
                <ChevronRight />
              </button>
            ))}
            {!filtered(focus).length && empty("No matching mentors.")}
          </>
        );
      case "mentor":
        return (
          <div className="reading">
            <Portrait m={active} />
            <div className="eyebrow">{active.topic}</div>
            <h2>{active.name}</h2>
            <p>{active.domain}</p>
            <div className="row wrap">
              <button className="primary" onClick={() => start(active)}>
                <MessageCircle />
                Chat directly
              </button>
              <button
                className="secondary"
                onClick={() => inspect(active, "lesson")}
              >
                <GraduationCap />
                Open lesson
              </button>
            </div>
            {active.slug === "john-d-rockefeller" && (
              <button
                className="text letters-link"
                onClick={() => {
                  navigate("Academy");
                  sectionTo("38 Letters");
                }}
              >
                <BookOpen />
                Explore the 38 Letters
                <ArrowRight />
              </button>
            )}
            <p className="reflect">{active.signature}</p>
            <TrainingSummary
              report={data.training.find((t) => t.slug === active.slug)!}
            />
            <h4>Explore the sources</h4>
            <ReadingList
              sources={data.readings.filter((s) => s.slug === active.slug)}
              study={study}
            />

            <small>
              Educational interpretation of published ideas. No affiliation or
              endorsement.
            </small>
          </div>
        );
      case "profile":
        return (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await change(
                  {
                    op: "profile",
                    name: f.get("name"),
                    memory: f.has("memory"),
                  },
                  "Preferences saved",
                )
              )
                close();
            }}
          >
            <h2>Workspace settings</h2>
            {hostedAI && <Consent settings />}
            <label>
              Workspace name
              <input
                name="name"
                required
                maxLength={48}
                defaultValue={state.name}
              />
            </label>
            <label className="row">
              <input
                name="memory"
                type="checkbox"
                defaultChecked={state.memory}
              />
              Use relevant journal entries in chats
            </label>
            <p>
              {import.meta.env.MODE === "standalone" ||
              import.meta.env.MODE === "render"
                ? hostedAI
                  ? "Liquid AI’s LFM2.5-350M runs on Render. The server processes your question or goal, the last question for this mentor and, if enabled, a matching journal excerpt. The app does not store them on the server."
                  : "Guide mode runs the trained word models and selects checked readings in your browser."
                : data.local
                  ? "Local AI runs Qwen3 1.7B on this server. Your chats and journal context stay on this server."
                  : data.live
                    ? "AI mode sends questions, recent conversation context and matching journal entries (when enabled) to OpenAI."
                    : "Guide mode uses local topic matching and curated exercises. Run npm run setup:local or set OPENAI_API_KEY in .env and restart the server to enable AI."}
            </p>
            <p>
              {import.meta.env.MODE === "standalone" ||
              import.meta.env.MODE === "render"
                ? "Your workspace stays in this browser on this site. Export it before clearing site data or changing addresses."
                : "Data is stored on this server for this browser. Clearing cookies disconnects your workspace."}{" "}
              Removing an entry does not erase past replies.
            </p>
            <div className="row between">
              <button
                type="button"
                className="text"
                onClick={() => {
                  const link = document.createElement("a");
                  link.href = URL.createObjectURL(
                    new Blob([JSON.stringify(state, null, 2)], {
                      type: "application/json",
                    }),
                  );
                  link.download = "council-" + today + ".json";
                  link.click();
                  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
                }}
              >
                <Download />
                Export data
              </button>
              <button className="primary" disabled={busy}>
                Save settings
              </button>
            </div>
          </form>
        );
      case "entry":
        return (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await change(
                  {
                    op: "journal",
                    entry: {
                      id: edit?.id ?? crypto.randomUUID(),
                      date: edit?.date ?? today,
                      type: f.get("type"),
                      text: f.get("text"),
                    },
                  },
                  "Journal entry saved",
                )
              )
                close();
            }}
          >
            <h2>
              {state.entries.some((e) => e.id === edit?.id)
                ? "Edit entry"
                : "New entry"}
            </h2>
            <label>
              Kind of entry
              <select name="type" defaultValue={edit?.type}>
                <option>Setback</option>
                <option>Lesson</option>
                <option>Goal</option>
              </select>
            </label>
            <textarea
              name="text"
              rows={7}
              placeholder="What happened? What will you do differently?"
              required
              maxLength={4000}
              defaultValue={edit?.text}
            />
            <button className="primary" disabled={busy}>
              Save entry
            </button>
          </form>
        );
      case "delete":
        return (
          <>
            <h2>
              Delete this{" "}
              {deletion?.key === "chats"
                ? "chat"
                : deletion?.key === "entries"
                  ? "entry"
                  : "action"}
              ?
            </h2>
            <p>This can’t be undone.</p>
            <div className="row">
              <button className="secondary" onClick={close}>
                Cancel
              </button>
              <button
                className="primary danger"
                disabled={busy}
                onClick={async () => {
                  if (await change({ op: "delete", ...deletion })) close();
                }}
              >
                Delete
              </button>
            </div>
          </>
        );
      case "lesson":
        return (
          <div className="reading">
            {reading(
              active,
              custom?.slug === active.slug && custom.idea === active.idea
                ? custom
                : active,
            )}
            {personalize(active)}
            <button
              className="primary full"
              disabled={busy || state.lessons.includes(active.slug)}
              onClick={() =>
                change({ op: "learn", slug: active.slug }, "Lesson complete")
              }
            >
              <Check />
              {state.lessons.includes(active.slug)
                ? "Lesson completed"
                : "Complete lesson"}
            </button>
          </div>
        );
    }
  }
  if (
    state.welcome === undefined &&
    !state.chats.length &&
    !state.actions.length &&
    !state.entries.length &&
    !state.days.length &&
    !state.lessons.length
  )
    return (
      <>
        <Welcome mentors={mentors} write={change} today={today} busy={busy} />
        {notice && (
          <div className="toast" role="alert">
            {notice}
          </div>
        )}
      </>
    );
  return (
    <InspectSource.Provider value={inspectNote}>
      <div
        className={
          "app " + (collapsed ? "collapsed " : "") + (mobile ? "mobile" : "")
        }
      >
        {mobile && (
          <button
            aria-label="Close menu"
            className="scrim"
            onClick={() => open(false)}
          />
        )}
        <aside>
          <button className="brand" disabled={busy} onClick={() => start()}>
            <img alt="" width="35" height="35" src="/temple.svg" />
            The Mentor Council
          </button>
          <button
            className="primary new"
            disabled={busy}
            onClick={() => start()}
          >
            <Plus />
            New chat
          </button>
          <button
            disabled={busy}
            className="secondary shortcut"
            onClick={() => show("palette")}
          >
            <Command /> Search
            <kbd>
              {/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}
            </kbd>
          </button>
          <nav>
            {names.map((n, i) => {
              const Icon = pages[n];
              return (
                <div key={n}>
                  {i === 4 && <div className="eyebrow navlabel">Personal</div>}
                  <button
                    aria-current={page === n ? "page" : undefined}
                    onClick={() => navigate(n)}
                  >
                    <Icon />
                    {n}
                    {n === "Action list" && openTasks ? (
                      <span>{openTasks}</span>
                    ) : null}
                  </button>
                </div>
              );
            })}
          </nav>
          <div className="bottom">
            <button className="thought" onClick={() => navigate("Daily 1%")}>
              <span className="eyebrow">
                <Sunrise />
                Daily reflection
              </span>
              <span>{daily.reflection}</span>
              <small>
                {daily.name} · {daily.topic}
              </small>
            </button>
            <button
              className="profile"
              aria-label="Workspace settings"
              onClick={() => {
                open(false);
                show("profile");
              }}
            >
              <span className="avatar">
                <UserRound />
              </span>
              <span>
                {state.name}
                <small>
                  {hostedAI
                    ? "Render AI"
                    : data.local
                      ? "Local AI"
                      : data.live
                        ? "AI mode"
                        : "Guide mode"}
                </small>
              </span>
              <Settings />
            </button>
          </div>
        </aside>
        <main
          onTouchStart={(e) => {
            swipe.current =
              e.touches.length === 1 &&
              innerWidth < 768 &&
              !(e.target as Element).closest(
                "input,textarea,button,select,.stack,.chamber,.tabs,.cards,.situations,.map,.sorter",
              )
                ? [e.touches[0].clientX, e.touches[0].clientY]
                : null;
          }}
          onTouchEnd={(e) => {
            const i = dock.indexOf(page);
            if (!swipe.current || busy || i < 0) return;
            const dx = e.changedTouches[0].clientX - swipe.current[0],
              dy = e.changedTouches[0].clientY - swipe.current[1];
            const next = dock[i + (dx < 0 ? 1 : -1)];
            if (Math.abs(dx) > 90 && Math.abs(dy) < 45 && next) navigate(next);
            swipe.current = null;
          }}
        >
          <header>
            <div className="row">
              <IconButton
                label="Toggle sidebar"
                onClick={() =>
                  matchMedia("(max-width: 800px)").matches
                    ? open(!mobile)
                    : collapse(!collapsed)
                }
              >
                <PanelLeft className="desktop" />
                <Menu className="phone" />
              </IconButton>
              <span className="bar" />
              {page}
            </div>
            <div className="row">
              <IconButton
                label="Command palette"
                onClick={() => show("palette")}
              >
                <Search />
              </IconButton>
              <button className="streak" onClick={() => navigate("Daily 1%")}>
                <Flame />
                {streakDays} day streak
              </button>
              <span className="bar" />
              <IconButton
                label={dark ? "Light mode" : "Dark mode"}
                onClick={() => theme(!dark)}
              >
                {dark ? <Sun /> : <Moon />}
              </IconButton>
            </div>
          </header>
          {page === "Council chat" && openTasks > 0 && (
            <Pending
              state={state}
              open={() => show("audit")}
              busy={busy}
              today={today}
            />
          )}
          <div className={page === "Council chat" ? "chat" : "standard center"}>
            {content()}
          </div>
          {page === "Council chat" && isHome && (
            <footer>
              <button
                className="text"
                onClick={() => {
                  sectionTo("Sources");
                  navigate("Academy");
                }}
              >
                <BookOpen />
                Explore {data.readings.length} readings
              </button>
              Mentor perspectives are interpretations of published ideas.{" "}
              {data.live
                ? "AI can make mistakes."
                : "Guide mode uses curated exercises."}
            </footer>
          )}
        </main>
        <div className="dock" role="navigation" aria-label="Quick navigation">
          {dock.map((n) => {
            const Icon = pages[n];
            return (
              <button
                key={n}
                aria-current={page === n ? "page" : undefined}
                onClick={() => navigate(n)}
              >
                <Icon />
                {n === "Council chat" ? "Council" : n}
              </button>
            );
          })}
        </div>
        {modal && (
          <Modal key={modal} close={close}>
            {popup()}
            {notice && <p role="status">{notice}</p>}
          </Modal>
        )}
        {inspected && (
          <Modal close={() => inspectNote(undefined)}>
            <Inspector source={inspected} study={study} />
          </Modal>
        )}
        {notice && !modal && (
          <div className="toast" role="status">
            {notice}
          </div>
        )}
      </div>
    </InspectSource.Provider>
  );
}
const root = createRoot(document.getElementById("root")!);
if (hostedAI && /^\/analytics\/?$/.test(location.pathname)) {
  document.documentElement.classList.add("dark");
  document.title = "Analytics · The Mentor Council";
  void import("./Analytics")
    .then(({ Analytics }) => root.render(<Analytics />))
    .catch(() =>
      root.render(
        <div role="alert" className="empty">
          Couldn’t load analytics.{" "}
          <button onClick={() => location.reload()}>Reload dashboard</button>
        </div>,
      ),
    );
} else
  api<Data>("data")
    .then((data) => {
      mentors = data.mentors;
      root.render(<App data={data} />);
    })
    .catch(() =>
      root.render(
        <div className="empty">
          Couldn’t load your Council.{" "}
          <button onClick={() => location.reload()}>
            <RotateCcw />
            Retry
          </button>
        </div>,
      ),
    );
