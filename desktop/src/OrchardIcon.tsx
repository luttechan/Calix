import sheet from "./assets/orchard-home-items-keys.png";
import { cols, icons, rows } from "./orchardKeys.json";
import "./orchard-icons.css";

export type OrchardGlyph = keyof typeof icons;

/** An ornament beside a label or an aria-labelled control. */
export function OrchardIcon({ name, size = 24 }: { name: OrchardGlyph; size?: number }) {
  const index = icons[name];
  return <span aria-hidden="true" data-glyph={name} className="orchard-glyph" style={{
    backgroundImage: `url("${sheet}")`,
    backgroundSize: `${cols * 100}% ${rows * 100}%`,
    backgroundPosition: `${index % cols * 100 / (cols - 1)}% ${Math.floor(index / cols) * 100 / (rows - 1)}%`,
    width: size,
    height: size,
  }} />;
}
