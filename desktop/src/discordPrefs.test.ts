import { describe, it, expect } from "vitest";
import { defaults, parsePreference, cardFor, messages, pictures, sessionFor, visible } from "./discordPrefs";
import { focusOrigin } from "./focusState";
import { statusLine } from "./discordPrefs";
import { produce } from "./orchardPets";
import activity from "./discordActivity.json";

const focus = {running:true, finished:false, phase:"focus", mode:"pomodoro"} as const;
describe("Discord profile privacy", () => {
  it("opts in only with the saved boolean and two allowed choices", () => {
    for(const raw of [null, "{", "true", "[]", "null", JSON.stringify({...defaults,enabled:"yes"}),
      JSON.stringify({...defaults,enabled:true,picture:"url"}),JSON.stringify({...defaults,enabled:true,message:"not selected"})]) {
      expect(parsePreference(raw)).toEqual(defaults);
    }
    for(const picture of pictures) for(const message of messages) {
      const cfg = {...defaults,enabled:true,picture,message};
      expect(parsePreference(JSON.stringify({...cfg,title:"private"}))).toEqual(cfg);
    }
  });
  it("does not publish a previous Gana choice before or after losing access", () => {
    const cfg = {...defaults, enabled:true, picture:"gana", message:"gana"} as const;
    expect(visible(cfg,false)).toEqual({...defaults,enabled:true});
    expect(visible(cfg,true)).toEqual(cfg);
    expect(visible({...cfg,picture:"orchard"},false).picture).toBe("orchard");
    expect(visible({...cfg,message:"study"},false).message).toBe("study");
  });
  it("does not send private session or account data", () => {
    const state = {...focus, activity:"Private class", source_id:"internal", elapsed:100, session_id:"sensitive", anki:true};
    const setting = {...defaults, enabled:true, nickname:"private", picture:"clone", message:"clone"} as const;
    expect(cardFor(setting,false,state,"ko")).toEqual({picture:"clone",message:"clone",session:"pomodoro",language:"ko",kind:"anki"});
  });
  it("clears the session line during breaks, pauses, naps and on completion", () => {
    for(const timer of [null, undefined, {...focus,running:false}, {...focus,finished:true},
      {...focus,phase:"break" as const}, {...focus,napping:true}]) expect(sessionFor(timer)).toBeNull();
    expect(sessionFor(focus)).toBe("pomodoro");
    expect(sessionFor({...focus,mode:"free"})).toBe("focus");
  });
  it("exposes only the course field, keeps an elapsed clock and uses actual growth",()=>{
    const prepared={...defaults,enabled:true,showSubject:true};
    const state={...focus,study_subject:"인류학, 문화",study_kind:"review" as const,
      source_id:"private-key",activity:"숨길 과제 제목",session_id:"private",notes:"비고"};
    const since=focusOrigin({...focus,elapsed:256, elapsed_ms:256600},1800000000900);
    const card=cardFor(prepared,false,state,"ko",{tier:1,grape:true},since);
    expect(card).toEqual({picture:"calix_logo",message:"aurora",session:"pomodoro",language:"ko",
      kind:"review",subject:"인류학, 문화",since:1799999744,level:2});
    expect(statusLine(card)).toBe("인류학, 문화 / 복습  |  Lv. 2 바나나");
    expect(statusLine(cardFor(prepared,false,null,"ko",{tier:29,grape:false}))).toBe("Lv. 30 Calix Omnium");
    expect(statusLine(cardFor(prepared,false,null,"ko",{tier:0,grape:true}))).toBe("Lv. 1 포도");
    expect(statusLine(cardFor(prepared,false,null,"ko",{tier:40,grape:false}))).toBe("");
    expect(activity.ko.ranks.slice(1)).toEqual(produce);
    expect(cardFor(prepared,false,state,"ko",null,since,true).subject).toBeUndefined();
    expect(cardFor(defaults,false,state,"ko").subject).toBeUndefined();
    for (const paused of [{...state,running:false},{...state,napping:true},{...state,finished:true},{...state,phase:"break" as const}]) {
      expect(cardFor(prepared,false,paused,"ko",null,since)).toEqual({picture:"calix_logo",message:"aurora",session:null,language:"ko"});
      expect(focusOrigin({...paused,elapsed:30},1800000000000)).toBeUndefined();
    }
    const privatePrefs={...defaults,showTime:false,showLevel:false};
    const limited=cardFor(privatePrefs,false,state,"ko",{tier:3,grape:false},since);
    expect(limited.since).toBeUndefined();
    expect(limited.level).toBeUndefined();
    expect(limited.subject).toBeUndefined();
  });
  it("refuses spoofed images, titles, decks, links and malformed settings",()=>{
    const pref={...defaults,enabled:true,showSubject:true};
    const saved=JSON.stringify({...pref,showSubject:"yes",showLevel:1});
    expect(parsePreference(saved)).toEqual({...pref,showSubject:false,showLevel:false});
    for(const key of ["picture","message"]) expect(parsePreference(JSON.stringify({...pref,[key]:"developer"}))).toEqual(defaults);
    for(const course of ["", "a@b", "WWW.site", "file://private", "class\nnotes", "\\private", "study\u202eX", "<#1234>", "discord.gg/sample"]) {
      expect(cardFor(pref,false,{...focus,study_subject:course},"ko").subject).toBeUndefined();
    }
    const generic={...focus,study_subject:"과목명",activity:"PRIVATE"};
    for (const state of [{...generic,anki:true}, {...generic,source:"library" as const}]) {
      expect(cardFor(pref,false,state,"ko").subject).toBeUndefined();
    }
    for(const language of Object.keys(activity) as (keyof typeof activity)[]){
      for(let tier=0;tier<30;tier++){
        const card=cardFor(pref,false,{...focus,study_subject:"課程".repeat(50)},language,{tier,grape:false});
        expect(card.subject).toMatch(/…$/);
        expect(new TextEncoder().encode(statusLine(card)).length).toBeLessThanOrEqual(128);
        expect(statusLine(card)).not.toContain("undefined");
      }
    }
  });
  it("publishes only applied text and preserves the live status", () => {
    const parsed = parsePreference(JSON.stringify({...defaults,enabled:true,message:"custom",custom:"  한 장   더!  <3 "}));
    expect(parsed.custom).toBe("한 장 더! <3");
    const card = cardFor(parsed, false, {...focus,anki:true,study_subject:"Private",activity:"Private"} as typeof focus, "ko", {tier:29,grape:false},1800000000);
    expect(card.custom).toBe(parsed.custom);
    expect(card.subject).toBeUndefined();
    expect(statusLine(card)).toBe("Anki  |  Lv. 30 Calix Omnium");
    expect(cardFor({...parsed,message:"gana",picture:"gana"},false,null,"en"))
      .toEqual({picture:"calix_logo", message:"aurora", session:null, language:"en"});
    expect(cardFor({...parsed,message:"read"},true,null,"en")).not.toHaveProperty("custom");
    expect(parsePreference(JSON.stringify({...parsed,message:"read"}))).not.toHaveProperty("custom");
    expect(cardFor(parsed,false,null,"ar").custom).toBe(parsed.custom);
    expect(JSON.stringify(card)).not.toContain("Private");
  });
  it("never turns invalid text, stale drafts or private captions into activity", () => {
    for (const custom of [undefined, {}, "", 45, "a", "   ", "a\nB", "abcd\u202Ehi", "not@here",
      "https://test", "WWW.EXAMPLE", "Discord.gg/path", "<#123>", "A\\B", "가".repeat(43),
      "Coding away at Lutein Studio ♡", ...Object.values(activity).map(a => a.gana)]) {
      const pref = {...defaults,enabled:true,message:"custom",custom};
      expect(parsePreference(JSON.stringify(pref))).toEqual(defaults);
      if (typeof custom === "string") {
        const safe = cardFor({...pref, message:"custom", custom}, false, null, "ko");
        expect(safe.message).toBe("aurora");
        expect(safe).not.toHaveProperty("custom");
      }
    }
    for (const custom of ["📚".repeat(32), "공부 중 👩‍🎓", "المكتبة", "Văn học", "il y a 3 jours", "C++ <3"]) {
      const pref = {...defaults,message:"custom",custom};
      expect(parsePreference(JSON.stringify(pref))).toEqual(pref);
    }
  });
  it("always uses complete local labels, with no external links",()=>{
    for (const page of Object.values(activity)) {
      for (const key of [...messages,"pomodoro","focus"] as const) {
        expect(page[key].length).toBeGreaterThan(1);
        expect(new TextEncoder().encode(page[key]).length).toBeLessThanOrEqual(128);
        expect(page[key]).not.toMatch(/\/\/|@|[\x00-\x1F]/);
      }
    }
  });
});
