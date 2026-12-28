import { describe,expect,it } from "vitest";
import { fraction,slotAt,weekLoad,focusRatio } from "./deskData";
describe("desktop readouts",()=>{
  it("groups by Korean day across midnight and New Year",()=>{
    const {week,peak,total}=weekLoad([
      {due_at:"2026-12-30T14:59:59Z"},
      {due_at:"2026-12-30T15:00:00Z"},
      {due_at:"2026-12-31T14:59:59Z"},
      {due_at:"2026-12-31T15:00:00Z"},
      {due_at:"2027-01-06T14:59:59Z"},
      {due_at:"2027-01-06T15:00:00Z"},{},{due_at:"not a date"},
    ],"2026-12-31");
    expect(week.map(s=>s.count)).toEqual([2,1,0,0,0,0,1]);
    expect(week[0]).toMatchObject({day:31,weekDay:3});
    expect(week[6]).toMatchObject({key:"2027-01-06",day:6});
    expect(peak).toBe(2);expect(total).toBe(4);
  });
  it("does not fabricate a ratio when there is no underlying data",()=>{
    expect(fraction(null,4.5)).toBe(0);expect(fraction(0,0)).toBe(0);
    expect(fraction(17,16)).toBe(1);
    expect(fraction(3.5,4)).toBe(.875);
    expect(fraction(7,Number.NaN)).toBe(0);
  });
  it("keeps the entered class on the chosen weekday across zoom levels",()=>{
    for(const unit of [49,60,96,123.5]){
      expect(slotAt(3,2.3*unit,unit,8*60,19*60))
        .toEqual({day:3,start_time:"10:15",end_time:"11:45"});
    }
    expect(slotAt(0,2000,60,480,1440)).toEqual({day:0,start_time:"23:45",end_time:"23:59"});
    expect(slotAt(7,800,60,480,1140)).toBeUndefined();
    expect(slotAt(1,100,0,480,1140)).toBeUndefined();
    expect(slotAt(1,NaN,60,480,1140)).toBeUndefined();
  });
  it("renders timer progress from the shared counter, never a second clock",()=>{
    expect(focusRatio(1500,1500)).toBe(0);expect(focusRatio(375,1500)).toBe(.75);
    expect(focusRatio(0,1500)).toBe(1);expect(focusRatio(30,0)).toBe(.5);
  });
});
