import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauri } from "@tauri-apps/api/core";
import { rpc } from "./bridge";
import { invalidateMenuReads } from "./menuReads";
import { type Paper, type Run, type RunResponse, type Action, type Attempt, revision } from "./practiceModel";
import { type Clip, type Schedule, schedule, elapsedAt, phaseAt, dueCue } from "./practiceTime";
import {
  type SoundPrefs,
  ExamPlayer,
  initialSound,
  readSound,
  saveSound,
  listCues,
  saveCue,
} from "./practiceAudio";

// Enter on the button gesture. Only undo fullscreen that we entered ourselves.
function useExamScreen() {
  const [expanded, setExpanded] = useState(false);
  const claim = useRef<Promise<"app" | "browser" | undefined> | undefined>(undefined);
  const leave = useCallback(() => {
    setExpanded(false);
    const active = claim.current;
    claim.current = undefined;
    void active
      ?.then(async (mode) => {
        if (mode === "app") await getCurrentWindow().setFullscreen(false);
        if (mode === "browser" && document.fullscreenElement) await document.exitFullscreen();
      })
      .catch(() => {});
  }, []);
  const enter = () => {
    if (claim.current) return;
    setExpanded(true);
    claim.current = (async () => {
      if (isTauri()) {
        const w = getCurrentWindow();
        if (await w.isFullscreen()) return;
        await w.setFullscreen(true);
        return "app" as const;
      }
      if (!document.fullscreenElement && document.fullscreenEnabled) {
        await document.documentElement.requestFullscreen();
        return "browser" as const;
      }
    })().catch(() => undefined);
  };
  useEffect(() => {
    const onExit = () => {
      if (!document.fullscreenElement) leave();
    };
    document.addEventListener("fullscreenchange", onExit);
    return () => {
      document.removeEventListener("fullscreenchange", onExit);
      leave();
    };
  }, [leave]);
  return { expanded, enter, leave };
}

