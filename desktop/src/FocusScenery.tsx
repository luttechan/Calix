import { usePerformanceMode } from "./performanceMode";
import { paintPixelTile, PixelScene } from "./PixelScene";
import type { CSSProperties } from "react";
import launchCampus from "./assets/orchard-launch-campus.png";
import starlight from "./assets/orchard-terrace.png";
import harvest from "./assets/orchard-first-harvest.png";
import rainyCommute from "./assets/orchard-rainy-commute.png";
import moonlitRiver from "./assets/orchard-moonlit-river.png";
import finalsClassroom from "./assets/orchard-finals-classroom.png";
import soyosanOverlook from "./assets/orchard-soyosan-overlook.png";
import duskLibrary from "./assets/orchard-dusk-library.png";
import afterLastClass from "./assets/orchard-after-last-class.png";
import oath from "./assets/orchard-scenery-oath.png";
import chaliceTemple from "./assets/orchard-chalice-temple.png";
import archive from "./assets/orchard-oath-sealed.png";
import eternity from "./assets/orchard-oath-eternity.png";

export const focusScenes = [
  { id: "orchard", days: 1, name: "과수원", tint: "#498677" },
  { id: "city", days: 7, name: "별빛 도시", tint: "#8971ac" },
  { id: "commute", days: 14, name: "비 오는 통학길", tint: "#759aca" },
  { id: "river", days: 30, name: "달빛 강", tint: "#499ad0" },
  { id: "exam", days: 60, name: "기말 전날의 강의실", tint: "#cdac73" },
  { id: "overlook", days: 90, name: "소요산에서 내려다본 마을", tint: "#54ae9b" },
  { id: "library", days: 150, name: "해진 도서관", tint: "#d69d70" },
  { id: "lastclass", days: 200, name: "마지막 수업 뒤", tint: "#d68c9f" },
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

const art: Record<FocusScene, readonly [string, number?]> = {
  orchard: [harvest],
  city: [starlight],
  commute: [rainyCommute],
  river: [moonlitRiver],
  exam: [finalsClassroom],
  overlook: [soyosanOverlook],
  library: [duskLibrary],
  lastclass: [afterLastClass],
  temple: [chaliceTemple],
  sealedArchive: [archive],
  starHall: [oath, 2],
  eternalTemple: [eternity],
};

const sceneMotion = {
  orchard: "pollen", city: "stars", commute: "rain", river: "ripples",
  exam: "dust", overlook: "wind", library: "dust", lastclass: "dust",
  temple: "embers", sealedArchive: "embers", starHall: "stars", eternalTemple: "ripples",
} as const;

// Use the original scene for wide dollhouse openings as well as the orchard.
export function landscapeSource(scene: "orchard" | "city" | "commute" | "river" | "overlook" | "library") {
  return art[scene][0];
}

function SceneAmbience({ scene }: { scene?: FocusScene }) {
  const motion = scene ? sceneMotion[scene] : "wind";
  const mode = usePerformanceMode();
  if (mode === "low") return null;
  const count = (motion === "rain" ? 32 : 12) / (mode === "balanced" ? 2 : 1);
  return <span className="focus-scene-ambience" data-motion={motion} aria-hidden="true">
    {Array.from({length: count}, (_, index) => <i key={index} style={{
      "--scene-x": `${motion === "ripples" ? 29 + (index * 17) % 59 : (index * 67 + 3) % 101}%`,
      "--scene-y": `${motion === "ripples" ? 52 + (index * 13) % 21 : (index * 31 + 7) % (motion === "stars" ? 45 : 100)}%`,
      "--scene-size": `${2 + index % 3}px`,
      "--scene-delay": `-${index * .68}s`,
      "--scene-duration": `${motion === "rain" ? .65 + (index % 6) * .12 : 4.2 + (index % 6) * 1.38}s`,
    } as CSSProperties} />)}
  </span>;
}

export async function storyLandscape(load: (url: string) => Promise<HTMLImageElement>, scene?: FocusScene) {
  const frame = document.createElement("canvas");
  const [source, tile] = scene ? art[scene] : [launchCampus] as const;
  paintPixelTile(frame, await load(source), tile);
  return frame;
}

export function FocusScenery({ scene }: { scene?: FocusScene }) {
  const [source, tile] = scene ? art[scene] : [launchCampus] as const;
  // Share decoded backgrounds between the field, profile and gallery. Only
  // the existing four-up Star Hall sheet needs an isolated canvas.
  return <>
    {tile === undefined
      ? <img src={source} alt="" draggable={false} className="focus-scene-canvas"
          onError={e => { if (e.currentTarget.getAttribute("src") !== launchCampus) e.currentTarget.src = launchCampus; }}/>
      : <PixelScene src={source} tile={tile} className="focus-scene-canvas"/>}
    <SceneAmbience scene={scene} />
    {scene === "city" && <svg className="city-evening" viewBox="0 0 1672 941" preserveAspectRatio="xMidYMid slice" aria-hidden="true" shapeRendering="crispEdges">
      {[[560,508],[584,538],[689,503],[711,463],[715,516],[802,442],[817,406],[818,534],[847,427],[942,496],[960,475],[972,535],[1080,462],[1098,440],[1154,538],[1355,515],[1495,552]].map(([x,y],i) =>
        <rect key={x} x={x} y={y} width={i%3 ? 4 : 6} height="3" fill={i%4 ? "#ffe3a0" : "#d6fbff"}
          style={{animationDelay: '-' + (i*7.31) + 's', animationDuration: (13+i%7*3)+'s'}} />)}
      <g className="city-flight">
        <path fill="#bed9ff" d="M0 0h13v2H0zM4-3h3v8H4z" />
        <rect x="10" width="3" height="2" fill="#fff" />
        <rect className="city-beacon" x="-1" y="-1" width="3" height="3" fill="#ff877a" />
      </g>
    </svg>}
  </>;
}

export const hyperRewards = [
  { id: 1, days: 100, name: "Hyper I", tint: "#6bf0dc" },
  { id: 2, days: 200, name: "Hyper II", tint: "#c39cff" },
  { id: 3, days: 300, name: "Hyper III", tint: "#ffd685" },
] as const;

export function readFocusInventory(key: "profile" | "orchard" | "card" | "stars" | "claimed-seals" | "frame" | "title" | "nameplate", fallback = "") {
  try {
    const saved = localStorage.getItem("calix-focus-" + key);
    if (saved !== null) return saved;
    if (key === "profile" || key === "orchard") {
      return localStorage.getItem("calix-focus-game") ?? localStorage.getItem("calix-focus-scenery") ?? fallback;
    }
  } catch { /* Use the default. */ }
  return fallback;
}

export function saveFocusInventory(key: "profile" | "orchard" | "card" | "stars" | "claimed-seals" | "frame" | "title" | "nameplate", value: string) {
  try { localStorage.setItem("calix-focus-" + key, value); }
  catch { /* Keep in-memory selection. */ }
}
