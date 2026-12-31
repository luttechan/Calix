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
const otherArt = import.meta.glob<string>(["../assets/orchard-companion-lisette-*.webp", "!../assets/orchard-companion-lisette-cel*.webp"], {
  eager: true, query: "?url", import: "default",
});
for(const [file,url] of Object.entries(otherArt)){
  const name = file.replace(/^.*orchard-companion-lisette-/,"").replace(/\.webp$/,"");
  if(!/^cel\d+$/.test(name))assets["lr-"+name]=url;
}
export function lisetteArtwork(id:string):string {
  return assets["lr-"+id] || "";
}
export const lisetteAlbums:readonly Plate[][] = [
  ["lr-radio","lr-cabin","lr-listener"], ["lr-mess","lr-corridor"], ["orbit","lr-whiteout"], ["winter"],
  ["crown","lord"], ["bench","pair","lr-snowman","lr-benchpaper"], ["lr-rings","lr-pilot"], ["lr-slip","lr-descend","lr-pride"],
  ["snow","lr-blush"], ["lr-promise","lr-apology"], ["call","engine"], ["lr-wink"], ["lr-nightwork","lr-answered","lr-confession"],
  ["train","offer","hands"], ["daybreak","lr-grass"],
  ["lr-quarters","lr-tart","lr-sleep","lr-dress","lr-cap"],
  ["lr-counter","lr-laugh","lr-canteen","lr-crush","lr-embrace","lr-platform","lr-helloagain","lr-sleeve"],
];
const lisetteCovers:Plate[]=[
  "orbit","lr-radio","lr-mess","orbit","lr-cabin","crown","winter","lr-rings","lr-slip",
  "lr-pilot","lr-promise","call","headlight","lr-cabin","train","valley","lr-quarters","city",
];
// The platform opens before casting. Never reveal the other traveller there.
export const covers: Plate[] = [
  "orbit","orbit","winter","crown","orbit","confession","call","headlight","train","dive","daybreak","morning",
];
export function cover(chapter:number, unlocked=false) {
  return picture((unlocked ? covers : lisetteCovers)[chapter]);
}
