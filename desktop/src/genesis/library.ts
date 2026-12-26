import type { Plate } from "./stageDirections";

// Keep scene and sound file names statically enumerable for the slim Tauri
// build. This is a URL table, not a preload of the entire final chapter.
const art = import.meta.glob<string>("../assets/orchard-genesis-*.png", {
  eager: true, query: "?url", import: "default",
});
const assets:Record<string, string> = Object.fromEntries(Object.entries(art).map(([key,url])=>[
  key.replace(/^.*orchard-genesis-/, "").replace(/\.png$/, ""), url,
]));

export type PlayerForm="male"|"female";
export const characterSheet=(form:PlayerForm)=>assets[form==="female"?"player-f":"player-m"];
// Only scenes with the player's likeness have paired drawings. The common
// chapters and choices do not branch and the save position stays the same.
export const playerScenes:ReadonlySet<Plate>=new Set<Plate>([
  "bench","lord","palm","snow","pair","offer","relief","hug","field","wind","together",
]);
export function picture(plate:Plate, form?:PlayerForm) {
  if(playerScenes.has(plate)){
    if (!form) return "";
    return assets[plate+(form==="female"?"-f":"")] || "";
  }
  return assets[plate] || "";
}
// The platform opens before casting. Never reveal the other traveller there.
export const covers: Plate[] = [
  "orbit","orbit","winter","crown","orbit","confession","call","headlight","train","dive","daybreak","morning",
];
export function cover(chapter:number, unlocked=false) {
  return picture(chapter===5 && !unlocked ? "engine" : covers[chapter]);
}
