import { earnedTitles, forms, finale, type Ledger } from "./orchardTitles";
import { produce } from "./orchardPets";
import { objects } from "./memoryStories";
import { expect, test } from "vitest";
import { available, fraction, growthFrames, outfits, resolveSlot, type Progress } from "./regaliaCatalog";
import { goals } from "./orchardMetrics";

test("all sets require every individual threshold, with hours measured in seconds", () => {
  expect(outfits).toHaveLength(20);
  expect(outfits.filter(o => o.pinnacle)).toHaveLength(2);
  const ids = [...outfits,...growthFrames].map(item => item.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const item of outfits) {
    const progress:Progress = {};
    for (const [key,n] of item.targets) progress[key] = n * goals[key][1];
    expect(available(item,progress)).toBe(true);
    for (const [key] of item.targets) {
      const short = {...progress,[key]:progress[key]! - 1};
      expect(available(item,short)).toBe(false);
      for (const slot of ["title","frame","nameplate"] as const) {
        expect(resolveSlot(slot,item.id,short)).toBe("");
        expect(resolveSlot(slot,item.id,progress)).toBe(item.id);
      }
    }
  }
  expect(fraction(["focused_seconds",100],{focused_seconds:180000})).toBe(.5);
});
test("old frames retain their slots and unknown saved ids never equip",()=>{
  expect(resolveSlot("frame","summit",{level:8})).toBe("summit");
  expect(resolveSlot("nameplate","summit",{level:30})).toBe("");
  expect(resolveSlot("title","afterlight",{level:30})).toBe("");
  expect(resolveSlot("title","not-a-reward",{level:30})).toBe("");
});

test("all earned stages, souvenirs and activities have distinct equippable title IDs", () => {
  const metrics = Object.fromEntries(Object.keys(goals).map(key=>[key,99_000_000]));
  const data = {
    ...metrics, level:30, grape:true, hyper:3, oath:3, departure:true, graduated:true, watered:true,
    bond:5, collection:828, collectionSize:828, furniture:712, craft:36, finds:30, equipment:70,
    interiors:{structure:14,paper:17,surface:17}, assignments:80, videos:100, terms:5, checklist:101,
    regions:["orchard","city","commute","river","library","overlook"],
    destinations:Array.from({length:30},(_,i)=>({id:"port-"+i, name:"port", title:"title", chapter:Math.floor(i/6), latin:"port"})),
    memories:Object.keys(objects), route:8, afterword:3, routeLength:8, relics:["lock","key"], qa_tester:false,
  } as Ledger;
  expect(forms.length).toBe(produce.length);
  expect(finale.length).toBe(data.routeLength);
  const earned=earnedTitles(data);
  const legacy={...data,collection:804,originalCollection:804};
  const collector=(ledger:Ledger)=>earnedTitles(ledger).some(row=>row.outfit.id==="home/catalog");
  expect(collector(data)).toBe(true);
  expect(collector(legacy)).toBe(true);
  expect(collector({...legacy,originalCollection:0})).toBe(false);
  expect(earned.filter(row=>row.outfit.storySet)).toHaveLength(16);
  const witness=earned.find(row=>row.outfit.id==="story/witness")!.outfit;
  expect(available(witness,{focused_seconds:5000*3600,shared_days:729})).toBe(false);
  expect(available(witness,{focused_seconds:5000*3600,shared_days:730})).toBe(true);
  expect(earnedTitles({...data,afterword:1,memories:[]}).some(row=>row.outfit.id==="story/negative")).toBe(false);
  expect(earnedTitles({...data,afterword:0,memories:["frame"]}).some(row=>row.outfit.id==="story/negative")).toBe(true);
  const ids=[...earned.map(row=>row.outfit.id),...outfits.map(item=>item.id)];
  expect(new Set(ids).size).toBe(195);
  expect(ids.length).toBe(195);
  expect(earned.filter(row=>row.group==="badge")).toHaveLength(35);
  expect(earned.filter(row=>row.group==="memories")).toHaveLength(21);
  for (let done=0;done<=data.routeLength;done++) {
    const rows=earnedTitles({...data,route:done,relics:[],graduated:false});
    expect(rows.filter(row=>/^story\/\d+$/.test(row.outfit.id))).toHaveLength(done);
    expect(rows.some(row=>row.outfit.id==="story/witness")).toBe(done===8);
    expect(rows.some(row=>row.outfit.id==="study/graduate")).toBe(false);
  }
});
