import {afterEach,expect,it} from "vitest";
import {tile} from "./CraftArt";
import {sets,consumed,fillPatterns} from "./fusionText";
import {setLanguage,t} from "./i18n";

afterEach(()=>setLanguage("ko"));
it("keeps the chosen pattern first without exceeding stock",()=>{
  const pool=[{id:"ink"},{id:"fish"},{id:"clock"}], stock={ink:1,fish:4,clock:1};
  const tray=fillPatterns(pool,stock,["clock"]);
  expect(tray).toEqual(["clock","fish","fish"]);
  expect(consumed(tray,"fish")).toBe(2);
  expect(fillPatterns(pool,{ink:1,clock:1},[])).toEqual(["ink","clock"]);
  expect(stock.fish).toBe(4);
});
it("draws 32 independent tiles with contained pixel runs",()=>{
  const sprites=Object.keys(sets).flatMap(k=>["desk","floor","rug","wall"].map(s=>"craft-"+k+"-"+s));
  sprites.push("seedling","tiny-aquarium","peach-rug","record-player","ribbon-lamp","cocoa-stove","paper-clock","cocoa-shelf");
  const unique=new Set();
  for(const id of sprites){
    const shapes=tile(id)!;
    expect(shapes.length).toBeGreaterThanOrEqual(5);
    for(const [color,d] of shapes){
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
      for(const [,x,y,width] of d.matchAll(/M(\d+) (\d+)h(\d+)/g)){
        if(+x + +width >40 || +y>=40) throw new Error(id);
      }
    }
    unique.add(JSON.stringify(shapes));
  }
  expect(unique.size).toBe(32);
  expect(tile("missing")).toBeUndefined();
});
it("localizes every set and action",()=>{
  for(const lang of ["en","ja","zh-Hans","zh-Hant"]){
    setLanguage(lang);
    for(const label of ["합성 공방","합성하기","도안 파괴","승급","세트 미리보기",...Object.values(sets).map(([name])=>name)])
      expect(t(label)).not.toMatch(/[가-힣]/);
  }
});
