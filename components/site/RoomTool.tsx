"use client";

// The room redesign tool. One loop on this page: choose a photo, pick one of
// the twelve styles, generate. POST /api/render meters the free lane and
// queues the render; GET /api/render/:id is polled until it is done; /files/
// streams the result and the original. Words come from lib/ui-strings.ts as
// props; the style chips' paint data from lib/room-styles.ts. The outer div
// carries data-capability + data-operation; the kit's ToolFrame inside
// carries data-state, and SiteEvents reports the run's steps from it.
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { PrimaryAction, ToolFrame } from "@/components/Layout";
import { ROOM_STYLES } from "@/lib/room-styles";
import type { UiStrings } from "@/lib/ui-strings";

type RunState = "idle" | "working" | "success" | "error";
type Failure =
  | { kind: "input"; code: string; message: string }
  | { kind: "limit"; code: "login_required"; resetsAt: string | null }
  | { kind: "monthly"; code: "quota_exceeded" }
  | { kind: "unconnected"; code: string }
  | { kind: "busy"; code: string; message: string }
  | { kind: "retry"; code: string; message: string };

const MAX_BYTES = 8 * 1024 * 1024;

export default function RoomTool({ ui }: { ui: UiStrings }) {
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [style, setStyle] = useState("");
  const [state, setState] = useState<RunState>("idle");
  const [stage, setStage] = useState("");
  const [progress, setProgress] = useState(0);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [result, setResult] = useState<{ renderUrl: string; originalUrl: string } | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [usedToday, setUsedToday] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [exampleBusy, setExampleBusy] = useState(false);
  const renderReady = useRef<boolean | null>(null);
  const renderBlocker = useRef<string>("");

  // The Worker reports whether the render path is connected (model and
  // storage). When it is not, the tool says so at once — before an upload —
  // instead of failing after the wait.
  useEffect(() => {
    fetch("/api/usage", { headers: { accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: any) => {
        renderReady.current = Boolean(body?.render_ready);
        renderBlocker.current = typeof body?.render_blocker === "string" ? body.render_blocker : "";
      })
      .catch(() => {
        renderReady.current = null;
      });
  }, []);

  const fileInput = useRef<HTMLInputElement | null>(null);
  const timers = useRef<number[]>([]);
  const runId = useRef(0);

  const clearTimers = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  }, []);

  useEffect(
    () => () => {
      runId.current += 1;
      clearTimers();
    },
    [clearTimers],
  );

  function pickPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setFailure(null);
    if (!file) return;
    if (file.type !== "image/jpeg" && file.type !== "image/png") {
      setFailure({ kind: "input", code: "unsupported_type", message: ui.errors.badType });
      event.target.value = "";
      return;
    }
    if (file.size > MAX_BYTES) {
      setFailure({ kind: "input", code: "file_too_large", message: ui.errors.tooLarge });
      event.target.value = "";
      return;
    }
    applyPhoto(file);
  }

  function applyPhoto(file: File): string {
    const url = URL.createObjectURL(file);
    setPhoto((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return { file, url };
    });
    setResult(null);
    setShowOriginal(false);
    setIsDemo(false);
    setUsedToday(false);
    setState("idle");
    return url;
  }

  // The tool's own example: a real, credited room photo shipped with the site,
  // loaded through the same path as a visitor's own file.
  async function loadExample() {
    if (exampleBusy) return;
    setFailure(null);
    setExampleBusy(true);
    try {
      const response = await fetch(ui.tool.exampleUrl);
      if (!response.ok) throw new Error(String(response.status));
      const blob = await response.blob();
      const file = new File([blob], ui.tool.exampleFile, { type: blob.type || "image/jpeg" });
      if (file.size > MAX_BYTES) {
        setFailure({ kind: "input", code: "file_too_large", message: ui.errors.tooLarge });
        return;
      }
      applyPhoto(file);
    } catch {
      setFailure({ kind: "retry", code: "example_unavailable", message: ui.errors.failed });
    } finally {
      setExampleBusy(false);
    }
  }

  async function handleFailure(response: Response) {
    const body = (await response.json().catch(() => null)) as any;
    const code = String(body?.error || `http_${response.status}`);
    const plan = response.headers.get("x-allowance-plan") || "";
    if (code === "login_required") {
      const resets = body?.allowance?.resets_at;
      setFailure({ kind: "limit", code: "login_required", resetsAt: typeof resets === "string" ? resets : null });
      return;
    }
    if (code === "openai_not_connected" || code === "r2_not_connected") {
      setFailure({ kind: "unconnected", code });
      return;
    }
    if (code === "file_too_large") { setFailure({ kind: "input", code, message: ui.errors.tooLarge }); return; }
    if (code === "unsupported_type") { setFailure({ kind: "input", code, message: ui.errors.badType }); return; }
    if (code === "quota_exceeded" && plan === "free") { setFailure({ kind: "monthly", code }); return; }
    if (code === "rate_limited") { setFailure({ kind: "retry", code, message: ui.errors.rateLimited }); return; }
    if (code === "site_daily_cap" || code === "quota_unavailable") {
      setFailure({ kind: "busy", code, message: ui.errors.siteBusy });
      return;
    }
    setFailure({ kind: "retry", code, message: ui.errors.failed });
  }

  async function fetchExampleFile(): Promise<File | null> {
    try {
      const response = await fetch(ui.tool.exampleUrl);
      if (!response.ok) return null;
      const blob = await response.blob();
      const file = new File([blob], ui.tool.exampleFile, { type: blob.type || "image/jpeg" });
      return file.size > MAX_BYTES ? null : file;
    } catch {
      return null;
    }
  }

  // No photo yet, but a style is picked: the click still ends in success or
  // error, never idle. The tool's own example runs through the same loop — a
  // real cloud render of the sample room when the engine is connected, and a
  // labelled example preview of the chosen style when it is not.
  async function runExample(styleId: string) {
    const file = await fetchExampleFile();
    if (!file) {
      setFailure({ kind: "retry", code: "example_unavailable", message: ui.errors.failed });
      setState("error");
      return;
    }
    const originalUrl = applyPhoto(file);
    if (renderReady.current === true) {
      runPipeline(file, styleId);
      return;
    }
    runId.current += 1;
    const run = runId.current;
    clearTimers();
    setFailure(null);
    setResult(null);
    setShowOriginal(false);
    setIsDemo(true);
    setState("working");
    setStage(ui.tool.stagePreparing);
    setProgress(12);
    const step = (delay: number, nextStage: string, nextProgress: number) => {
      timers.current.push(
        window.setTimeout(() => {
          if (run !== runId.current) return;
          setStage(nextStage);
          setProgress(nextProgress);
        }, delay),
      );
    };
    step(650, ui.tool.stageRendering, 48);
    step(1250, ui.tool.stageFinishing, 82);
    timers.current.push(
      window.setTimeout(() => {
        if (run !== runId.current) return;
        setProgress(100);
        setResult({ renderUrl: ui.tool.exampleRenderUrl, originalUrl });
        setState("success");
      }, 1950),
    );
  }

  async function runPipeline(file: File, styleId: string) {
    runId.current += 1;
    const run = runId.current;
    clearTimers();
    setFailure(null);
    setResult(null);
    setShowOriginal(false);
    if (renderReady.current === false) {
      setFailure({ kind: "unconnected", code: renderBlocker.current || "openai_not_connected" });
      setState("error");
      return;
    }
    setState("working");
    setStage(ui.tool.stagePreparing);
    setProgress(6);
    const body = new FormData();
    body.append("photo", file);
    body.append("style", styleId);
    let renderId: string | null = null;
    try {
      const response = await fetch("/api/render", { method: "POST", body });
      if (response.ok) {
        const data = (await response.json()) as any;
        renderId = typeof data.render_id === "string" ? data.render_id : null;
        const remaining = Number(response.headers.get("x-allowance-remaining"));
        if (Number.isFinite(remaining)) setUsedToday(remaining <= 0);
      } else {
        await handleFailure(response);
        if (run === runId.current) setState("error");
        return;
      }
    } catch {
      setFailure({ kind: "retry", code: "network", message: ui.errors.network });
      if (run === runId.current) setState("error");
      return;
    }
    if (!renderId) {
      setFailure({ kind: "retry", code: "no_render_id", message: ui.errors.failed });
      if (run === runId.current) setState("error");
      return;
    }
    const startedAt = Date.now();
    const poll = async () => {
      if (run !== runId.current) return;
      try {
        const response = await fetch(`/api/render/${renderId}`, { headers: { accept: "application/json" } });
        if (run !== runId.current) return;
        if (response.ok) {
          const data = (await response.json()) as any;
          const status = String(data.status || "");
          if (status === "done") {
            const renderUrl = typeof data.result_url === "string" ? data.result_url : `/files/${renderId}/render.png`;
            const originalUrl = typeof data.original_url === "string" ? data.original_url : `/files/${renderId}/orig.jpg`;
            setProgress(100);
            const renderImg = new Image();
            const originalImg = new Image();
            renderImg.src = renderUrl;
            originalImg.src = originalUrl;
            await Promise.allSettled([renderImg.decode(), originalImg.decode()]);
            if (run !== runId.current) return;
            setResult({ renderUrl, originalUrl });
            setState("success");
            return;
          }
          if (status === "failed") {
            setFailure({ kind: "retry", code: "generation_failed", message: ui.errors.failed });
            setState("error");
            return;
          }
          const elapsed = (Date.now() - startedAt) / 1000;
          setStage(elapsed < 5 ? ui.tool.stagePreparing : elapsed < 15 ? ui.tool.stageRendering : ui.tool.stageFinishing);
          setProgress(Math.min(92, 12 + elapsed * 1.3));
          timers.current.push(window.setTimeout(poll, 2500));
          return;
        }
        await handleFailure(response);
        if (run === runId.current) setState("error");
        return;
      } catch {
        if (run !== runId.current) return;
        const elapsed = (Date.now() - startedAt) / 1000;
        setStage(elapsed < 5 ? ui.tool.stagePreparing : elapsed < 15 ? ui.tool.stageRendering : ui.tool.stageFinishing);
        setProgress(Math.min(92, 12 + elapsed * 1.3));
        timers.current.push(window.setTimeout(poll, 2500));
      }
    };
    timers.current.push(window.setTimeout(poll, 1800));
  }

  async function start(event: FormEvent) {
    event.preventDefault();
    if (state === "working") return;
    if (!photo && !style) {
      // Terminal on purpose: the click must end in success or error, never hang
      // in idle. The message is the tool's own waiting copy, and the dropzone
      // keeps it visible beside the input.
      setFailure({ kind: "input", code: "no_photo", message: ui.tool.generateWaiting });
      setState("error");
      fileInput.current?.focus();
      return;
    }
    if (photo && !style) {
      setFailure({ kind: "input", code: "no_style", message: ui.tool.chooseStyle });
      setState("error");
      return;
    }
    if (!photo && style) {
      await runExample(style);
      return;
    }
    if (photo) {
      await runPipeline(photo.file, style);
    }
  }

  function reset() {
    runId.current += 1;
    clearTimers();
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto(null);
    setResult(null);
    setFailure(null);
    setShowOriginal(false);
    setIsDemo(false);
    setUsedToday(false);
    setState("idle");
    setProgress(0);
    setStage("");
    if (fileInput.current) fileInput.current.value = "";
  }

  async function downloadRender() {
    if (!result) return;
    try {
      const response = await fetch(result.renderUrl);
      const blob = await response.blob();
      const anchor = document.createElement("a");
      anchor.href = URL.createObjectURL(blob);
      anchor.download = `room-${(style || "example").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(anchor.href), 4000);
    } catch {
      /* the frame still shows the render */
    }
  }

  const working = state === "working";
  const currentStyle = ROOM_STYLES.find((s) => s.id === style);
  const styleLabel = currentStyle?.label ?? style;
  const resetsLabel =
    failure?.kind === "limit" && failure.resetsAt
      ? new Date(failure.resetsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
      : null;

  return (
    <div
      data-capability="room-redesign"
      data-operation="tool-spec"
      data-tool=""
      data-state={state}
      data-error={state === "error" ? failure?.code ?? "unknown" : undefined}
      data-tool-blocker={failure?.kind === "unconnected" ? failure.code : undefined}
      className="t-tool"
    >
      <ToolFrame
        id="tool"
        label={ui.tool.frameLabel}
        state={state}
        error={state === "error" ? failure?.code ?? "unknown" : undefined}
        input={
          <form className="t-input" onSubmit={start}>
            <div
              className="ss-drop t-upload"
              data-over={dragOver ? "" : undefined}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragOver(false);
                const file = event.dataTransfer.files?.[0];
                if (file && fileInput.current) {
                  const transfer = new DataTransfer();
                  transfer.items.add(file);
                  fileInput.current.files = transfer.files;
                  fileInput.current.dispatchEvent(new Event("change", { bubbles: true }));
                }
              }}
            >
              {photo ? (
                <img className="t-upload-thumb" src={photo.url} alt={ui.tool.photoAlt} />
              ) : (
                <>
                  <strong className="t-drop-title">{ui.tool.dropTitle}</strong>
                  <span className="t-note">{ui.tool.photoHint}</span>
                </>
              )}
              <label className="ss-file ss-secondary">
                {photo ? ui.tool.chooseAnother : ui.tool.choosePhoto}
                <input
                  ref={fileInput}
                  data-tool-input="photo"
                  className="t-file"
                  type="file"
                  name="photo"
                  accept="image/jpeg,image/png"
                  onChange={pickPhoto}
                />
              </label>
            </div>
            <div className="t-style">
              <label className="t-style-label" htmlFor="room-style">
                {ui.tool.styleLegend}
              </label>
              <span className="t-style-selectwrap">
                <select
                  id="room-style"
                  className="t-style-select"
                  data-tool-input="style"
                  value={style}
                  onChange={(event) => setStyle(event.target.value)}
                >
                  <option value="" disabled>
                    {ui.tool.stylePlaceholder}
                  </option>
                  {ROOM_STYLES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </span>
              {currentStyle ? (
                <span className="t-style-swatch" aria-hidden="true">
                  <i style={{ background: currentStyle.wall }} />
                  <i style={{ background: currentStyle.wood }} />
                  <i style={{ background: currentStyle.textile }} />
                </span>
              ) : null}
            </div>
            <PrimaryAction
              type="submit"
              data-jtbd-action="generate-render"
              aria-disabled={!photo && !style && !working ? true : undefined}
              disabled={working}
              hint={!photo && !style ? ui.tool.generateWaiting : undefined}
            >
              {working ? ui.tool.working : ui.tool.generate}
            </PrimaryAction>
            {working ? (
              <div className="t-waiting" role="status">
                <p className="t-stage">{stage}</p>
                <div
                  className="t-progress"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress)}
                  aria-label={ui.tool.working}
                >
                  <span style={{ width: `${progress}%` }} />
                </div>
              </div>
            ) : null}
            {failure ? (
              <div
                className="t-msg"
                data-tool-output=""
                data-state={state}
                data-kind={failure.kind === "input" ? "error" : "info"}
                role={failure.kind === "input" ? "alert" : "status"}
                data-task-reason={failure.code}
              >
                {failure.kind === "unconnected" ? (
                  <>
                    <p className="t-msg-title">{ui.errors.notConnectedTitle}</p>
                    <p>{ui.errors.notConnectedBody}</p>
                  </>
                ) : failure.kind === "limit" ? (
                  <>
                    <p className="t-msg-title">{ui.limits.dailyTitle}</p>
                    <p>
                      {resetsLabel
                        ? ui.limits.dailyBody.replace("{time}", resetsLabel)
                        : ui.limits.dailyBodyNoTime}
                    </p>
                  </>
                ) : failure.kind === "monthly" ? (
                  <>
                    <p className="t-msg-title">{ui.limits.monthlyTitle}</p>
                    <p>{ui.limits.monthlyBody}</p>
                  </>
                ) : (
                  <p>{failure.message}</p>
                )}
              </div>
            ) : null}
            <div className="t-example">
              <button
                type="button"
                className="ss-secondary"
                data-shipsite-example
                onClick={loadExample}
                disabled={exampleBusy}
              >
                {exampleBusy ? ui.tool.exampleLoading : ui.tool.exampleButton}
              </button>
              <span className="t-example-credit" data-shipsite-example-credit>
                {ui.tool.exampleCredit}
              </span>
            </div>
          </form>
        }
        result={
          result ? (
            <div className="t-result" data-tool-output="" data-state="success">
              <figure className="t-figure">
                <div className="t-frame">
                  <img
                    key={showOriginal ? "original" : "render"}
                    className="t-arrive"
                    src={showOriginal ? result.originalUrl : result.renderUrl}
                    alt={ui.tool.resultAlt.replace("{style}", style)}
                  />
                </div>
                <figcaption className="t-note">
                  {isDemo
                    ? ui.tool.demoNote.replace("{style}", styleLabel)
                    : ui.tool.resultCaption}
                </figcaption>
              </figure>
              <div className="t-result-actions">
                <button type="button" className="ss-secondary" aria-pressed={showOriginal} onClick={() => setShowOriginal((v) => !v)}>
                  {showOriginal ? ui.tool.showRender : ui.tool.showOriginal}
                </button>
                <button type="button" className="ss-primary" data-tool-download="png" onClick={downloadRender}>
                  {ui.tool.download}
                </button>
                <button type="button" className="t-quiet" onClick={reset}>
                  {ui.tool.startOver}
                </button>
              </div>
              {usedToday ? <p className="t-note">{ui.tool.allowanceUsed}</p> : null}
            </div>
          ) : null
        }
      />
    </div>
  );
}
