import { expect, test } from "vitest";
import { feedPreview, stageProgress } from "./stageProgress";
import { appliedPower, collected, materialOptions, starRecipe, upgradeAvailability, type Stars } from "./starUpgrades";

const demo: Stars = {
  site: "orchard", maxStars: 10, rev: 4, result: null,
  bonuses: { weapon: 15, trinket: 10, desk: 5, floor: 10, rug: 5, wall: 5 },
  levels: { rug: 1, light: 10 }, active: "library",
  sites: [{ id: "orchard", name: "새싹 과수원", band: 0, unlocked: true, materials: [
    {id: "orchard/0", name: "꽃사과 씨앗", count: 3, chance: 80, cap: 3, until: 3},
    {id: "orchard/1", name: "새벽 꿀방울", count: 0, chance: 35, cap: 5, until: 1},
  ] }],
  minutes: 30, recent: { id:"study", site:"orchard", rolls:2, wins:[2,0] },
  plans: {
    rug: { site: "orchard", basic:"orchard/0", chance:95, attempt:1, until:2, raiseIn:1, nextChance:100, previous:false, costs: {"orchard/0":2, "orchard/1":1}, level:1, growth:0, stage:0 },
    light: { site: "orchard", basic:"orchard/0", chance:95, attempt:1, until:2, raiseIn:1, nextChance:100, previous:false, costs: {"orchard/0":1}, level:1, growth:0, stage:0 },
    desk: { site: "orchard", basic:"orchard/0", chance:95, attempt:1, until:2, raiseIn:1, nextChance:100, previous:false, costs: {"orchard/0":3}, level:1, growth:0, stage:0 },
    wall: { site: "end-8", basic:"end-8/0", chance:95, attempt:1, until:2, raiseIn:1, nextChance:100, previous:false, costs: {"end-8/0":1}, level:0, growth:0, stage:8 },
  }
};

test("a preview requires the full recipe and does not reveal undiscovered items", () => {
  expect(starRecipe(demo, "rug").ready).toBe(false);
  expect(starRecipe(demo, "desk").ready).toBe(true);
  expect(starRecipe(demo, "light")).toMatchObject({ ready:false, max:true });
  expect(starRecipe(demo, "wall")).toMatchObject({ ready:false, source:undefined, costs:[] });
  expect(starRecipe(demo, "missing").ready).toBe(false);
  const broken = {...demo, plans:{ desk:{...demo.plans.desk, costs:{"orchard/0":1, "orchard/2":1}} }};
  expect(starRecipe(broken,"desk").ready).toBe(false);
});

test("upgrade uses quoted odds and the exact base material, including a guaranteed retry", () => {
  const quote = (overrides: Partial<Stars["plans"][string]>) =>
    starRecipe({ ...demo, plans: { desk: { ...demo.plans.desk, ...overrides } } }, "desk");
  expect(quote({chance:1,attempt:2,until:49,raiseIn:3,nextChance:2})).toMatchObject({
    ready:true, basic:{id:"orchard/0"}, plan:{chance:1,attempt:2,until:49,raiseIn:3,nextChance:2}
  });
  expect(quote({chance:100,attempt:50,until:1,raiseIn:0}).ready).toBe(true);
  expect(quote({chance:65,attempt:5,until:2,previous:true}).ready).toBe(true);
  for (const invalid of [{basic:"wrong"}, {chance:0}, {chance:101}, {chance:25.5},
    {until:0}, {until:1}, {chance:100}, {attempt:0}, {costs:{"orchard/0":1.5}},
    {raiseIn:0}, {raiseIn:2}, {nextChance:95}, {nextChance:101}, {nextChance:99}]) {
    expect(quote(invalid).ready).toBe(false);
  }
});

test("collection shows only the most recent wins, not the balance or next area", () => {
  const last = collected({...demo, site: "library"});
  expect(last?.site.id).toBe("orchard");
  expect(last?.items.map(x=>[x.part.id,x.amount])).toEqual([["orchard/0",2]]);
  expect(collected({...demo, recent:null})).toBeUndefined();
  expect(collected({...demo, recent:{id:"0",site:"unknown",rolls:1,wins:[]}})).toBeUndefined();
});

