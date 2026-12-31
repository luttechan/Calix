import type { CSSProperties } from "react";
import type { Shot } from "./credits";
import { frameWindow } from "./frameWindow";

// Look up the exact Vite key. Keep unrelated artwork and earlier drafts out of this bundle.
const sheets = import.meta.glob<string>("../assets/orchard-companion-album-pov-*.png", {
  eager: true, query: "?url", import: "default",
});
export function imageUrl(id: string): string | undefined {
  return sheets["../assets/orchard-companion-album-"+id+".png"];
}
export function photoStyle({ sheet, size, cell }: Shot) {
  const url = imageUrl(sheet);
  const {scale,x,y} = frameWindow(sheet,size,cell);
  return {
    backgroundImage: url ? 'url("' + url + '")' : undefined,
    backgroundSize: scale * 100 + "% " + scale * 100 + "%",
    backgroundPosition: x * 100 + "% " + y * 100 + "%",
  } satisfies CSSProperties;
}

// Keep a thin bleed outside each frame, including at fractional DPI.
export function Artwork({picture, label, className = ""}: {picture: Shot; label?: string; className?: string}) {
  return <span className={"film-image " + className} data-print={picture.sheet}
      data-frame={picture.cell} aria-hidden={label ? undefined : true} role={label?"img":undefined} aria-label={label}>
    <span style={photoStyle(picture)}/>
  </span>;
}
