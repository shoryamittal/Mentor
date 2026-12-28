import { track } from "./Usage";
import { useState, useEffect, useRef } from "react";
import { Pause, Play, Share2, Copy, Download, X } from "lucide-react";
import type { Reading } from "./shared";
let stopBriefing: (() => void) | undefined;
export function Listen({ text }: { text: string }) {
  const [rate, speed] = useState(1),
    [mode, status] = useState("idle"),
    [error, warn] = useState("");
  const active = useRef<SpeechSynthesisUtterance | null>(null);
  function stop() {
    if (active.current) {
      stopBriefing = undefined;
      active.current = null;
      window.speechSynthesis.cancel();
    }
    status("idle");
  }
  useEffect(() => {
    window.speechSynthesis?.getVoices();
    warn("");
    return stop;
  }, [text]);
  function play(r: number) {
    const api = window.speechSynthesis;
    if (!api || !window.SpeechSynthesisUtterance) {
      warn("Speech is unavailable in this browser.");
      return;
    }
    const voice = api
      .getVoices()
      .find((v) => v.localService && v.lang.startsWith("en"));
    if (!voice) {
      warn(
        "Install an English system voice for offline listening, then try again.",
      );
      return;
    }
    warn("");
    stopBriefing?.();
    stopBriefing = stop;
    const phrase = new SpeechSynthesisUtterance(text);
    phrase.voice = voice;
    phrase.rate = r;
    active.current = phrase;
    phrase.onend = () => {
      if (active.current === phrase) {
        stopBriefing = undefined;
        active.current = null;
        status("idle");
      }
    };
    phrase.onerror = () => {
      if (active.current === phrase) {
        stopBriefing = undefined;
        active.current = null;
        status("idle");
        warn("Couldn’t start the system voice. Try again.");
      }
    };
    api.cancel();
    api.resume();
    phrase.onstart = () => track("listen");
    api.speak(phrase);
    status("playing");
  }
  return (
    <div className="listen row wrap">
      <button
        className="text"
        onClick={() => {
          if (mode === "playing") {
            window.speechSynthesis.pause();
            status("paused");
          } else if (mode === "paused") {
            window.speechSynthesis.resume();
            status("playing");
          } else play(rate);
        }}
      >
        {mode === "playing" ? <Pause /> : <Play />}
        {mode === "playing"
          ? "Pause"
          : mode === "paused"
            ? "Resume"
            : "Listen to Briefing"}
      </button>
      <select
        aria-label="Briefing speed"
        value={rate}
        onChange={(e) => {
          const v = +e.target.value;
          speed(v);
          if (mode === "playing") {
            stop();
            play(v);
          } else stop();
        }}
      >
        {[1, 1.25, 1.5].map((v) => (
          <option key={v} value={v}>
            {v}×
          </option>
        ))}
      </select>
      {error && <small role="status">{error}</small>}
    </div>
  );
}
function draw(
  canvas: HTMLCanvasElement,
  title: string,
  text: string,
  notes: Reading[],
  story: boolean,
) {
  canvas.width = 1080;
  canvas.height = story ? 1920 : 1080;
  const h = canvas.height,
    c = canvas.getContext("2d")!;
  const bg = c.createRadialGradient(540, 0, 0, 540, 0, h);
  bg.addColorStop(0, "#352c1e");
  bg.addColorStop(0.45, "#15161a");
  bg.addColorStop(1, "#0a0b0e");
  c.fillStyle = bg;
  c.fillRect(0, 0, 1080, h);
  c.strokeStyle = "#c8a25399";
  c.lineWidth = 2;
  c.strokeRect(40, 40, 1000, h - 80);
  c.textAlign = "center";
  const gold = "#dbb86b";
  for (let i = 0; i < 72; i++) {
    const a = (i * Math.PI) / 36;
    c.beginPath();
    c.moveTo(540 + 28 * Math.cos(a), 128 + 28 * Math.sin(a));
    c.lineTo(
      540 + (i % 3 ? 43 : 57) * Math.cos(a),
      128 + (i % 3 ? 43 : 57) * Math.sin(a),
    );
    c.stroke();
  }
  c.fillStyle = gold;
  c.font = "26px monospace";
  c.fillText(title.toUpperCase(), 540, 227, 870);
  function lines(t: string) {
    const rows: string[] = [];
    let row = "";
    for (const word of t.split(/\s+/)) {
      if (c.measureText((row + " " + word).trim()).width > 875 && row) {
        rows.push(row);
        row = "";
      }
      row = (row + " " + word).trim();
    }
    return [...rows, row];
  }
  const bottom = h - 145 - notes.length * 61;
  let size = story ? 78 : 62,
    rows: string[] = [];
  while (size > 18) {
    c.font = "italic " + size + "px Source, Georgia, serif";
    rows = lines(text);
    if (rows.length * size * 1.25 < bottom - 290) break;
    size -= 2;
  }
  c.fillStyle = "#f3efe6";
  rows.forEach((line, i) =>
    c.fillText(
      line,
      540,
      (bottom + 260) / 2 +
        (i - (rows.length - 1) / 2) * size * 1.25 +
        size * 0.3,
      880,
    ),
  );
  c.fillStyle = gold;
  c.fillRect(500, bottom - 12, 80, 2);
  notes.forEach((s, i) => {
    c.font = "22px DM";
    c.fillText(
      s.slug
        .split("-")
        .map((w) => w[0].toUpperCase() + w.slice(1))
        .join(" ") +
        " · " +
        s.title,
      540,
      bottom + 22 + i * 61,
      890,
    );
    c.fillStyle = "#c7bfaf";
    c.font = "18px monospace";
    c.fillText(s.locator, 540, bottom + 46 + i * 61, 880);
    c.fillStyle = gold;
  });
  c.font = "30px Source, Georgia, serif";
  c.fillText("The Mentor Council", 540, h - 77);
}
export function Share({
  title,
  text,
  notes,
}: {
  title: string;
  text: string;
  notes: Reading[];
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    image = useRef<HTMLCanvasElement>(null);
  const [story, vertical] = useState(true),
    [message, notice] = useState("");
  async function display(v: boolean) {
    vertical(v);
    notice("");
    if (!dialog.current?.open) dialog.current?.showModal();
    await document.fonts.ready;
    if (image.current) draw(image.current, title, text, notes, v);
  }
  async function exportFile(copy: boolean) {
    try {
      const blob = new Promise<Blob>((resolve, reject) =>
        image.current!.toBlob((b) => (b ? resolve(b) : reject()), "image/png"),
      );
      if (copy) {
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": blob }),
        ]);
        notice("Image copied");
      } else {
        const url = URL.createObjectURL(await blob),
          a = document.createElement("a");
        a.href = url;
        a.download = "mentor-council-" + (story ? "story" : "square") + ".png";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }
      track("share");
    } catch {
      notice(
        copy
          ? "Clipboard unavailable. Use Download PNG."
          : "Unable to export this card.",
      );
    }
  }
  return (
    <>
      <button className="text" onClick={() => display(true)}>
        <Share2 />
        Share Card
      </button>
      <dialog ref={dialog} className="share" aria-label="Share card">
        <div className="row between">
          <h2>Share card</h2>
          <button
            className="icon"
            aria-label="Close share"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        <div className="tabs">
          <button aria-pressed={story} onClick={() => display(true)}>
            9:16 Story
          </button>
          <button aria-pressed={!story} onClick={() => display(false)}>
            1:1 Square
          </button>
        </div>
        <canvas ref={image} aria-label="Card preview" />
        <div className="row wrap">
          <button className="primary" onClick={() => exportFile(false)}>
            <Download />
            Download PNG
          </button>
          <button className="secondary" onClick={() => exportFile(true)}>
            <Copy />
            Copy Image
          </button>
        </div>
        <small role="status">{message}</small>
      </dialog>
    </>
  );
}
