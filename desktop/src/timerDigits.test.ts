import { describe, expect, it } from "vitest";
import { displayTime, resolveFace, segmentCode, segmentPath, timerFaces } from "./timerDigits";

describe("study numerals",()=>{
  it("retains a valid explicit theme across UI changes and ignores invalid settings",()=>{
    for(const item of timerFaces)expect(resolveFace(item.id,true)).toBe(resolveFace(item.id,false));
    expect(new Set(timerFaces.map(f=>f.id)).size).toBe(9);
    expect(resolveFace("old",true)).toBe("dots");
    expect(resolveFace(null,false)).toBe("grotesk");
  });
  it("handles free study, hours and a changing number of digits without misreading non-times",()=>{
    for(const stamp of ["00:00","05:00","59:59","1:00:00","103:02:01"])expect(displayTime(stamp)).toBe(true);
    for(const stamp of ["","준비","03：12","02:3","1:34:13:22"," _ "])expect(displayTime(stamp)).toBe(false);
  });
  it("maps the ten digits to separate valid LCD masks",()=>{
    const numbers=Array.from({length:10},(_,i)=>segmentCode(String(i)));
    expect(new Set(numbers).size).toBe(10);
    expect(numbers.map(x=>x.length)).toEqual([6,2,5,5,4,5,6,3,7,6]);
    expect(segmentPath.length).toBe(7);
    expect(numbers.every(x=>/^[a-g]+$/.test(x))).toBe(true);
    expect(segmentCode(":")).toBe("");
  });
});
