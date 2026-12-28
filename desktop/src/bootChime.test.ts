import { describe, expect, it } from "vitest";
import { chimeMaxBytes, chimeMaxSeconds, initialChime, inspectChimeFile, readChimeRecord } from "./bootChime";

describe("local startup sound", () => {
  it("defaults to the packaged 2.0 sound once per new installation", () => {
    const prefs=readChimeRecord(undefined);
    expect(prefs).toEqual({choice:"calix", enabled:true, volume:.5});
    prefs.volume=0;
    expect(readChimeRecord(undefined)).toEqual(initialChime);
    expect(initialChime.volume).toBe(.5);
  });
  it("keeps mute and zero volume and rejects invalid settings", () => {
    for (const choice of ["classic","calix"]) {
      const quiet={enabled:false,volume:0,choice};
      expect(readChimeRecord(quiet)).toEqual(quiet);
    }
    for (const bad of [null,[],{}, {...initialChime, choice:"https://example.org/"}, {...initialChime, enabled:1},
      ...[-1,1.1,Infinity,NaN,"0"].map(volume=>({...initialChime,volume}))]) {
      expect(()=>readChimeRecord(bad)).toThrow();
    }
  });
  it("only accepts audio, never takes external URLs or exposes extra keys", () => {
    const file={clip:new Blob(["sound"],{type:"audio/mpeg"}), label:"intro", seconds:chimeMaxSeconds};
    const valid={...initialChime,choice:"file",file};
    expect(readChimeRecord({...valid, path:"private", file:{ ...file,path:"private" }})).toEqual(valid);
    for (const bad of [undefined, {...file,clip:"https://example.org/"}, {...file,clip:new Blob(["x"])},
      {...file,clip:new Blob([],{type:"audio/wav"})}, {...file,seconds:10.01}, {...file,seconds:0}]) {
      expect(()=>readChimeRecord({...valid,file:bad})).toThrow();
    }
  });
  it("rejects an empty or oversized file before creating a player", async () => {
    for (const size of [0,chimeMaxBytes+1]) {
      await expect(inspectChimeFile({size} as File)).rejects.toThrow("size");
    }
  });
});
