import { useState, useEffect, useRef } from "react";
import { Download, LoaderCircle, Check } from "lucide-react";

export function DeviceSetup({
  ready,
  onReady,
  disabled,
}: {
  ready: boolean;
  onReady: (v: boolean) => void;
  disabled: boolean;
}) {
  const [status, setStatus] = useState("");
  const [problem, fail] = useState("");
  const [saved, cache] = useState<boolean>();
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    let active = true;
    import("./device")
      .then(async (device) => {
        const found = await device.hasModel();
        if (active) cache(found);
      })
      .catch(() => {
        if (active) cache(false);
      });
    return () => {
      active = false;
      pending.current?.abort();
    };
  }, [ready]);
  async function start(file?: File) {
    if (pending.current) return;
    const run = new AbortController();
    pending.current = run;
    fail("");
    setStatus("Preparing…");
    try {
      const device = await import("./device");
      await device.prepare(setStatus, run.signal, file);
      onReady(device.modelReady());
    } catch (e) {
      if (!run.signal.aborted)
        fail(
          e instanceof Error && e.message.startsWith("Model check")
            ? e.message
            : "AI couldn’t start. Retry in a recent desktop browser with space for the model, or open the file below.",
        );
    } finally {
      setStatus("");
      pending.current = null;
      const device = await import("./device").catch(() => null);
      if (device) cache(await device.hasModel());
    }
  }
  if (ready)
    return (
      <small className="device ready">
        <Check size={15} />
        Qwen3 ready ·{" "}
        {saved === false
          ? "This tab only · Browser storage unavailable"
          : "Runs on this device"}
      </small>
    );
  return (
    <div className="device">
      <div className="row between wrap">
        <span>
          <b>Private AI · Qwen3 1.7B</b>
          <small role="status">
            {status ||
              (saved
                ? "Model saved in this browser"
                : "1.11 GB from Hugging Face · Wi-Fi recommended")}
          </small>
        </span>
        {status ? (
          <button
            type="button"
            className="text"
            onClick={() => pending.current?.abort()}
          >
            <LoaderCircle className="spin" />
            Cancel
          </button>
        ) : (
          <button
            type="button"
            className="primary"
            disabled={disabled || saved === undefined}
            onClick={() => start()}
          >
            <Download size={16} />
            {saved ? "Start AI" : "Download AI"}
          </button>
        )}
      </div>
      {problem && (
        <div role="alert">
          {problem}{" "}
          <a
            target="_blank"
            rel="noreferrer"
            href="https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/d7f544eead698dbd1f15126ef60b45a1e1933222/Qwen3-1.7B-Q4_K_M.gguf"
          >
            Download model file
          </a>
          <input
            type="file"
            accept=".gguf"
            aria-label="Open model file"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) start(file);
            }}
          />
        </div>
      )}
    </div>
  );
}
