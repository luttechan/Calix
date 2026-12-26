import sheet from "./assets/orchard-home-items-drawer.png";
import { icons, cols, rows } from "./pocketIndex.json";

export const souvenirKeys = [
  "pencil", "cup", "umbrella", "jar", "ticket", "tape", "lamp", "parcel", "blossom",
  "fish", "watch", "letter", "camera", "telescope", "radio", "journal", "seed", "chalice",
  "stamp", "negative", "frame",
] as const;
export type Souvenir = typeof souvenirKeys[number];
type Sprite = Souvenir | "casket" | "lid";

export function PocketArt({ id }: { id: Sprite }) {
  const index = icons[id];
  return <span className="pocket-art" data-sprite={id} aria-hidden style={{
    backgroundImage: `url("${sheet}")`,
    backgroundPosition: `${index % cols * 100 / (cols - 1)}% ${Math.floor(index / cols) * 100 / (rows - 1)}%`,
    backgroundSize: `${cols * 100}% ${rows * 100}%`,
    backgroundRepeat: "no-repeat",
  }} />;
}
