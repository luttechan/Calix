import sheet from "./assets/orchard-home-items-minerals.png";
import { cols, icons, rows } from "./mineralIndex.json";
import { OrchardIcon } from "./OrchardIcon";
import type { Material } from "./starUpgrades";

export function MaterialArt({ part }: { part: Material }) {
  if (!Object.hasOwn(icons, part.id)) return <OrchardIcon name="bag" size={32} />;
  const index = icons[part.id as keyof typeof icons];
  return <span className="star-material" data-sprite={part.id} aria-hidden style={{
    backgroundImage: `url("${sheet}")`,
    backgroundPosition: `${(index % cols) * 100 / (cols - 1)}% ${Math.floor(index / cols) * 100 / (rows - 1)}%`,
    backgroundSize: `${cols * 100}% ${rows * 100}%`,
  }} />;
}
