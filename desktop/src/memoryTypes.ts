import type { Souvenir } from "./PocketArt";
import type { Destination } from "./AssistantSpaceMap";
import type { Page } from "./memoryStories";

export type Slot = "wall" | "desk" | "floor" | "rug";
export type Preset = {
  items: Partial<Record<Slot,string>>;
  layout: Partial<Record<Slot,[number,number]>>;
  wallpaper:string;
  lighting:"day" | "dusk" | "night";
};
export type Unopened = {id?:never; goal:string; count:number; target:number};
export type StoryProgress = {
  done:number; days:number; targets:number[]; stop:string | null; stops:string[]; places:Destination[]; photo:string|null;
};
export type Drawer = {
  tray: ({id:Souvenir} | Unopened)[];
  pin: Souvenir | null;
  pressed: Souvenir | null;
  firstDay: string | null;
  seen: Page[];
  presets: Partial<Record<string,Preset>>;
  current: Preset;
  spring: StoryProgress | null;
};
export type Postcard = {chapter:number;stop?:string};
export type MemoryAction = "pin" | "read_page" | "spring";
export type Action = (action:MemoryAction, item:Souvenir | Postcard | null)=>Promise<boolean>;
export type LayoutAction = "save_preset" | "apply_preset" | "remove_preset";

export function samePreset(a:Preset,b:Preset) {
  if(a.wallpaper!==b.wallpaper || a.lighting!==b.lighting) return false;
  const slots:Slot[]=["desk","floor","wall","rug"];
  return slots.every(slot=>a.items[slot]===b.items[slot] && (a.layout[slot]?.[0]??0)===(b.layout[slot]?.[0]??0)
    && (a.layout[slot]?.[1]??0)===(b.layout[slot]?.[1]??0));
}
export function isUnlocked(drawer:Drawer, id:Souvenir) {
  return drawer.tray.some(slot=>slot.id===id);
}
export function unseenPages(drawer:Drawer) {
  return drawer.tray.some(slot=>slot.id && (slot.id==="cup" || slot.id==="umbrella" || slot.id==="blossom")
    && !drawer.seen.includes(slot.id))
    || !!(drawer.spring && drawer.spring.done < drawer.spring.targets.length && drawer.spring.days>=drawer.spring.targets[drawer.spring.done]);
}
