import { describe, expect, it } from "vitest";
import data from "../../asset/calendar/kr_public_holidays.json";
import { dayInk, weekdayInk } from "./calendarInk";
import { monthGrid } from "./dates";

describe("calendar date ink",()=>{
  const holidays={...data.years["2026"],...data.years["2027"]};
  it("does not color weekdays or a commemorative date without a holiday",()=>{
    expect(dayInk("2026-12-24",holidays)).toBeUndefined();
    expect(dayInk("2024-06-27",{})).toBeUndefined();
    expect(dayInk("",holidays)).toBeUndefined();
  });
  it("keeps a Monday-first header aligned including a month starting on Sunday",()=>{
    const days=monthGrid("2026-11").slice(0,7);
    expect(days[6]).toBe("2026-11-01");
    expect(days.map(d=>dayInk(d,{}))).toEqual(days.map((_,i)=>weekdayInk(i)));
    expect(dayInk("2026-12-26",holidays)).toBe("saturday");
    expect(dayInk("2026-12-27",holidays)).toBe("sunday");
  });
  it("gives holidays and observed dates precedence including the January spillover",()=>{
    for(const key of ["2026-12-25","2026-08-15","2026-08-17","2026-03-01","2026-03-02","2027-01-01"])
      expect(dayInk(key,holidays)).toBe("holiday");
    expect(dayInk("2026-12-26",{...holidays,"2026-12-26":"창립일"})).toBe("holiday");
    expect(dayInk("2026-08-15",{})).toBe("saturday");
    expect(dayInk("2026-12-25",{})).toBeUndefined();
  });
});