test("one star is a tenth of the benefit of each occupied slot", () => {
  const item = {id:"x", name:"꽃잎", en:"Petal", color:"#fff", rarity:"common", condition:"start", target:0} as const;
  const keys = Object.keys(demo.bonuses) as (keyof Stars["bonuses"])[];
  const power = (n: number) => keys.reduce((total,slot)=>total + appliedPower(demo, {...item,slot}, n),0);
  expect(power(0)).toBe(0);
  expect(power(1)).toBe(5);
  expect(power(10)).toBe(50);
  expect(power(11)).toBe(50);
  expect(appliedPower(demo,{...item,slot:"rug"},1)).toBe(0.5);
});

test("migrated growth affects only the stage and does not double count in the feed preview", () => {
  const rewards = { current: 32800, growth: 32899.99, tierCredit: 1297, stageGrowth: 34196.99,
    next: 34200, tier: 19, earnedTier: 19, free: 1, balance: 5, foodGrowth: 3 };
  expect(stageProgress(rewards).remaining).toBe(3.01);
  expect(feedPreview(rewards,2)).toEqual({free:1, cost:1, gain:6, left:3, toNext:2});
  expect(feedPreview({...rewards,growth_penalty:.01},1).toNext).toBe(1);
  expect(feedPreview({...rewards,tier:20},1).toNext).toBe(0);
});

function finalPlan(): Stars {
  const data = structuredClone(demo);
  data.levels.wall = 9;
  data.plans.wall.bundle = "10/0";
  data.plans.wall.costs["end-8/5"] = 1;
  data.bundles = {"10/0": [[272,119], [238,104]]};
  for (const [i, n] of [272,119].entries()) data.sites[0].materials[i].count = n;
  data.sites.push({id:"early", name:"early", band:1, unlocked:true, materials:
    data.sites[0].materials.map((m, i) => ({...m, id:"early/"+i, count:0}))});
  return data;
}

test("a missing final region never silently spends early materials", () => {
  const data = finalPlan();
  expect(starRecipe(data,"wall")).toMatchObject({ready:false, costs:[]});
  expect(upgradeAvailability(data,"wall")).toBe("substitute");
  expect(materialOptions(data,"wall").map(o=>[o.site.id, o.ready])).toEqual([["orchard",true],["early",false]]);
  const quote = starRecipe(data,"wall","orchard");
  expect(quote.ready).toBe(true);
  expect(quote.basic?.id).toBe("orchard/0");
  expect(quote.costs.map(c=>[c.part.id,c.need])).toEqual([["orchard/0",272],["orchard/1",119]]);
  data.sites[0].materials[0].count--;
  expect(starRecipe(data,"wall","orchard").ready).toBe(false);
  expect(upgradeAvailability(data,"wall")).toBeUndefined();
  expect(materialOptions(data,"wall")[0].site.id).toBe("early");
});

test("base and substitute previews use the same chance and show different costs", () => {
  const data = finalPlan();
  data.sites.push({id:"end-8",name:"end",unlocked:true,band:9,materials:
    [0,5].map(i => ({...data.sites[0].materials[0],id:"end-8/"+i, count:1}))});
  expect(upgradeAvailability(data,"wall")).toBe("direct");
  expect(starRecipe(data,"wall").costs.map(c=>c.part.id)).toEqual(["end-8/0","end-8/5"]);
  expect(starRecipe(data,"wall","orchard").plan).toEqual(starRecipe(data,"wall").plan);
  expect(materialOptions(data,"wall")).toHaveLength(2);
  expect(starRecipe(data,"wall","end-8").ready).toBe(false);
  expect(starRecipe(data,"wall","missing").ready).toBe(false);
  data.sites.at(-1)!.materials[1].count = 0;
  expect(upgradeAvailability(data,"wall")).toBe("substitute");
});

test("invalid or stale bundles cannot enable an upgrade", () => {
  for (const v of [[0,119],[272,-1],[1.5,1],[1],[1,2,3],[NaN,5]]) {
    const data = finalPlan();
    data.bundles!["10/0"][0] = v as [number,number];
    expect(starRecipe(data,"wall","orchard").ready).toBe(false);
    expect(upgradeAvailability(data,"wall")).toBeUndefined();
  }
  for (const n of [0,8,10]) {
    const data = finalPlan();
    data.levels.wall = n;
    expect(materialOptions(data,"wall")).toEqual([]);
    expect(starRecipe(data,"wall","orchard").ready).toBe(false);
  }
  const data = finalPlan();
  data.sites[0].materials.reverse();
  expect(starRecipe(data,"wall","orchard").ready).toBe(false);
  expect(materialOptions(data,"desk")).toEqual([]);
});
