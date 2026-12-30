import type { Illustration } from "./scenes";

const plates = import.meta.glob<string>("../../assets/orchard-companion-ep01-*.png", { eager:true, query:"?url", import:"default" });

export function picture(art:Illustration) {
  return art==="black" ? "" : plates["../../assets/orchard-companion-ep01-" + art + ".png"];
}

// Older installed media can still show the script before the pack is updated.
const fallback = import.meta.glob<string>("../../assets/orchard-companion-{clone,gana}-stars.png", { eager:true, query:"?url", import:"default" });
export function substitute(art:Illustration) {
  if (art==="black" || art==="c-desk" || art==="c-empty" || art==="g-calendar" || art==="g-bus") return "";
  return fallback["../../assets/orchard-companion-"+(art.startsWith("c-")?"clone":"gana")+"-stars.png"] || "";
}
