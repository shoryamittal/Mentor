import { useEffect, useState } from "react";
import type { Feature } from "./metrics";
const key = "council.analytics.v1";
const enabled = import.meta.env.MODE === "render";
function blocked() {
  return (
    navigator.doNotTrack === "1" ||
    !!(navigator as Navigator & { globalPrivacyControl?: boolean })
      .globalPrivacyControl
  );
}
function preference() {
  try {
    return localStorage.getItem(key);
  } catch {
    return "off";
  }
}
// No workspace object, URL, form data, or arbitrary event names can enter a payload.
export function track(feature: Feature | "visit") {
  if (!enabled || blocked()) return;
  const visitor = preference();
  if (!visitor || visitor === "off") return;
  void fetch("/api/analytics/event", {
    method: "POST",
    body: JSON.stringify({ visitor, feature }),
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    referrerPolicy: "no-referrer",
    keepalive: true,
    mode: "same-origin",
  }).catch(() => {});
}
export function trackChange(value: object) {
  const { op, checked, saved } = value as {
    op: string;
    checked?: boolean;
    saved?: boolean;
  };
  switch (op) {
    case "duel":
      track("duel");
      break;
    case "reviewDuel":
      track("review");
      break;
    case "add":
      track("action");
      break;
    case "check":
      if (checked) track("done");
      break;
    case "practice":
      track("practice");
      break;
    case "journal":
      track("journal");
      break;
    case "canvas":
      track("canvas");
      break;
    case "learn":
      track("learn");
      break;
    case "save":
      if (saved) track("playbook");
      break;
  }
}
export function useVisits() {
  useEffect(() => {
    if (!enabled) return;
    let sent = "";
    const visit = () => {
      const now = new Date().toISOString().slice(0, 10);
      if (document.visibilityState === "visible" && now !== sent) {
        sent = now;
        track("visit");
      }
    };
    visit();
    document.addEventListener("visibilitychange", visit);
    window.addEventListener("pageshow", visit);
    window.addEventListener("pointerdown", visit);
    window.addEventListener("keydown", visit);
    return () => {
      document.removeEventListener("visibilitychange", visit);
      window.removeEventListener("pageshow", visit);
      window.removeEventListener("pointerdown", visit);
      window.removeEventListener("keydown", visit);
    };
  }, []);
}
export function Consent({ settings = false }: { settings?: boolean }) {
  const [value, set] = useState(preference);
  useEffect(() => {
    const refresh = () => set(preference());
    window.addEventListener("storage", refresh);
    window.addEventListener("analytics-change", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("analytics-change", refresh);
    };
  }, []);
  if (!enabled || (!settings && (blocked() || value))) return null;
  const active = !!value && value !== "off" && !blocked();
  function choose(allow: boolean) {
    try {
      localStorage.setItem(key, allow ? crypto.randomUUID() : "off");
      window.dispatchEvent(new Event("analytics-change"));
      if (allow) track("visit");
    } catch {
      set("off");
    }
  }
  return (
    <div className="consent">
      <div>
        <strong>
          {settings
            ? "Usage analytics · " + (active ? "On" : "Off")
            : "Share usage counts?"}
        </strong>
        <small>
          {blocked()
            ? "Your browser privacy settings disable analytics."
            : "Optional. Share a random browser ID and feature names to count visits and returns. Your writing stays out. Change this in workspace settings."}
        </small>
        {settings && (
          <small>
            Live records expire after 90 days. Encrypted backups expire within 7
            more days. Turning this off removes the ID from this browser and
            stops new reports.
          </small>
        )}
      </div>
      {!blocked() && (
        <div className="row">
          {settings ? (
            <button type="button" onClick={() => choose(!active)}>
              {active ? "Turn off analytics" : "Turn on analytics"}
            </button>
          ) : (
            <>
              <button type="button" onClick={() => choose(false)}>
                No thanks
              </button>
              <button type="button" onClick={() => choose(true)}>
                Allow
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
