import { afterEach, expect, it, vi } from "vitest";
import { MenuAudio, supportsWorkshop } from "./menuAudio";
import { menuClips, workshopStart } from "./menuClips";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function workshop(local = false, duration = local ? 5.56 : 19.56) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const starts: number[][] = [];
  class Gain {
    gain = { value: 0, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {} };
    connect() { return this; }
    disconnect() {}
  }
  class Context {
    state = "running";
    currentTime = 0;
    createGain() { return new Gain(); }
    createBufferSource() {
      return {
        connect: (gain: Gain) => gain, disconnect() {}, stop() {},
        start(_: number, offset: number, length: number) {
          starts.push([Math.round(offset * 1000), Math.round(length * 1000)]);
        },
      };
    }
    async close() {}
  }
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
  vi.stubGlobal("document", { hidden: false, documentElement: { hasAttribute: () => false } });
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("AudioContext", Context);
  vi.stubGlobal("OfflineAudioContext", class { async decodeAudioData() { return { duration }; } });
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
  const audio = new MenuAudio(local);
  audio.enter();
  await vi.advanceTimersByTimeAsync(1);
  return { audio, starts };
}

it("uses the appended bank only on compatible stable Companion releases", () => {
  for (const v of [undefined, "1.0.2", "1.0.3", "1.0.4-rc", "0.9.8", "1.0"]) expect(supportsWorkshop(v)).toBe(false);
  for (const v of ["1.0.4", "1.0.10", "1.1.0", "2.0.0"]) expect(supportsWorkshop(v)).toBe(true);
  const legacy = Object.values(menuClips).filter(([start]) => start < workshopStart);
  expect(legacy).toHaveLength(68);
  expect(Math.max(...legacy.map(([start, length]) => start + length))).toBeLessThan(workshopStart);
});

for (const local of [false, true]) {
  const base = local ? 0 : workshopStart;
  const bank = local ? "Aurora" : "Companion";
  it.each([
    ["success", 1340, 1100], ["stay", 3640, 690], ["downgrade", 4400, 1090], ["break", 2510, 1060],
  ] as const)(bank + " plays one charge and only the committed %s cue", async (kind, offset, length) => {
    const { audio, starts } = await workshop(local);
    const finish = audio.startWorkshop("fuse", true);
    expect(starts).toEqual([[base + 70, 1200]]);
    finish?.(kind);
    finish?.("success");
    expect(starts).toEqual([[base + 70, 1200], [base + offset, length]]);
    expect(fetch).toHaveBeenCalledTimes(1);
    audio.leave();
  });
  it(bank + " keeps the short star animation and skips charging for reduced motion", async () => {
    const { audio, starts } = await workshop(local);
    audio.startWorkshop("star_up", true)?.("stay");
    audio.startWorkshop("star_up", false)?.("success");
    expect(starts).toEqual([[base + 810, 460], [base + 3640, 690], [base + 1340, 1100]]);
    audio.leave();
  });
}

it("drops results after failure, navigation, mute, privacy mode and loss of visibility", async () => {
  const { audio, starts } = await workshop();
  const failed = audio.startWorkshop("fuse", false);
  failed?.();
  failed?.("break");
  const closed = audio.startWorkshop("fuse", false);
  audio.cancelWorkshop();
  closed?.("downgrade");
  const mute = audio.startWorkshop("star_up", false);
  audio.setVolume(0);
  expect(audio.startWorkshop("fuse", true)).toBeUndefined();
  audio.setVolume(60);
  mute?.("success");
  const hidden = audio.startWorkshop("star_up", false);
  audio.leave();
  audio.enter();
  hidden?.("stay");
  await vi.advanceTimersByTimeAsync(1);
  vi.stubGlobal("document", { hidden: false, documentElement: { hasAttribute: () => true } });
  expect(audio.startWorkshop("fuse", true)).toBeUndefined();
  expect(starts).toEqual([]);
  audio.leave();
});

it("cannot play past the end of an old cached menu bank", async () => {
  const { audio, starts } = await workshop(false, 13.606);
  audio.startWorkshop("fuse", true)?.("success");
  expect(starts).toEqual([]);
  audio.leave();
});
