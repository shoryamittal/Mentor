import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Download,
  RefreshCw,
  LockKeyhole,
  LogOut,
  ChartNoAxesCombined,
} from "lucide-react";
import { labels, features, type Report, type MetricDay } from "./metrics";
import "./analytics.css";

const num = (n: number) => n.toLocaleString("en-US");
const pct = (n: number, of: number) =>
  of ? Math.round((n * 100) / of) + "%" : "—";
const short = (d: string) =>
  new Date(d + "T12:00Z").toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const yesterday = (report: Report, d: MetricDay) =>
  report.days[report.days.indexOf(d) - 1]?.visitors ?? 0;
function csv(report: Report, rows: MetricDay[]) {
  const lines = [
    [
      "UTC date",
      "Visitors",
      "New",
      "Returning",
      "Back from yesterday",
      "Yesterday visitors",
      ...features.flatMap((f) => [
        labels[f] + " uses",
        labels[f] + " browsers",
        labels[f] + " back next day",
      ]),
    ],
    ...rows.map((d) => [
      d.date,
      d.visitors,
      d.visitors - d.returning,
      d.returning,
      d.previous,
      yesterday(report, d),
      ...features.flatMap((f) => [
        d.usage[f]?.uses ?? 0,
        d.usage[f]?.users ?? 0,
        d === report.days.at(-1) ? "" : (d.usage[f]?.back ?? 0),
      ]),
    ]),
  ];
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([lines.map((r) => r.join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  link.download =
    "council-" + rows[0].date + "-to-" + rows.at(-1)!.date + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
function Dashboard({ report }: { report: Report }) {
  const [range, setRange] = useState(7);
  const [focus, select] = useState("");
  const [expanded, expand] = useState(false);
  const data = report.days.slice(-range);
  const day = data.find((d) => d.date === focus) ?? data.at(-1)!;
  const prior = yesterday(report, day);
  const showDay = !!focus && day.date === focus;
  const period = showDay ? [day] : data;
  const eligible = period.filter((d) => d !== report.days.at(-1));
  const ranking = features
    .map((f) => ({
      f,
      base: eligible.reduce((n, d) => n + (d.usage[f]?.users ?? 0), 0),
      back: eligible.reduce((n, d) => n + (d.usage[f]?.back ?? 0), 0),
      uses: period.reduce((n, d) => n + (d.usage[f]?.uses ?? 0), 0),
      users: period.reduce((n, d) => n + (d.usage[f]?.users ?? 0), 0),
    }))
    .filter((r) => r.uses > 0)
    .sort((a, b) => b.uses - a.uses || b.users - a.users);
  const max = Math.max(1, ...data.map((d) => d.visitors));
  const hasData = data.some((d) => d.visitors);
  const title = showDay ? short(day.date) : "Today";
  const previous = report.days.at(-2)!;
  const today = report.days.at(-1)!;
  const span = showDay ? title : "Last " + range + " days";
  const choose = (d: MetricDay) => select(focus === d.date ? "" : d.date);
  const top = ranking[0];
  const backup = report.backup;
  const timestamp = (t: number) =>
    new Date(t).toISOString().slice(0, 16).replace("T", " ") + " UTC";
  const delayed =
    backup &&
    (backup.failed ||
      !backup.daily ||
      Date.parse(report.asOf) - backup.daily > 26 * 3600000);
  return (
    <>
      <div className="row wrap between dash-title">
        <div>
          <div className="eyebrow">Owner overview · UTC</div>
          <h1>Audience</h1>
        </div>
        <div className="row wrap">
          <div className="dash-switch">
            {[7, 30, 90].map((n) => (
              <button
                key={n}
                aria-pressed={range === n}
                onClick={() => {
                  setRange(n);
                  select("");
                }}
              >
                {n} days
              </button>
            ))}
          </div>
          <button className="secondary" onClick={() => csv(report, data)}>
            <Download /> Export CSV
          </button>
        </div>
      </div>
      <p className="dash-scope">
        Opted-in browsers only ·{" "}
        {hasData
          ? "First recorded activity in this window on " +
            short(data.find((d) => d.visitors)!.date)
          : "No visits recorded in this window"}{" "}
        · Today is in progress
      </p>
      {backup && (
        <div className={delayed ? "dash-error" : "dash-scope"} role="status">
          <strong>{delayed ? "Backup delayed" : "Automatic backups"}</strong>
          {backup.latest
            ? " · Last verified " + timestamp(backup.latest)
            : " · Waiting for first verified copy"}
          <div>
            {backup.pending
              ? "Live counts include events awaiting the next backup."
              : "All live counts are in the verified backup."}
          </div>
          {backup.recovered > 0 && (
            <div>
              Recovered from {timestamp(backup.recovered)}
              {backup.fallback ? " after a newer copy failed verification" : ""}
              . Recent events may still be syncing from browsers.
            </div>
          )}
        </div>
      )}
      <div className="dash-stats">
        {[
          [
            showDay ? "Visitors" : "Today’s visitors",
            num(day.visitors),
            short(day.date) + " · unique browsers",
          ],
          ["New", num(day.visitors - day.returning), "First recorded visit"],
          [
            "Returning",
            num(day.returning),
            pct(day.returning, day.visitors) + " of visitors",
          ],
          [
            "Back from prior day",
            pct(day.previous, prior),
            num(day.previous) + " of " + num(prior) + " returned",
          ],
        ].map(([k, n, hint]) => (
          <section key={k}>
            <small>{k}</small>
            <strong>{n}</strong>
            <small>{hint}</small>
          </section>
        ))}
      </div>
      <div className="dash-grid">
        <section className="dash-card">
          <div className="row between wrap">
            <h2>Daily visitors</h2>
            <div className="legend">
              <span>New</span>
              <span>Returning</span>
            </div>
          </div>
          <div className="dash-note">
            {showDay ? (
              <button className="text" onClick={() => select("")}>
                ← Show all {range} days
              </button>
            ) : (
              "Select a day to see its feature breakdown."
            )}
          </div>
          <div
            className="chart"
            style={{ gap: range === 7 ? 12 : range === 30 ? 4 : 1 }}
          >
            {data.map((d) => (
              <button
                key={d.date}
                className="column"
                aria-pressed={d.date === focus}
                aria-label={
                  d.date +
                  " · " +
                  d.visitors +
                  " visitors · " +
                  d.returning +
                  " returning"
                }
                title={
                  d.date +
                  " · " +
                  d.visitors +
                  " visitors · " +
                  d.returning +
                  " returning"
                }
                onClick={() => choose(d)}
              >
                {range === 7 && <span>{num(d.visitors)}</span>}
                <i
                  style={{
                    height: ((d.visitors - d.returning) * 81) / max + "%",
                  }}
                />
                <i style={{ height: (d.returning * 81) / max + "%" }} />
              </button>
            ))}
          </div>
          <div className="chart-axis">
            {(range === 7
              ? data
              : [data[0], data[Math.floor(data.length / 2)], data.at(-1)!]
            ).map((d) => (
              <span key={d.date}>{short(d.date)}</span>
            ))}
          </div>
          <div className="reading-note">
            {!hasData
              ? "No opted-in visits recorded in this period yet."
              : previous.visitors
                ? num(today.previous) +
                  " of yesterday’s " +
                  num(previous.visitors) +
                  " visitors have returned so far today."
                : "Yesterday has no recorded visitors to compare."}
          </div>
        </section>
        <section className="dash-card">
          <div className="row between wrap">
            <h2>Most used</h2>
            <small>{span}</small>
          </div>
          <div className="dash-note">
            {showDay ? "Uses · unique browsers" : "Ranked by feature uses"}
          </div>
          {top ? (
            <>
              {ranking
                .slice(0, expanded ? undefined : 6)
                .map(({ f, uses, users, back, base }) => (
                  <div className="feature-row" key={f}>
                    <div className="row between">
                      <span>{labels[f]}</span>
                      <b>
                        {num(uses)}
                        {showDay ? " · " + num(users) : ""}
                      </b>
                    </div>
                    <div>
                      <i style={{ width: (100 * uses) / top.uses + "%" }} />
                    </div>
                    {base > 0 && (
                      <small>
                        {pct(back, base)} back next day · {num(back)} of{" "}
                        {num(base)}
                      </small>
                    )}
                  </div>
                ))}
              {ranking.length > 6 && (
                <button className="text" onClick={() => expand(!expanded)}>
                  {expanded
                    ? "Show top six"
                    : "Show all " + ranking.length + " features"}
                </button>
              )}
            </>
          ) : (
            <p className="dash-empty">
              Feature rankings appear after a visitor opens a tool or completes
              an action.
            </p>
          )}
        </section>
      </div>
      <section className="dash-card">
        <div className="row between wrap">
          <h2>Day by day</h2>
          <small>Last {range} days · UTC</small>
        </div>
        <div className="dash-table">
          <table>
            <thead>
              <tr>
                {[
                  "Date",
                  "Visitors",
                  "New",
                  "Returning",
                  "Back from prior day",
                  "Top feature",
                ].map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => {
                const leader = features
                  .filter((f) => d.usage[f])
                  .sort((a, b) => d.usage[b]!.uses - d.usage[a]!.uses)[0];
                const prev = yesterday(report, d);
                return (
                  <tr key={d.date} className={focus === d.date ? "picked" : ""}>
                    <td>
                      <button
                        className="text"
                        onClick={() => {
                          choose(d);
                          window.scrollTo(0, 0);
                        }}
                      >
                        {short(d.date)}
                      </button>
                    </td>
                    <td>{num(d.visitors)}</td>
                    <td>{num(d.visitors - d.returning)}</td>
                    <td>{num(d.returning)}</td>
                    <td>
                      {num(d.previous)} <small>· {pct(d.previous, prev)}</small>
                    </td>
                    <td>
                      {leader
                        ? labels[leader] + " · " + num(d.usage[leader]!.uses)
                        : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <details className="dash-help">
        <summary>How to read these counts</summary>
        <p>
          Each consenting browser counts once per UTC day. A person using
          multiple devices can count more than once. Clearing browser storage or
          returning after 90 inactive days creates a new visitor.
        </p>
        <p>
          Returning includes visitors seen on any earlier day. Back from prior
          day counts browsers active on both days, divided by the previous day’s
          visitors. Today is still in progress. A dash means there is no
          denominator.
        </p>
        <p>
          Features count repeat uses, including tool opens and completed
          actions. Select a day for its unique browser counts. Chat counts
          completed chat turns, including guided fallback answers. Roundtable
          and cross-examination count separately.
        </p>
        <p>
          Back next day shows how often a browser that used this feature visited
          the site again the next day. Each browser counts once per feature per
          day. Today's uses are excluded and yesterday’s results are still
          updating. Usage alone cannot establish the cause of a return.
        </p>
        <p>
          Only opted-in visits are measured. Days before collection or during a
          storage outage may appear as zero. Free storage can reset on restart.
          Download CSV periodically to keep a copy.
        </p>
      </details>
    </>
  );
}

export function Analytics() {
  const key = useRef("");
  const [report, display] = useState<Report>();
  const [busy, load] = useState(false),
    [error, warn] = useState("");
  const request = useRef<AbortController | null>(null);
  const [connecting, showConnection] = useState(false);
  function logout() {
    request.current?.abort();
    request.current = null;
    showConnection(false);
    key.current = "";
    display(undefined);
    warn("");
    load(false);
  }
  useEffect(() => {
    window.addEventListener("pagehide", logout);
    return () => window.removeEventListener("pagehide", logout);
  }, []);
  async function refresh() {
    if (request.current || !key.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    request.current = controller;
    load(true);
    warn("");
    let authenticated = !!report;
    const slow = window.setTimeout(() => showConnection(true), 2500);
    const timeout = window.setTimeout(() => controller.abort(), 75000);
    try {
      for (let attempt = 0; attempt < 6; attempt++) {
        if (attempt) {
          showConnection(true);
          await new Promise<void>((resolve) => {
            const timer = window.setTimeout(
              resolve,
              Math.min(attempt * 2000, 10000),
            );
            signal.addEventListener(
              "abort",
              () => {
                clearTimeout(timer);
                resolve();
              },
              { once: true },
            );
          });
        }
        signal.throwIfAborted();
        const res = await fetch("/api/analytics/report", {
          cache: "no-store",
          credentials: "omit",
          redirect: "error",
          signal,
          headers: { Authorization: "Bearer " + key.current },
        }).catch(() => null);
        signal.throwIfAborted();
        if (
          !res ||
          [502, 503, 504].includes(res.status) ||
          res.headers.get("content-type")?.includes("text/html")
        )
          continue;
        if (res.status === 401 || res.status === 403) {
          logout();
          warn(
            res.status === 401
              ? "Check your owner key and try again."
              : "Open the dashboard directly on the Mentor Council website.",
          );
          return;
        }
        if (res.status === 429) {
          warn("Too many refreshes. Try again in a minute.");
          return;
        }
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!Array.isArray(data?.days) || data.days.length !== 90)
          throw Error();
        signal.throwIfAborted();
        authenticated = true;
        display(data);
        return;
      }
      throw Error();
    } catch {
      if (request.current === controller)
        warn("Analytics is temporarily unavailable. Please retry.");
    } finally {
      clearTimeout(slow);
      clearTimeout(timeout);
      if (request.current === controller) {
        request.current = null;
        showConnection(false);
        load(false);
        if (!authenticated) key.current = "";
      }
    }
  }
  useEffect(() => {
    if (!report) return;
    const update = () => {
      if (document.visibilityState === "visible" && navigator.onLine)
        void refresh();
    };
    const timer = window.setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [report]);
  return (
    <div className="analytics">
      <div className="dash-head row between wrap">
        <div className="row">
          <img width="28" alt="" src="/temple.svg" />
          The Mentor Council
        </div>
        {report ? (
          <div className="row wrap">
            <small>
              Updated {report.asOf.slice(11, 16)} UTC · Auto-refresh 1 min
            </small>
            <button className="text" disabled={busy} onClick={refresh}>
              <RefreshCw /> Refresh
            </button>
            <button className="text" onClick={logout}>
              <LogOut /> Sign out
            </button>
          </div>
        ) : (
          <small>
            <LockKeyhole /> Owner access
          </small>
        )}
      </div>
      {connecting && (
        <div className="dash-wait" role="status">
          Connecting to analytics. The server can take a minute to wake up.
          {!report && (
            <button type="button" className="text" onClick={logout}>
              Cancel
            </button>
          )}
        </div>
      )}
      {error && (
        <p className="dash-error" role="alert">
          {error}
        </p>
      )}
      {report ? (
        <Dashboard report={report} />
      ) : (
        <form
          className="dash-login dash-card"
          onSubmit={(e) => {
            e.preventDefault();
            if (request.current) return;
            key.current = String(
              new FormData(e.currentTarget).get("key"),
            ).trim();
            if (!key.current) {
              warn("Enter the owner key from Render.");
              return;
            }
            e.currentTarget.reset();
            void refresh();
          }}
        >
          <ChartNoAxesCombined />
          <h1>Analytics</h1>
          <p>
            See daily visitors, return visits and the features your audience
            uses most.
          </p>
          <label>
            Owner key
            <input
              type="password"
              name="key"
              required
              autoComplete="current-password"
              disabled={busy}
              maxLength={256}
            />
          </label>
          <button className="primary full" disabled={busy}>
            {busy ? "Opening…" : "Open dashboard"} <ArrowRight />
          </button>
          <details className="dash-help">
            <summary>Where do I find my owner key?</summary>
            <p>
              Sign in to Render and open this service’s Environment page. Reveal
              and copy the value of <code>ANALYTICS_ADMIN_KEY</code>. Paste it
              above.
            </p>
            <a
              className="text"
              href="https://dashboard.render.com/web/srv-dcosl85ckfvc739qedug/env"
              target="_blank"
              rel="noopener noreferrer"
            >
              Open Render settings <ArrowRight />
            </a>
          </details>
          <small>
            Keep the key private. Signing out or reloading this page clears it.
          </small>
        </form>
      )}
    </div>
  );
}
