import { describe, expect, it } from "vitest";
import {defaults, effective, residents, visiblePreferences, reconcile, inHours, installLink, availableBuddy, migrate, routeOf, type Preferences} from "./policy";

const gen="abcde123".repeat(4);
const probe={state:"verified",generation:gen} as const;
const saved: Preferences = {...defaults, buddy:"1",theme:"cottage", migrated:true};
function transition(data:Preferences, state:"verified"|"unavailable"|"outdated"|"missing", generation=gen){
  return {...data,...reconcile(data,{state,generation})};
}

describe("Companion installation",()=>{
  it("does not switch assistants on install or copy themes twice",()=>{
    const after=transition(saved,"verified");
    expect(after).toMatchObject({assistant:"fruit",buddy:"1",companionTheme:"cottage", generation:gen});
    expect(transition({...after,theme:"orchard"},"verified").companionTheme).toBe("cottage");
    expect(availableBuddy(after,22,true)).toBe("1");
  });
  it("requires a native proof for the local device",()=>{
    const p:Preferences={...saved,assistant:"gana"};
    for(const state of ["unknown","missing","unavailable","outdated","unlinked"] as const){
      expect(effective(p,state,false)).toBe("fruit");
    }
    expect(effective(p,"verified",true)).toBe("off");
    expect(effective(p,"verified",false)).toBe("lisette");
    expect(effective(p,"verified",false,true)).toBe("gana");
    expect(installLink({...p,disconnected:true},probe)).toBe("unlinked");
  });
  it("keeps the local cast and room while waiting for a matching Companion",()=>{
    for (const assistant of ["clone", "lisette", "gana", "fruit", "off"] as const) {
      const p:Preferences={...saved,assistant,generation:gen,companionTheme:"cottage"};
      const waiting=transition(p,"outdated","");
      expect(waiting).toEqual(p);
      expect(installLink(p,{state:"outdated",generation:""})).toBe("outdated");
      expect(transition(waiting,"verified")).toEqual(p);
      expect(effective(p,"verified",false,true)).toBe(assistant);
    }
  });
  it("preserves a desired character across outages but accepts a new selection",()=>{
    const p:Preferences={...saved,assistant:"clone",generation:gen};
    const failed=transition(p,"unavailable");
    expect(failed.assistant).toBe("clone");
    expect(transition(failed,"verified").assistant).toBe("clone");
    expect(transition({...failed,assistant:"off"},"verified").assistant).toBe("off");
    const absent=transition(p,"missing");
    expect(transition(absent,"verified").assistant).toBe("fruit");
    expect(transition(p,"verified","9".repeat(32)).assistant).toBe("fruit");
    expect(transition({...p,assistant:"off"},"missing").assistant).toBe("off");
  });
  it("does not infer a locked fruit from a preview, or lose the previous buddy",()=>{
    expect(availableBuddy(saved,0,true)).toBe("0");
    expect(availableBuddy({...saved,buddy:"grape"},2,false)).toBe("0");
    expect(availableBuddy({...saved,buddy:"grape"},2,true)).toBe("grape");
  });
  it("keeps a private resident out of unpatched profiles and legacy imports",()=>{
    const p:Preferences={...saved,resident:"gana",assistant:"gana"};
    expect(residents(false)).toEqual(["clone","lisette"]);
    expect(residents(true)).toEqual(["clone","gana","lisette"]);
    expect(visiblePreferences(p,false)).toMatchObject({resident:"lisette",assistant:"lisette"});
    expect(visiblePreferences(p,true)).toBe(p);
    expect(p.resident).toBe("gana");
    expect(visiblePreferences({...p,resident:"clone"},false)).toMatchObject({assistant:"lisette",resident:"clone"});
    expect(visiblePreferences({...p,assistant:"lisette"},false)).toMatchObject({assistant:"lisette",resident:"lisette"});
    for(const actor of ["custom","gana"]){
      expect(migrate(defaults,{hidden:false,actor,buddy:null},1,false)).toMatchObject({resident:"lisette",assistant:"lisette"});
    }
  });
  it("honours explicit legacy choices and re-imports idempotently",()=>{
    const data={...defaults,...migrate(defaults,{hidden:true,actor:"custom",buddy:"1"},1,false,true)};
    expect(data).toMatchObject({assistant:"off",resident:"gana",buddy:"1"});
    expect(migrate(data,{hidden:false,actor:"clone",buddy:"0"},1,false)).toEqual({});
    expect(migrate(defaults,{hidden:false,actor:null,buddy:null},1,false).assistant).toBe("fruit");
  });
  it("rolls over midnight, without unlocking a route by URL",()=>{
    expect(inHours("23:00","08:30",45)).toBe(true);
    expect(inHours("23:00","08:30",510)).toBe(false);
    expect(inHours("10:00","10:00",601)).toBe(false);
    expect(inHours("09:00","18:00",540)).toBe(true);
    expect(routeOf("story")).toBe("story");
    expect(routeOf("story/../a")).toBeUndefined();
  });
});
