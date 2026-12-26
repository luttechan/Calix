import type { CSSProperties } from "react";
import { size, cols, rows, indices, bounds } from "./pixelIndex.json";
import sheet0 from "./assets/orchard-home-items-volume-0.png";
import sheet1 from "./assets/orchard-home-items-volume-1.png";
import sheet2 from "./assets/orchard-home-items-volume-2.png";
import sheet3 from "./assets/orchard-home-items-volume-3.png";
import sheet4 from "./assets/orchard-home-items-volume-4.png";
import sheet5 from "./assets/orchard-home-items-volume-5.png";
import "./pixel-item.css";

const sheets = [sheet0, sheet1, sheet2, sheet3, sheet4, sheet5];
const capacity = cols * rows;
const atlas = indices as Readonly<Record<string, number>>;

export function itemDrawing(id: string, flat = false) {
  if (!Object.hasOwn(atlas, id)) return undefined;
  const index = atlas[id];
  const sheet = sheets[Math.floor(index / capacity)];
  const [w, h] = bounds[index];
  const left = (index % cols) * size + Math.floor((size - w) / 2);
  const top = Math.floor((index % capacity) / cols) * size + Math.floor((size - h) / 2);
  // Project rugs onto the same floor plane. Other objects sit on their last
  // painted row. Transparent padding must not change their resting position.
  const factor = flat ? Math.min(100 / w, 100 / (h * 1.25)) : 96 / Math.max(w, h);
  const style: CSSProperties = {
    backgroundImage: 'url("' + sheet + '")',
    backgroundSize: (100 * size * cols / w) + "% " + (100 * size * rows / h) + "%",
    backgroundPosition: (100 * left / (size * cols - w)) + "% " + (100 * top / (size * rows - h)) + "%",
    width: (w * factor) + "%",
    height: (h * factor * (flat ? 1.25 : 1)) + "%",
  };
  return { index, w, h, sheet, style };
}

export function PixelItem({ id, flat = false }: { id: string; flat?: boolean }) {
  const drawing = itemDrawing(id, flat);
  return <span className="home-item-sprite pixel-item" data-art={id} aria-hidden="true">
    {drawing ? <span style={drawing.style} /> : <span className="pixel-missing">?</span>}
  </span>;
}
