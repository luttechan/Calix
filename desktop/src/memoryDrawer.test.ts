import { afterEach, describe, it, expect } from "vitest";
import { setLanguage, t } from "./i18n";
import { souvenirKeys } from "./PocketArt";
import { isUnlocked, samePreset, unseenPages, type Drawer, type Preset } from "./memoryTypes";
import { objectName, objects, pages, letters, titles, story } from "./memoryStories";

const basic:Drawer = {
  tray:[{id:"pencil"},{goal:"days",target:1,count:0}],pin:null,pressed:null,firstDay:null,seen:[],
  presets:{},current:{wallpaper:"original",lighting:"night",items:{},layout:{}},spring:null,
};
afterEach(()=>setLanguage("ko"));

describe("memory drawer",()=>{
  it("matches restored room slots across serialized key ordering and implicit defaults",()=>{
    const a:Preset={...basic.current,items:{rug:"soft",desk:"tiny"},layout:{rug:[3,-4],desk:[0,0]}};
    const b:Preset={...basic.current,items:{desk:"tiny",rug:"soft"},layout:{rug:[3,-4]}};
    expect(samePreset(a,b)).toBe(true);
    expect(samePreset(a,{...b,layout:{rug:[3,4]}})).toBe(false);
    expect(samePreset(a,{...b,lighting:"day"})).toBe(false);
    expect(samePreset(a,{...b,items:{rug:"soft"}})).toBe(false);
  });
  it("keeps unpublished chapters out of the drawer",()=>{
    expect(isUnlocked(basic,"cup")).toBe(false);
    expect(unseenPages(basic)).toBe(false);
    const drawer:Drawer={...basic,tray:[{id:"cup"}]};
    expect(unseenPages(drawer)).toBe(true);
    expect(unseenPages({...drawer,seen:["cup"]})).toBe(false);
    const spring={days:2,done:2,targets:[0,1,3],stop:null,stops:[],places:[],photo:null};
    expect(unseenPages({...basic,spring})).toBe(false);
    expect(unseenPages({...basic,spring:{...spring,days:3}})).toBe(true);
    expect(unseenPages({...basic,spring:{...spring,days:4,done:3}})).toBe(false);
  });
  it("pairs the artwork with every souvenir and localizes both readings",()=>{
    expect(new Set(souvenirKeys)).toEqual(new Set(Object.keys(objects)));
    for(const lang of ["en","ja","zh-Hans","zh-Hant"]){
      setLanguage(lang);
      for(const key of souvenirKeys) {
        expect(objectName(key)).not.toMatch(/[가-힣]/);
        expect(t(objects[key][1])).not.toMatch(/[가-힣]/);
      }
      for(const page of [...pages,...letters]){
        expect(t(titles[page])).not.toMatch(/[가-힣]/);
        for(const role of ["clone","gana"] as const) {
          const lines=story(page,role);
          expect(lines.length).toBeGreaterThan(2);
          for (const line of lines) expect(t(line)).not.toMatch(/[가-힣]/);
        }
      }
    }
  });
  it("keeps each companion's memories on her own route",()=>{
    for(const page of [...pages,"frame"] as const) {
      const a=story(page,"clone").join(" ");
      const b=story(page,"gana").join(" ");
      expect(a).not.toContain("가나");
      expect(b).not.toContain("클로네");
      expect(a).not.toEqual(b);
    }
  });
});