export const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));
export type CueFiles = Record<string, string>;
type Head = { run: Run; clock: Schedule; last: number; next?: number };
export function usePracticeTimer(context: string, finished: (a: Attempt) => void) {
  const [sound, setSound] = useState(initialSound);
  const [slots, setSlots] = useState<CueFiles>({});
  const [playing, playingNow] = useState<Clip>();
  const [ready, setReady] = useState(false);
  const [busy, wait] = useState(false);
  const [run, setRun] = useState<Run>();
  const [now, tick] = useState(Date.now);
  const [error, setError] = useState("");
  const [notice, warn] = useState("");
  const screen = useExamScreen();
  const profile = useRef("");
  const prefs = useRef<SoundPrefs>(initialSound);
  const player = useRef<ExamPlayer | undefined>(undefined);
  const clock = useMemo(() => (run ? schedule(run.paper) : undefined), [run]);
  const head = useRef<Head | undefined>(undefined);
  const action = useRef(false);
  const alive = useRef(true);
  const retry = useRef(0);
  const [attempt, again] = useState(0);
  const adjust = (value: SoundPrefs) => {
    if (!head.current && (value.muted || !value.volume)) {
      player.current?.stop();
      playingNow(undefined);
    }
    prefs.current = value;
    player.current?.set(value);
    setSound(value);
    saveSound(profile.current, value);
    if (head.current && head.current.run.since && !value.muted && value.volume) {
      player.current?.unlock();
      head.current.next = undefined;
    }
  };
  const upload = async (id: string, file?: File) => {
    await saveCue(profile.current, id, file);
    player.current?.invalidate();
    setSlots((old) => ({ ...old, [id]: file?.name || "" }));
  };
  const play = useCallback((clip: Clip) => {
    const p = player.current;
    if (!p || prefs.current.muted || !prefs.current.volume || clip === "silent") return;
    p.stop();
    playingNow(clip);
    void p.play(clip, (ok) => {
      if (!alive.current || player.current !== p) return;
      playingNow(undefined);
      if (!ok) warn("재생 실패. 음원과 오디오 장치를 확인하세요.");
    });
  }, []);
  const stop = useCallback(() => {
    player.current?.stop();
    playingNow(undefined);
  }, []);
  const pump = useCallback(
    (h: Head, at: number) => {
      const elapsed = elapsedAt(h.run, at);
      if (!h.run.since) return;
      const cue = dueCue(h.clock, h.last, elapsed);
      h.last = Math.max(h.last, elapsed);
      if (cue) play(cue.clip);
      const next = h.clock.cues.find((c) => c.at > elapsed);
      if (next && next.at !== h.next && next.at - elapsed < 30000) {
        h.next = next.at;
        player.current?.prime(next.clip);
      }
    },
    [play],
  );
  useEffect(() => {
    let live = true;
    alive.current = true;
    const init = async () => {
      try {
        setError("");
        const snapshot = await rpc<RunResponse>("practice.active", { context });
        if (!live) return;
        const id = await rpc<string>("practice.audioKey", { context });
        if (!live) return;
        profile.current = id;
        const setting = readSound(id);
        prefs.current = setting;
        setSound(setting);
        const p = new ExamPlayer(id);
        p.set(setting);
        player.current = p;
        const { active } = snapshot;
        // On restart, never play a past announcement or restart a paper.
        if (active) {
          const at = Date.now();
          head.current = { run: active, clock: schedule(active.paper), last: elapsedAt(active, at) };
          setRun(active);
          tick(at);
        }
        setReady(true);
        try {
          const files = await listCues(id);
          if (live) setSlots(files);
        } catch {
          if (live) warn("저장한 시험 음원을 불러오지 못했습니다.");
        }
      } catch (e) {
        if (live) setError(errorText(e));
      }
    };
    void init();
    return () => {
      live = false;
      alive.current = false;
      const prev = player.current;
      player.current = undefined;
      prev?.close();
    };
  }, [context, attempt]);
  const send = async (kind: "start" | Action, params: object = {}) => {
    if (action.current || !ready) return false;
    const orig = head.current;
    if (kind !== "start" && !orig) return false;
    action.current = true;
    wait(true);
    setError("");
    warn("");
    if (kind === "pause") player.current?.pause();
    if (kind === "resume" || kind === "start") player.current?.unlock();
    if (kind === "start") screen.enter();
    try {
      const res =
        kind === "start"
          ? await rpc<RunResponse>("practice.start", { context, ...params })
          : await rpc<RunResponse>("practice.control", {
              context,
              ...revision(orig!.run),
              action: kind,
              ...params,
            });
      if (!alive.current) return false;
      const at = Date.now();
      if (kind !== "start") {
        invalidateMenuReads("focus.totals", "focus.achievements");
        window.dispatchEvent(new Event("calix:focus-rewards-changed"));
      }
      const active = res.active;
      if (res.finished && orig) {
        // The scheduled end cue may already be playing. Let it finish over the result.
        const time = elapsedAt(orig.run, res.now);
        if (time >= orig.clock.end) pump(orig, res.now);
        else {
          stop();
          const phase = orig.clock.phases[phaseAt(orig.clock, time)];
          const cue = orig.clock.cues.find((c) => c.at === phase?.end && c.stage === phase.stage);
          if (phase?.kind === "exam" && cue) play(cue.clip);
        }
        head.current = undefined;
        setRun(undefined);
        screen.leave();
        finished(res.finished);
      } else if (active) {
        const s = orig?.clock ?? schedule(active.paper);
        let last = orig?.last ?? -1;
        if (kind === "next" && orig) {
          stop();
          const i = (params as { index: number }).index;
          const expected = s.phases[i]?.end;
          if (expected === active.offset) last = active.offset - 1;
        }
        if (kind === "resume") player.current?.resume();
        const h = { run: active, clock: s, last };
        head.current = h;
        pump(h, at);
        setRun(active);
        tick(at);
      }
      return true;
    } catch (e) {
      if (!alive.current) return false;
      if (kind === "start") screen.leave();
      if (kind === "pause") player.current?.resume();
      retry.current = Date.now() + 3000;
      setError(errorText(e));
      return false;
    } finally {
      action.current = false;
      if (alive.current) wait(false);
    }
  };
  const latest = useRef(send);
  latest.current = send;
  useEffect(() => {
    if (!run?.since) return;
    const check = () => {
      const h = head.current;
      if (!h || h.run !== run || action.current) return;
      const at = Date.now(),
        ms = elapsedAt(h.run, at);
      pump(h, at);
      if (ms >= h.clock.end && at >= retry.current) {
        retry.current = at + 500;
        void latest.current("complete");
      }
      tick((prev) => (Math.floor(elapsedAt(run, prev) / 1000) !== Math.floor(ms / 1000) ? at : prev));
    };
    check();
    const id = window.setInterval(check, 175);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [pump, run]);
  const start = (paper: Paper, label: string) => {
    const first = schedule(paper).cues[0];
    stop();
    if (first?.at === 0) player.current?.prime(first.clip);
    return send("start", { paper, label });
  };
  const control = (kind: Action, index?: number) => send(kind, index == null ? {} : { index });
  const position = run ? elapsedAt(run, now) : 0;
  const index = clock ? phaseAt(clock, position) : -1;
  return {
    run,
    clock,
    index,
    position,
    phase: clock?.phases[index],
    ready,
    busy,
    error,
    notice,
    adjust,
    play,
    stop,
    playing,
    upload,
    slots,
    sound,
    screen,
    control,
    start,
    retry: () => again((n) => n + 1),
    clear: () => {
      setError("");
      warn("");
    },
  };
}
export type ExamController = ReturnType<typeof usePracticeTimer>;
