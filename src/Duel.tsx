import { track } from "./Usage";
import { useState } from "react";
import {
  ArrowRight,
  Check,
  CalendarPlus,
  Swords,
  Star,
  BookOpen,
} from "lucide-react";
import type { State, Mentor, Reading } from "./shared";
import { shift, type Write } from "./growth";
import { chosen, duelFor, duels, outcomes, type PickRecord } from "./duels";
import { Portrait } from "./Portrait";
import { Citation } from "./Sources";
import { Share } from "./Artifact";
import "./duel.css";

type Props = { state: State; today: string; mentors: Mentor[] };
function owner(mentors: Mentor[], source: string) {
  return mentors.find((m) => m.slug === source.split("/")[0])!;
}
const historyBefore = (state: State, today: string) =>
  state.duels?.findLast((p) => p.date < today);

export function DuelBanner({
  state,
  today,
  mentors,
  open,
  busy,
}: Props & { open: () => void; busy: boolean }) {
  const duel = duelFor(state, today);
  const play = state.duels?.find((p) => p.date === today);
  const last = historyBefore(state, today);
  const review = last && !last.outcome && !play;
  return (
    <button
      disabled={busy}
      onClick={open}
      className="duel-banner"
      aria-label="Daily Duel"
    >
      <span className="duel-pair">
        {duel.paths.map(([id]) => (
          <Portrait key={id} m={owner(mentors, id)} />
        ))}
        <i>
          <Swords />
        </i>
      </span>
      <span className="grow">
        <span className="eyebrow">
          Daily Duel · {play ? "Complete" : review ? "Welcome back" : "30 sec"}
        </span>
        <strong>
          {play
            ? chosen(play)[1]
            : review
              ? "How did your last move go?"
              : duel.question}
        </strong>
      </span>
      <span className="duel-go">
        {play ? "Review" : "Play"}
        <ArrowRight />
      </span>
    </button>
  );
}

function Reminder({ today }: { today: string }) {
  const [time, choose] = useState("09:00");
  function download() {
    const stamp =
      new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    const content = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//The Mentor Council//Daily Duel//EN",
      "BEGIN:VEVENT",
      "UID:" + crypto.randomUUID() + "@mentor-council",
      "DTSTAMP:" + stamp,
      "DTSTART:" +
        shift(today, 1).replaceAll("-", "") +
        "T" +
        time.replace(":", "") +
        "00",
      "DURATION:PT5M",
      "SUMMARY:Daily Duel · How did your move go?",
      "URL:" + location.origin + "/",
      "DESCRIPTION:Review your move and try a new decision.\\n" +
        "\r\n " +
        location.origin +
        "/",
      "BEGIN:VALARM",
      "TRIGGER:PT0S",
      "ACTION:DISPLAY",
      "DESCRIPTION:Your Daily Duel",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([content], { type: "text/calendar;charset=utf-8" }),
    );
    a.download = "mentor-council.ics";
    a.click();
    track("reminder");
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return (
    <details className="duel-remind">
      <summary>Set a reminder for tomorrow</summary>
      <small>
        One calendar event at your local time. Open the file to add it.
      </small>
      <div className="row wrap">
        <input
          type="time"
          aria-label="Reminder time"
          value={time}
          onChange={(e) => choose(e.target.value)}
        />
        <button disabled={!time} className="secondary" onClick={download}>
          <CalendarPlus /> Download .ics
        </button>
      </div>
    </details>
  );
}

