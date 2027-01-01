import { afterEach, describe, expect, it, vi } from "vitest";
import { LetterRun, glyphs, spoken, interval } from "./typewriter";
import { LetterSounds, timbre } from "./letterSounds";

describe("dialogue timing", () => {
  it("uses displayed characters, including composed Hangul and accents", () => {
    expect(glyphs("가가e\u0301👩‍🚀")).toEqual(["가","가","e\u0301","👩‍🚀"]);
    expect(glyphs("「……네! 2일? はい.」").filter(spoken)).toEqual(["네","2","일","は","い"]);
    expect(interval("…")).toBeGreaterThan(interval("가"));
    expect(interval(" ")).toBeLessThan(interval("가"));
  });

  it("plays each spoken grapheme once and does not catch up after a stall", () => {
    const run = new LetterRun("가… 나 7!");
    const sounds:string[] = [];
    const tick = (unit:string) => sounds.push(unit);
    expect(run.step(8000,tick)).toBe(true);
    expect(run.offset).toBe(1);
    expect(run.step(0,tick)).toBe(false);
    for(let i=0;i<100;i++) run.step(16,tick);
    expect(sounds).toEqual(["가","나","7"]);
    expect(run.offset).toBe(run.text.length);
    expect(run.done).toBe(true);
  });

  it("finishes the entire line without queuing skipped notes", () => {
    const run = new LetterRun("오늘도 수고했어.");
    const play = vi.fn();
    run.step(42,play);
    run.finish();
    expect(run.offset).toBe(run.text.length);
    expect(run.step(100,play)).toBe(false);
    expect(play).toHaveBeenCalledTimes(1);
    expect(new LetterRun("").done).toBe(true);
  });

  it("keeps each speaker's voice across episode, graduation and reunion IDs", () => {
    expect(timbre("클로네")).toBe(timbre("clone"));
    expect(timbre("가나")).toBe(timbre("gana"));
    expect(timbre("리제트")).toBe(timbre("lisette"));
    expect(timbre("리제")).toBe(timbre("lisette"));
    expect(timbre("과거의 나")).toBe(timbre("player"));
    expect(timbre("player")).not.toEqual(timbre("gana"));
    expect(new Set(["클로네","리제트","가나"].map(id=>timbre(id).start)).size).toBe(3);
    expect(timbre("").gain).toBeLessThan(timbre("가나").gain);
  });
});

describe("dialogue sound bank", () => {
  afterEach(()=>vi.unstubAllGlobals());
  it("shares decoding, cancels stale callbacks and respects quiet scenes", async () => {
    let quiet = false;
    const doc = {hidden:false, documentElement:{hasAttribute:()=>quiet}};
    vi.stubGlobal("document",doc);
    const fetch = vi.fn(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)}));
    vi.stubGlobal("fetch",fetch);
    const start = vi.fn(), stop = vi.fn();
    const gain = {gain:{value:0,cancelAndHoldAtTime:vi.fn(),linearRampToValueAtTime:vi.fn()},connect:vi.fn()};
    const ctx = {
      state:"running", currentTime:1, decodeAudioData:vi.fn(async()=>({})),
      createBufferSource:()=>({start,stop,playbackRate:{value:1},connect:()=>gain}),
      createGain:()=>gain,
    };
    const sound = new LetterSounds(ctx as unknown as AudioContext, {} as AudioNode);
    sound.tick("가나",0,0);
    quiet=true;
    sound.tick("가나",0);
    quiet=false;
    doc.hidden=true;
    sound.tick("가나",0);
    expect(fetch).not.toHaveBeenCalled();
    doc.hidden=false;
    expect(sound.ready()).toBe(false);
    expect(sound.ready()).toBe(false);
    sound.tick("클로네",0);
    sound.stop();
    await new Promise(r=>setTimeout(r,0));
    expect(start).not.toHaveBeenCalled();
    expect(sound.ready()).toBe(true);
    sound.tick("리제트",1);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(ctx.decodeAudioData).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledWith(1,timbre("리제트").start,.036);
    sound.stop();
    sound.stop();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(gain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0,1.004);
  });
});
