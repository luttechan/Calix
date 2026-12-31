import type { Spot } from "../dialogueAudio";
import type { Route } from "./book";

// Anchors in the Korean master. Looking up by source line also restores the
// right art, clock and sound after a jump into an alternate reply.
const illustrations = {
  clone: [
    [7,"c-desk"],[67,"c-first"],[189,"c-chair"],[260,"c-tease"],[324,"c-first"],
    [360,"c-chair"],[506,"c-cup"],[524,"c-quiet"],[664,"c-first"],[670,"c-quiet"],
    [738,"c-gasp"],[744,"c-quiet"],[794,"c-chair"],[812,"c-desk"],[818,"c-plan"],
    [986,"c-quiet"],[1042,"c-tease"],[1120,"c-plan"],[1136,"c-quiet"],[1164,"c-plan"],
    [1200,"c-chair"],[1256,"c-plan"],[1290,"c-quiet"],[1340,"c-plan"],[1406,"c-double"],
    [1500,"c-chair"],[1554,"c-double"],[1594,"c-quiet"],[1608,"c-signal"],[1692,"c-quiet"],
    [1778,"c-chair"],[1860,"c-tease"],[1886,"c-signal"],[1908,"c-wall"],[1970,"c-phone"],
    [2080,"c-tease"],[2104,"c-desk"],[2146,"c-quiet"],
    [2158,"c-desk"],[2200,"c-study"],[2216,"c-desk"],[2240,"c-study"],[2288,"c-plan"],
    [2314,"c-chair"],[2356,"c-tease"],[2380,"c-quiet"],[2400,"c-study"],[2404,"c-quiz"],
    [2464,"c-wall"],[2520,"c-quiet"],[2552,"c-wall"],[2582,"c-quiet"],[2638,"c-tease"],
    [2684,"c-phone"],[2696,"c-hair"],[2748,"c-empty"],[2754,"c-goodbye"],[2766,"c-empty"],
    [2774,"c-goodbye"],[2790,"c-empty"],[2820,"c-desk"],[2866,"c-chair"],[2896,"c-morning"],
  ],
  gana: [
    [7,"g-calendar"],[114,"g-shy"],[162,"g-talk"],[208,"g-notes"],[234,"g-talk"],
    [348,"g-notes"],[396,"g-talk"],[514,"g-notes"],[520,"g-talk"],[536,"g-laugh"],[588,"g-talk"],
    [692,"g-book"],[772,"g-talk"],[790,"g-book"],[856,"g-hush"],[862,"g-talk"],[936,"g-book"],
    [1014,"g-soft"],[1102,"g-calendar"],[1109,"g-soft"],[1117,"black"],[1139,"g-sleep"],
    [1201,"g-dawn"],[1249,"g-bus"],[1373,"g-smile"],
  ],
} as const;

export type Illustration = typeof illustrations[Route][number][1] | "g-sorry" | "g-letter";
const clocks = {
  clone: [[7,"16:12"],[524,"16:26"],[880,"16:43"],[942,"17:08"],[1164,"17:31"],[1404,"17:54"],
    [1908,"18:17"],[2104,"18:24"],[2404,"18:41"],[2520,"18:45"],[2796,"18:49"],[2862,"06:32"]],
  gana: [[7,"23:37"],[208,"23:42"],[656,"00:03"],[936,"00:26"],[1100,"00:31"],[1123,"06:30"],
    [1131,"06:40"],[1139,"06:50"],[1183,"07:05"],[1201,"07:18"],[1249,"07:39"],[1345,"07:40"]],
} as const;

function cue<T extends string>(list:readonly (readonly [number,T])[], line:number) {
  let i = list.length-1;
  while (i>0 && line<list[i][0]) i--;
  return list[i][1];
}

export function scene(route:Route, line:number) {
  return {
    art:cue<Illustration>(illustrations[route],line),
    time:route==="gana" && line===1121 ? "" : cue<string>(clocks[route],line),
    date:route==="clone" ? line<2862 ? "3월 2일" : "3월 3일" : line<656 ? "4월 1일" : "4월 2일",
  };
}

const effects:Record<Route,Partial<Record<number,Spot>>> = {
  clone: {
    15:"keys",19:"tidy",21:"stack",23:"plush",27:"done",45:"open",55:"click",67:"reveal",79:"lean",
    119:"sit",161:"keys",189:"sit",223:"sleeve",232:"click",284:"tug",340:"tap",360:"cockpit",
    368:"lean",434:"open",446:"reveal",504:"lean",508:"spill",738:"dash",526:"keys",540:"page",794:"lean",
    812:"drawer",818:"shuffle",838:"tap",858:"leaf",866:"poster",896:"pen",914:"page",928:"lean",
    932:["lean",.75,.94],1120:"pen",1172:"tap",1188:"open",1226:"compose",1256:"pen",1340:"claps",
    1346:"pen",1356:"wipe",1366:"wipe",1394:"pen",1418:"shuffle",1498:"page",1550:"leaf",1594:"signal",
    1608:"radio",1632:["distance",.75,.85],1638:"distance",1660:["signal",.5,1.15],1686:"disconnect",
    1732:"cup",1886:"radio",1914:"poster",1930:"leaf",1970:"cameraFocus",1996:"camera",2004:"message",
    2044:"type",2046:"outgoing",2078:"incoming",2158:"page",2212:"lean",2268:"stack",2294:"pen",
    2306:"pen",2322:"spill",2336:"leaf",2398:"shuffle",2446:"done",2448:"claps",2468:"pen",
    2522:"stack",2554:"pen",2594:"open",2628:"click",2684:"message",2696:"sleeve",2736:"tug",
    2752:"dash",2770:"dash",2792:"door",2804:"search",2820:"hangup",2828:"page",2836:"page",
    2840:"leaf",2844:"page",2850:"open",2854:"commit",2866:"wake",
  },
  gana: {
    9:"open",16:"click",18:"saved",20:"type",22:"type",24:"type",26:"type",28:"incoming",
    52:"shuffle",76:"open",78:"search",92:"page",114:"shuffle",162:"tuck",180:"lean",
    184:"done",212:"tap",304:"page",348:"pen",394:"leaf",520:"open",566:"click",586:"wipe",
    680:"lean",692:"stack",772:"stack",792:"page",856:"tug",1014:"tuck",1102:"open",1117:"disconnect",
    1129:"muted",1137:"muted",1139:"linen",1197:"muted",1201:"scramble",1249:"breeze",1253:"arrival",
    1267:"open",1345:"slidingDoor",1347:"sit",
  },
};

export function effect(route:Route, line:number):Spot|undefined {
  if (route==="gana" && ((line>=1125&&line<1129) || (line>=1133&&line<1137) || (line>=1185&&line<1197))) return ["alarm",.42];
  return effects[route][line];
}

// The reader pauses autoplay on a prompt even though only the manuscript's
// three-way choices affect the path. None of these are native app actions.
export function prompt(route:Route, line:number) {
  return route==="clone" ? [27,53,227,446,1994,2434,2442,2804,2852].includes(line) :
    [13,566,1104,1127,1135,1195].includes(line);
}