export function Duel({
  mentors,
  state,
  today,
  write,
  notes,
  busy,
  save,
  progress,
}: Props & {
  notes: Reading[];
  write: Write;
  busy: boolean;
  save: (text: string, source: string) => React.ReactNode;
  progress: () => void;
}) {
  const play = state.duels?.find((p) => p.date === today);
  const last = historyBefore(state, today);
  const duel = duelFor(state, today);
  const [skip, skipReview] = useState(false);
  const [revealed, reveal] = useState(false);
  const [reviewed, review] = useState(false);
  const [other, compare] = useState(false);
  const find = (id: string) => notes.find((r) => r.id === id)!;
  if (last && !skip && !play && (!last.outcome || reviewed)) {
    const [id, label, move] = chosen(last);
    const m = owner(mentors, id);
    const alternative = duels.find((d) => d.key === last.key)!.paths[
      1 - last.side
    ];
    return (
      <section className="duel review-move">
        <div className="eyebrow">Last time · {last.date}</div>
        <h2>How did it go?</h2>
        <Portrait m={m} />
        <h3>{label}</h3>
        <p>{move}</p>
        {last.outcome ? (
          <div role="status" className="duel-feedback">
            <strong>{last.outcome}</strong>
            <p>
              {last.outcome === "Helped"
                ? "What made it work? Choose a specific moment this week to try it again."
                : last.outcome === "Mixed" || last.outcome === "Didn’t help"
                  ? "Try the other approach next time. " + alternative[2]
                  : "Make it smaller. What could you do in the first two minutes?"}
            </p>
            {(last.outcome === "Mixed" || last.outcome === "Didn’t help") && (
              <Citation source={find(alternative[0])} showClaim={false} />
            )}
          </div>
        ) : (
          <div className="row wrap">
            {outcomes.map((o) => (
              <button
                className="secondary"
                disabled={busy}
                key={o}
                onClick={async () => {
                  if (
                    await write({
                      op: "reviewDuel",
                      date: today,
                      played: last.date,
                      outcome: o,
                    })
                  )
                    review(true);
                }}
              >
                {o}
              </button>
            ))}
          </div>
        )}
        <button
          disabled={busy}
          className={last.outcome ? "primary" : "text"}
          onClick={() => skipReview(true)}
        >
          {last.outcome ? "Play today’s duel" : "Skip to today’s duel"}
          <ArrowRight />
        </button>
      </section>
    );
  }
  if (!play)
    return (
      <section className="duel">
        <div className="eyebrow">
          <Swords /> Daily Duel · 30 seconds
        </div>
        <h2>{duel.question}</h2>
        <p>Pick the approach you’d actually try.</p>
        <div className="duel-paths">
          {duel.paths.map(([id, label], i) => {
            const m = owner(mentors, id);
            return (
              <button
                key={id}
                disabled={busy}
                onClick={async () => {
                  if (
                    await write({
                      op: "duel",
                      key: duel.key,
                      side: i,
                      date: today,
                    })
                  )
                    reveal(true);
                }}
              >
                <Portrait m={m} />
                <small>{m.name}</small>
                <strong>{label}</strong>
                <ArrowRight />
              </button>
            );
          })}
        </div>
        <small>
          Two readings, two possible moves. See both after you choose.
        </small>
      </section>
    );
  const active = other ? 1 - play.side : play.side;
  const [id, label, move] = duel.paths[active],
    m = owner(mentors, id);
  const next = duelFor(state, shift(today, 1));
  const total = state.duels!.length;
  return (
    <section className="duel duel-result">
      <div className="eyebrow" role="status">
        <Check />
        {other
          ? "The other approach"
          : revealed
            ? "Daily Duel complete · +10 XP"
            : "Today’s move · Complete"}
      </div>
      <div key={id} className="duel-reveal">
        <div className="duel-seal">
          <Portrait m={m} />
        </div>
        <small>
          {m.name} · {find(id).concept}
        </small>
        <h2>{label}</h2>
        <p>{move}</p>
        <Citation source={find(id)} showClaim={false} />
        <div className="row wrap">
          {save(move, m.name)}
          <Share
            title={m.name + " · " + label}
            text={move}
            notes={[find(id)]}
          />
        </div>
      </div>
      <button className="text" onClick={() => compare(!other)}>
        {other
          ? "Back to my pick"
          : "See " +
            owner(mentors, duel.paths[1 - play.side][0]).name +
            "’s approach"}
        <ArrowRight />
      </button>
      <div className="duel-next">
        <div className="eyebrow">Tomorrow’s duel</div>
        <h3>{next.question}</h3>
        <Reminder today={today} />
      </div>
      <button className="text" onClick={progress}>
        <Star />
        {total} {total === 1 ? "duel" : "duels"} played · View progress{" "}
        <ArrowRight />
      </button>
    </section>
  );
}

export function DuelHistory({
  state,
  mentors,
  notes,
  study,
}: {
  state: State;
  mentors: Mentor[];
  notes: Reading[];
  study: (r: Reading) => void;
}) {
  const log = state.duels ?? [];
  if (!log.length) return null;
  const latest = new Map(log.map((p) => [chosen(p)[0].split("/")[0], p]));
  const rated = log.filter((p) => p.outcome && p.outcome !== "Didn’t try it");
  const wins = rated.filter((p) => p.outcome === "Helped");
  function past(record: PickRecord) {
    const [id, label, move] = chosen(record);
    const m = owner(mentors, id);
    return (
      <details key={record.date}>
        <summary>
          {label} · {record.outcome ?? record.date}
        </summary>
        <small>
          {record.date} · {m.name}
        </small>
        <p>{move}</p>
        <button
          className="text"
          onClick={() => study(notes.find((n) => n.id === id)!)}
        >
          <BookOpen /> Study this reading
        </button>
      </details>
    );
  }
  return (
    <section className="paper duel-history">
      <div className="eyebrow">Daily Duel · {log.length} played</div>
      <h2>Your mentor collection</h2>
      <small>
        {latest.size} of {mentors.length} perspectives chosen
        {rated.length
          ? " · " +
            wins.length +
            " marked helpful out of " +
            rated.length +
            " tried"
          : ""}
      </small>
      <div className="seal-grid">
        {mentors.map((m) => {
          const pick = latest.get(m.slug);
          return (
            <button
              key={m.slug}
              title={m.name}
              aria-label={m.name + (pick ? " · chosen" : " · explore")}
              className={pick ? "collected" : ""}
              onClick={() =>
                study(
                  notes.find((r) =>
                    pick ? r.id === chosen(pick)[0] : r.slug === m.slug,
                  )!,
                )
              }
            >
              <Portrait m={m} />
            </button>
          );
        })}
      </div>
      <small>Select a portrait to revisit a choice or explore a reading.</small>
      <h3>Recent moves</h3>
      {log.slice(-7).reverse().map(past)}
      {log.length > 7 && (
        <details>
          <summary>Earlier moves</summary>
          {log.slice(0, -7).reverse().map(past)}
        </details>
      )}
    </section>
  );
}
