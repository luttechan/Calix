import { describe, expect, it } from "vitest";
import { landing, sourcePose, staggerAt } from "./motionGeometry";

const box = {left:300,top:100,width:900,height:480};

describe("Aurora motion geometry", () => {
  it("does not defer the last item on long lists", () => {
    for (const n of [1, 3, 6, 90, 1000]) {
      const times = Array.from({length:n}, (_,i) => staggerAt(i,n));
      expect(times[0]).toBe(0);
      expect(times.at(-1)).toBeLessThanOrEqual(195);
      expect(times).toEqual([...times].sort((a,b)=>a-b));
      expect(staggerAt(n+1,n)).toBe(times.at(-1));
      expect(staggerAt(n-1,n,true)).toBe(0);
    }
  });
  it("keeps the motion small without an anchor or for compact lists", () => {
    expect(sourcePose(box, {...box,width:0})).toEqual(sourcePose(box));
    expect(sourcePose(box, box).x).toBe(0);
    for (const slim of [false,true]) {
      const pose=sourcePose(box,{left:-32000,top:9800,width:42,height:36},slim);
      expect(pose.x).toBeLessThan(0);
      expect(pose.y).toBeGreaterThan(0);
      expect(Math.hypot(pose.x,pose.y)).toBeLessThan((slim?22:176)+1);
    }
  });
  it("mirrors direction, avoiding sideways motion on a compact display", () => {
    for (const kind of ["sheet","line","tool","pane"] as const) {
      const previous=landing(kind,-1,box);
      const next=landing(kind,1,box);
      expect(previous.x+next.x).toBe(0);
      expect(previous.duration).toBe(next.duration);
      expect(landing(kind,1,box,true).x).toBe(0);
      expect(landing(kind,-1,box,true).duration).toBeLessThan(next.duration);
    }
  });
});
