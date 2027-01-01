import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { motionReduced } from "../motion";
import type { DialoguePlayer } from "./dialogueAudio";
import { LetterRun, spoken } from "./typewriter";

export type Writing = { finish: () => boolean };
export type Typing = {
  player: DialoguePlayer;
  writing: RefObject<Writing | null>;
  paused?: boolean;
  instant?: boolean;
  volume?: number;
};

export function TypedLine({text, speaker, player, writing, paused, instant, volume=1}:
  Typing & {text: string; speaker: string}) {
  const run = useMemo(() => new LetterRun(text), [text]);
  const visible = useRef<HTMLSpanElement>(null);
  const remaining = useRef<HTMLSpanElement>(null);

  // Both spans occupy the complete line from the first frame. The reader
  // announces the sentence once, and the rest of the scene never re-renders.
  function paint() {
    if (!visible.current || !remaining.current) return;
    visible.current.textContent = text.slice(0, run.offset);
    remaining.current.textContent = text.slice(run.offset);
    visible.current.toggleAttribute("data-writing", !run.done);
  }

  function finish() {
    if (run.done) return false;
    player.stopLetters();
    run.finish();
    paint();
    return true;
  }
  useImperativeHandle(writing, () => ({finish}));
  useLayoutEffect(() => {
    if (instant || motionReduced()) run.finish();
    paint();
    if (paused || run.done) return;
    let frame = 0;
    let last = performance.now();
    let ready = !volume || !spoken(text) || player.lettersReady();
    const tick = (unit: string, index: number) => player.tick(speaker, unit, index, volume);
    function reveal(now: number) {
      if (run.done) return;
      if (motionReduced()) { finish(); return; }
      if (!document.hidden) {
        ready ||= player.lettersReady();
        if (ready && run.step(now - last, tick)) paint();
      }
      last = now;
      if (!run.done) frame = requestAnimationFrame(reveal);
    }
    const visibility = () => {
      last = performance.now();
      if (document.hidden) player.stopLetters();
    };
    document.addEventListener("visibilitychange", visibility);
    frame = requestAnimationFrame(reveal);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", visibility);
      player.stopLetters();
    };
  }, [run, speaker, player, paused, instant, volume]);

  return <span data-typed="" role="group" aria-label={text}>
    <span ref={visible} data-letters="" aria-hidden="true"/>
    <span ref={remaining} aria-hidden="true" style={{visibility:"hidden"}}/>
  </span>;
}
