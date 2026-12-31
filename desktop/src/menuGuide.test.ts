import { afterEach, describe, expect, it, vi } from "vitest";
import { clipRect, inset, placeGuide } from "./guidePlacement";
import { available, markSeen, observeGuide, parseProgress, progress, setGuideEnabled } from "./guideProgress";
import { menuSteps, phrase } from "./guideSteps";

afterEach(() => vi.unstubAllGlobals());

describe("first visits", () => {
  it("offers tips to returning and migrated users independently of setup and study data", () => {
    const saved = new Map([
      ["calix-aurora-glass-v1", '{"enabled":true}'],
      ["study", '{"onboarding_complete":true,"minutes":300}'],
    ]);
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    });
    vi.stubGlobal("window", new EventTarget());
    const notify = vi.fn();
    const off = observeGuide(notify);
    for (const scope of ["main", "already-on-beta", "from-1x"]) {
      expect(available(scope, "home")).toBe(true);
      markSeen(scope, "home");
      markSeen(scope, "home");
      expect(available(scope, "home")).toBe(false);
      expect(available(scope, "calendar")).toBe(true);
      expect(parseProgress(saved.get("calix-menu-guide-v1:" + scope) ?? null)).toEqual({
        enabled: true, seen: ["home"],
      });
    }
    setGuideEnabled("main", false);
    expect(available("main", "calendar")).toBe(false);
    expect(available("from-1x", "calendar")).toBe(true);
    setGuideEnabled("main", true);
    expect(available("main","home")).toBe(false);
    setGuideEnabled("main", true, true);
    expect(available("main", "home")).toBe(true);
    expect(available("already-on-beta", "home")).toBe(false);
    expect(saved.get("study")).toBe('{"onboarding_complete":true,"minutes":300}');
    expect(saved.get("calix-aurora-glass-v1")).toBe('{"enabled":true}');
    expect(notify).toHaveBeenCalledTimes(3);
    off();
  });
  it("survives broken or unavailable preferences, without repeating a tip in the session", () => {
    expect(parseProgress("not-json")).toEqual({ enabled: true, seen: [] });
    expect(parseProgress('{"seen":[42,null,"planner","planner","not a page"]}').seen).toEqual(["planner"]);
    const fail = () => { throw new Error("quota"); };
    vi.stubGlobal("localStorage", {getItem: fail, setItem: fail});
    markSeen("private", "research");
    expect(progress("private").seen).toEqual(["research"]);
    expect(available("private", "research")).toBe(false);
  });
  it("keeps each tip short and offers real controls in all five languages", () => {
    for (const [id, steps] of Object.entries(menuSteps)) {
      expect(steps.length, id).toBeGreaterThan(0);
      expect(steps.length, id).toBeLessThanOrEqual(3);
      for (const step of steps) {
        expect(step.selector.trim(), id).not.toBe("");
        for (const lang of ["ko", "en", "ja", "zh-Hans", "zh-Hant"] as const) {
          const body = phrase(step.text, lang);
          expect(body.trim().length, id).toBeGreaterThan(0);
          expect(body.length, id + " " + body).toBeLessThan(125);
        }
      }
    }
  });
});

describe("placement", () => {
  it("uses only the visible area of the target and dismisses off-screen guides", () => {
    const row = {left: 500, top: 540, width: 500, height: 170};
    const scroll = {left: 0, top: 0, width: 780, height: 600};
    expect(clipRect(row, scroll)).toEqual({left: 500, top: 540, width: 280, height: 60});
    expect(clipRect(row, scroll, false, true)?.width).toBe(500);
    expect(clipRect({...row, top: 640}, scroll)).toBeNull();
  });
  it("keeps the panel and pointer inside the window without covering toolbar buttons", () => {
    const card = {width:316, height:182};
    for (const view of [{width:820,height:640},{width:1440,height:960}]) {
      for (const left of [0, 150, view.width/2, view.width-40]) {
        for (const top of [0, 25, view.height/2, view.height-40]) {
          const a = {left,top,width:40,height:40};
          const p = placeGuide(a,card,view);
          expect(p.left).toBeGreaterThanOrEqual(inset);
          expect(p.top).toBeGreaterThanOrEqual(inset);
          expect(p.left + card.width).toBeLessThanOrEqual(view.width-inset);
          expect(p.top + card.height).toBeLessThanOrEqual(view.height-inset);
          expect(p.top >= top + 40 || p.top + card.height <= top).toBe(true);
          expect(p.arrow).toBeGreaterThanOrEqual(12);
          expect(p.arrow).toBeLessThanOrEqual(card.width - 12);
        }
      }
    }
  });
});
