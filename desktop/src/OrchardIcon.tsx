import {
  Apple, Archive, Armchair, Backpack, BookMarked, BookOpen,
  Bookmark, Box, Building2, Sofa, Camera, Carrot, ChartNoAxesColumnIncreasing,
  Check, CircleHelp, CloudRain, Coffee, Coins, Combine, Diamond, Droplets,
  Footprints, Gift, Hammer, Hand, HandHeart, Heart, House, Image, LampDesk, Library,
  LockKeyhole, Mail, Map, Maximize2, Medal, Moon, Mountain, NotebookPen,
  NotebookText, Orbit, PaintRoller, RectangleHorizontal,
  Ribbon, ShoppingBasket, Sparkles, Sprout, Sun, Sunset, Sword, Timer,
  Utensils, Waves, createLucideIcon, type LucideIcon,
} from "lucide-react";
import sheet from "./assets/orchard-home-items-keys.png";
import { cols, icons, rows } from "./orchardKeys.json";
import "./orchard-icons.css";

export type OrchardGlyph = keyof typeof icons;

const Strawberry = createLucideIcon("Strawberry", [
  ["path", { d:"M12 7C5 4 2 8 4 13c2 5 6 9 8 9s6-4 8-9c2-5-1-9-8-6ZM12 7V2M7 3q3 0 5 4 2-4 5-4", key:"fruit" }],
  ["path", { d:"M8 11v.4m8-.4v.4m-4-1.4v.4M10 15v.4m4-.4v.4", key:"seeds" }],
]);
const Chocolate = createLucideIcon("Chocolate", [
  ["rect", { x:5, y:2, width:14, height:20, rx:2, key:"bar" }],
  ["path", { d:"M12 2v10M5 7h14M5 12l7 2 7-2", key:"wrapper" }],
]);

const controls = {
  studio: Armchair, book: BookOpen, box: Box, fusion: Combine, journal: NotebookPen,
  drawer: Archive, stars: Sparkles, map: Map, mail: Mail, log: BookMarked, bag: Backpack,
  share: Camera, help: CircleHelp, expand: Maximize2, walk: Footprints, greet: Hand,
  care: Sprout, bond: Heart, levels: ChartNoAxesColumnIncreasing, feed: Utensils,
  batch: ShoppingBasket, pet: HandHeart, water: Droplets, coin: Coins,
  berry: Strawberry, chocolate: Chocolate, carrot: Carrot, apple: Apple,
  day: Sun, dusk: Sunset, night: Moon, house: House, wall: Image,
  desk: LampDesk, rug: RectangleHorizontal, floor: Sofa, weapon: Sword,
  trinket: Diamond, finish: PaintRoller, build: Hammer, sprout: Sprout, city: Building2,
  rain: CloudRain, river: Waves, library: Library, hill: Mountain, orbit: Orbit,
  cup: Coffee, ribbon: Ribbon, bookmark: Bookmark, gift: Gift, stopwatch: Timer,
  lock: LockKeyhole, check: Check, badge: Medal, notes: NotebookText,
} satisfies Record<OrchardGlyph, LucideIcon>;

export function OrchardIcon({ name, size = 18 }: { name: OrchardGlyph; size?: number }) {
  const Icon = controls[name];
  return <Icon aria-hidden="true" data-glyph={name} className="orchard-glyph" size={size} strokeWidth={1.8} />;
}

// The food flying to a fruit belongs to the scene, not the toolbar.
export function OrchardFoodArt({ name }: { name: "berry" | "chocolate" | "carrot" | "apple" }) {
  const index = icons[name];
  return <span aria-hidden="true" className="orchard-food-art" style={{
    backgroundImage: `url("${sheet}")`,
    backgroundSize: `${cols * 100}% ${rows * 100}%`,
    backgroundPosition: `${index % cols * 100 / (cols - 1)}% ${Math.floor(index / cols) * 100 / (rows - 1)}%`,
  }} />;
}
