import type { CSSProperties } from "react";

// The PNG swatches are 64px patterns. Resize the repeat with the room.
const samples = import.meta.glob<string>("./assets/orchard-home-items-fabric-*.png", {
  eager: true, query: "?inline", import: "default",
});
function print(key: string) {
  const path = samples["./assets/orchard-home-items-fabric-" + key + ".png"];
  return path ? 'url("' + path + '")' : undefined;
}
export function material(key: string): CSSProperties | undefined {
  const sample = print(key);
  return sample ? {
    "--pattern": sample,
    "--size": "var(--print-size, 52px) var(--print-size, 52px)",
  } as CSSProperties : undefined;
}
export function basePaper(room: string, id: string): CSSProperties {
  return {
    "--wallpaper-pattern": print(room + "-" + id),
    "--wallpaper-tile": "var(--print-size, 52px)",
  } as CSSProperties;
}
