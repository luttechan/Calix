import { usePerformanceMode } from "./performanceMode";
import { paintPixelTile } from "./PixelScene";
import { useEffect, useRef, type CSSProperties } from "react";
import launchCampus from "./assets/orchard-launch-campus.png";
import starlight from "./assets/orchard-starlight.png";
import outdoors from "./assets/orchard-scenery-outdoors.png";
import rainyCommute from "./assets/orchard-rainy-commute.png";
import moonlitRiver from "./assets/orchard-moonlit-river.png";
import finalsClassroom from "./assets/orchard-finals-classroom.png";
import soyosanOverlook from "./assets/orchard-soyosan-overlook.png";
import duskLibrary from "./assets/orchard-dusk-library.png";
import afterLastClass from "./assets/orchard-after-last-class.png";
import oath from "./assets/orchard-scenery-oath.png";
import chaliceTemple from "./assets/orchard-chalice-temple.png";
import { paintSanctuary, type Sanctuary } from "./SanctuaryArt";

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

const art: Record<Exclude<FocusScene, Sanctuary>, readonly [string, number?]> = {
  orchard: [outdoors, 0],
  city: [starlight],
  commute: [rainyCommute],
  river: [moonlitRiver],
  exam: [finalsClassroom],
  overlook: [soyosanOverlook],
  library: [duskLibrary],
  lastclass: [afterLastClass],
  temple: [chaliceTemple],
  starHall: [oath, 2],
};

// Stable sky coordinates keep the same constellations across inventory and game views.
function drawCityStars(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let seed = 1953;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  ctx.save();
  for (let i = 0; i < 300; i++) {
    const x = Math.floor(random() * canvas.width);
    const y = Math.floor((0.012 + random() * 0.36) * canvas.height);
    ctx.globalAlpha = (0.45 + random() * 0.55) * (1 - y / canvas.height);
    ctx.fillStyle = i % 3 ? "#d6ebff" : "#fff5df";
    const size = i % 6 === 0 ? 3 : 2;
    ctx.fillRect(x, y, size, size);
  }
  for (const [u,v] of [[.12,.21],[.265,.098],[.35,.26],[.413,.153],[.453,.18],
    [.51,.085],[.57,.303],[.62,.195],[.68,.128],[.71,.26],[.86,.174]]) {
    const x = Math.round(u*canvas.width), y = Math.round(v*canvas.height);
    ctx.fillStyle = "#c2daff";
    ctx.globalAlpha = .42;
    ctx.fillRect(x-5,y-1,12,3);
    ctx.fillRect(x-1,y-5,3,12);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#fff";
    ctx.fillRect(x-1,y-1,4,4);
  }
  ctx.restore();
}

const sceneMotion = {
  orchard: "pollen", city: "stars", commute: "rain", river: "ripples",
  exam: "dust", overlook: "wind", library: "dust", lastclass: "dust",
  temple: "embers", sealedArchive: "embers", starHall: "stars", eternalTemple: "embers",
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
  if (scene === "sealedArchive" || scene === "eternalTemple") {
    paintSanctuary(frame, scene);
  } else {
    const [source, tile] = scene ? art[scene] : [launchCampus] as const;
    paintPixelTile(frame, await load(source), tile);
    if (scene === "city") drawCityStars(frame);
  }
  return frame;
}

export function FocusScenery({ scene }: { scene?: FocusScene }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const frame = canvas.current;
    if (!frame) return;
    if (scene === "sealedArchive" || scene === "eternalTemple") {
      paintSanctuary(frame, scene);
      return;
    }
    const [source, tile] = scene ? art[scene] : [launchCampus] as const;
    const image = new Image();
    image.onload = () => {
      paintPixelTile(frame, image, tile);
      if (scene === "city") drawCityStars(frame);
    };
    image.src = source;
    return () => { image.onload = null; };
  }, [scene]);
  return <><canvas key={scene} ref={canvas} width={256} height={144} className="focus-scene-canvas" aria-hidden="true" />
    <SceneAmbience scene={scene} />
    {scene === "city" && <svg className="city-evening" viewBox="0 0 1672 941" preserveAspectRatio="xMidYMid slice" aria-hidden="true" shapeRendering="crispEdges">
      {[[438,505],[463,546],[633,498],[673,534],[762,423],[788,446],[806,496],[771,541],[920,466],[954,489],[971,532],[1124,516],[1278,475],[1380,554],[541,571],[1019,563],[867,589],[598,578]].map(([x,y],i) =>
        <rect key={x} x={x} y={y} width={i%3 ? 7 : 12} height="5" fill={i%4 ? "#ffe3a0" : "#d6fbff"}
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
