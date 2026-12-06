import { useEffect, useRef } from "react";
import outdoors from "./assets/orchard-scenery-outdoors.png";
import campus from "./assets/orchard-scenery-campus.png";
import oath from "./assets/orchard-scenery-oath.png";

export const focusScenes = [
  { id: "orchard", days: 1, name: "과수원", tint: "#498677" },
  { id: "city", days: 7, name: "별빛 도시", tint: "#8971ac" },
  { id: "commute", days: 14, name: "비 오는 통학길", tint: "#759aca" },
  { id: "river", days: 30, name: "달빛 강", tint: "#499ad0" },
  { id: "exam", days: 60, name: "기말 전날의 강의실", tint: "#cdac73" },
  { id: "overlook", days: 90, name: "소요산에서 내려다본 마을", tint: "#54ae9b" },
  { id: "library", days: 180, name: "해진 도서관", tint: "#d69d70" },
  { id: "lastclass", days: 240, name: "마지막 수업 뒤", tint: "#d68c9f" },
  { id: "temple", days: 365, name: "성배의 신전", tint: "#d8c38a" },
] as const;
export const oathScenes = [
  { id: "sealedArchive", rank: 1, name: "봉인된 서고", tint: "#b49cff" },
  { id: "starHall", rank: 2, name: "별의 회랑", tint: "#6ad7e5" },
  { id: "eternalTemple", rank: 3, name: "영원의 신전", tint: "#ffdfa1" },
] as const;
export const inventoryScenes = [...focusScenes, ...oathScenes];
type Scene = typeof inventoryScenes[number];
export type FocusScene = Scene["id"];

export function canEquipScene(scene: Scene, days: number, oathRank: number) {
  return "rank" in scene ? oathRank >= scene.rank : days >= scene.days;
}

const art: Record<FocusScene, readonly [string, number]> = {
  orchard: [outdoors, 0], city: [outdoors, 1], commute: [outdoors, 2], river: [outdoors, 3],
  exam: [campus, 0], overlook: [campus, 1], library: [campus, 2], lastclass: [campus, 3],
  temple: [oath, 0], sealedArchive: [oath, 1], starHall: [oath, 2], eternalTemple: [oath, 3],
};

export function FocusScenery({ scene }: { scene: FocusScene }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const frame = canvas.current;
    if (!frame) return;
    const [source, tile] = art[scene];
    const image = new Image();
    image.onload = () => {
      const width = Math.floor(image.naturalWidth / 2);
      const height = Math.floor(image.naturalHeight / 2);
      frame.width = width;
      frame.height = height;
      frame.getContext("2d")?.drawImage(image, tile % 2 * width, Math.floor(tile / 2) * height,
        width, height, 0, 0, width, height);
    };
    image.src = source;
    return () => { image.onload = null; };
  }, [scene]);
  return <canvas key={scene} ref={canvas} width={836} height={470} className="focus-scene-canvas" aria-hidden="true" />;
}

export const hyperRewards = [
  { id: 1, days: 100, name: "Hyper I", tint: "#6bf0dc" },
  { id: 2, days: 200, name: "Hyper II", tint: "#c39cff" },
  { id: 3, days: 300, name: "Hyper III", tint: "#ffd685" },
] as const;

export function readFocusInventory(key: "profile" | "orchard" | "card" | "stars", fallback = "") {
  try {
    const saved = localStorage.getItem("calix-focus-" + key);
    if (saved !== null) return saved;
    if (key === "profile" || key === "orchard") {
      return localStorage.getItem("calix-focus-game") ?? localStorage.getItem("calix-focus-scenery") ?? fallback;
    }
  } catch { /* Use the default. */ }
  return fallback;
}

export function saveFocusInventory(key: "profile" | "orchard" | "card" | "stars", value: string) {
  try { localStorage.setItem("calix-focus-" + key, value); }
  catch { /* Keep in-memory selection. */ }
}
