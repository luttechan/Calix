import type { HomeItem } from "./AssistantHome";

export type Material = { id: string; name: string; count: number; chance: number; until: number; cap: number; special?: number };
export type StudySite = { id: string; name: string; band: number; unlocked: boolean; materials: Material[] };
type Cost = {
  site: string; costs: Record<string, number>; basic: string;
  level: number; growth: number; stage: number;
  bundle?: string | null; classic?: boolean;
  chance: number; attempt: number; until: number;
  raiseIn: number; nextChance: number; previous: boolean;
};
export type StarResult = {
  id: string; star: number; target: number; success: boolean;
  chance: number; attempt: number; spent: Record<string, number>;
};
export type Stars = {
  bundles?: Record<string, [number, number][]>;
  site: string; active?: string | null; sites: StudySite[]; levels: Record<string, number>;
  maxStars: number; rev: number; plans: Record<string, Cost>; bonuses: Record<HomeItem["slot"], number>;
  minutes: number; recent: { id: string; site: string; rolls: number; wins: number[] } | null;
  result: StarResult | null;
};
export type StarRequest = { rev: number; id: string; star?: number; substitute?: string };
export type StarAction = "star_up" | "star_site";

// A lower region pays the entire bill. Never infer the payment source from
// the collection location, or switch it after a failed attempt.
function bundlePair(data: Stars, id: string, site: StudySite) {
  const bundle = data.plans[id]?.bundle;
  const level = data.levels[id] ?? 0;
  if (!bundle || level < 1 || level >= data.maxStars || !bundle.startsWith((level + 1) + "/")
      || !Number.isInteger(site.band) || site.band < 0 || site.band >= level) return;
  const pair = data.bundles?.[bundle]?.[site.band];
  if (!Array.isArray(pair) || pair.length !== 2 ||
      !pair.every((need, i) => Number.isSafeInteger(need) && need > 0 &&
        site.materials[i]?.id === site.id + "/" + i)) return;
  return pair;
}

function canUseBundle(data: Stars, id: string, site: StudySite) {
  const pair = bundlePair(data, id, site);
  return pair?.every((need, i) => site.materials[i].count >= need);
}

export function materialOptions(data: Stars, id: string) {
  return data.sites.flatMap(site => {
    const ready = canUseBundle(data, id, site);
    return ready === undefined ? [] : [{site, ready}];
  }).sort((a, b) => Number(b.ready) - Number(a.ready) ||
    b.site.band - a.site.band || Number(b.site.id === data.site) - Number(a.site.id === data.site));
}

export function starRecipe(data: Stars, id: string, substitute?: string) {
  const current = data.levels[id] ?? 0;
  const plan = data.plans[id];
  const source = plan && data.sites.find(site => site.id === (substitute ?? plan.site));
  const alternate = substitute !== undefined;
  const pair = alternate && source ? bundlePair(data, id, source) : undefined;
  const costs = source ? source.materials.flatMap((part, i) => {
    const need = alternate ? pair?.[i] : plan.costs[part.id];
    return need && need > 0 ? [{ part, need }] : [];
  }) : [];
  const max = current >= data.maxStars;
  const basic = costs.find(({part}) => part.id === (alternate ? source?.id + "/0" : plan.basic))?.part;
  const valid = !!basic && Number.isInteger(plan.chance) && plan.chance > 0 && plan.chance <= 100 &&
    Number.isInteger(plan.attempt) && plan.attempt > 0 && Number.isInteger(plan.until) && plan.until > 0 &&
    (plan.chance === 100) === (plan.until === 1) &&
    Number.isInteger(plan.raiseIn) && plan.raiseIn >= 0 && plan.raiseIn < plan.until &&
    Number.isInteger(plan.nextChance) && plan.nextChance <= 100 &&
    (plan.until === 1 ? plan.raiseIn === 0 && plan.nextChance === 100 :
      plan.raiseIn > 0 && plan.nextChance > plan.chance && (plan.nextChance === 100) === (plan.raiseIn === plan.until - 1));
  const ready = !max && valid && costs.length === (alternate ? 2 : Object.keys(plan.costs).length) &&
    costs.every(({ part, need }) => Number.isSafeInteger(need) && need > 0 && part.count >= need);
  return { current, max, plan, source, costs, basic, valid, ready };
}

export function upgradeAvailability(data: Stars, id: string) {
  const quote = starRecipe(data, id);
  if (quote.ready) return "direct";
  if (!quote.max && quote.plan?.bundle && data.sites.some(site => canUseBundle(data, id, site)
      && starRecipe(data, id, site.id).ready)) return "substitute";
  return undefined;
}

export function appliedPower(data: Stars, item: HomeItem, level: number) {
  return data.bonuses[item.slot] * Math.min(data.maxStars, Math.max(0, level)) / data.maxStars;
}

export function collected(data: Stars) {
  const last = data.recent;
  if (!last) return;
  const site = data.sites.find(place => place.id === last.site);
  if (!site) return;
  const items = site.materials.flatMap((part, i) => last.wins[i] ? [{ part, amount: last.wins[i] }] : []);
  return { site, items, rolls: last.rolls };
}
