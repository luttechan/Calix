import { useEffect, useRef } from "react";

export const focusScenes = [
  { id: "orchard", days: 1, name: "과수원", tint: "#498677" },
  { id: "city", days: 7, name: "별밤 도시", tint: "#8971ac" },
  { id: "river", days: 30, name: "달빛 강", tint: "#499ad0" },
  { id: "forest", days: 90, name: "수정 숲", tint: "#54ae9b" },
  { id: "islands", days: 180, name: "구름 위 정원", tint: "#d394a7" },
  { id: "heaven", days: 365, name: "별의 바다", tint: "#a888d8" },
] as const;
export type FocusScene = typeof focusScenes[number]["id"];

const palettes = {
  orchard: ["#172b4c", "#76ab9c", "#234650", "#34675b", "#f1dba0"],
  city: ["#11182f", "#5f4f72", "#232944", "#323851", "#ffe1a2"],
  river: ["#141e45", "#6ba4be", "#263c67", "#355776", "#cbf4fa"],
  forest: ["#102942", "#438475", "#214b5a", "#2d635e", "#a4f6e3"],
  islands: ["#35335b", "#dab0b9", "#554d79", "#936e94", "#ffe2c2"],
  heaven: ["#100d2c", "#735d93", "#2e2857", "#50457e", "#f5d9ff"],
} as const;

export function FocusScenery({ scene }: { scene: FocusScene }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const [night, horizon, ridge, foreground, light] = palettes[scene];
    const width = 384;
    const height = 216;
    let seed = 319;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, night);
    sky.addColorStop(.64, horizon);
    sky.addColorStop(1, night);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = light;
    for (let i = 0; i < 95; i++) {
      ctx.globalAlpha = .22 + random() * .6;
      ctx.fillRect(Math.floor(random() * width), Math.floor(random() * 136), i % 11 ? 1 : 2, 1);
    }
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(275, 55, scene === "heaven" ? 22 : 11, 0, Math.PI * 2);
    ctx.fill();

    if (scene === "city") {
      for (let x = -6; x < width;) {
        const size = 10 + Math.floor(random() * 18);
        const roof = 57 + Math.floor(random() * 74);
        ctx.fillStyle = x % 3 ? ridge : foreground;
        ctx.fillRect(x, roof, size, 147 - roof);
        for (let floor = roof + 7; floor < 143; floor += 7) {
          for (let column = x + 3; column < x + size - 1; column += 4) {
            if (random() < .45) {
              ctx.fillStyle = random() < .35 ? "#d6b8f3" : light;
              ctx.fillRect(column, floor, 2, 2);
            }
          }
        }
        x += size + 3;
      }
    } else {
      ctx.fillStyle = ridge;
      for (let x = 0; x < width; x++) {
        const peak = Math.floor(100 + 15 * Math.sin(x / 41) + 8 * Math.sin(x / 15));
        ctx.fillRect(x, peak, 1, 148 - peak);
      }
    }

    if (scene === "islands" || scene === "forest" || scene === "orchard") {
      for (let i = 0; i < 10; i++) {
        const x = Math.floor(random() * width);
        const y = 86 + Math.floor(random() * 58);
        const size = 9 + Math.floor(random() * 19);
        ctx.fillStyle = foreground;
        if (scene === "islands") {
          for (let depth = 0; depth < size; depth++) {
            const span = Math.ceil(size * (1 - depth / size));
            ctx.fillRect(x - span, y + depth, span * 2, 1);
          }
          ctx.fillStyle = light;
          ctx.fillRect(x - size, y, size * 2, 2);
        } else {
          for (let layer = 0; layer < 4; layer++) {
            const spread = 3 + layer * 3;
            ctx.fillRect(x - spread, y - size + layer * 5, spread * 2, 5);
          }
          ctx.fillRect(x - 1, y - size + 18, 3, 12);
          ctx.fillStyle = light;
          ctx.fillRect(x + 4, y - size + 10, 2, 3);
        }
      }
    }
    ctx.fillStyle = night;
    ctx.fillRect(0, 147, width, height - 147);
    for (let i = 0; i < 330; i++) {
      const y = 149 + Math.floor(random() * 65);
      const x = Math.floor(random() * width);
      const reflection = Math.abs(x - 275) < 8 + (y - 149) * .64;
      ctx.fillStyle = reflection ? light : (i % 3 ? foreground : ridge);
      ctx.globalAlpha = reflection ? .6 : .5;
      ctx.fillRect(x, y, 1 + Math.floor(random() * 12), 1);
    }
    ctx.globalAlpha = 1;
  }, [scene]);
  return <canvas ref={canvas} width={384} height={216} className="focus-scene-canvas" aria-hidden="true" />;
}

export const hyperRewards = [
  { id: 1, days: 100, name: "Hyper I", tint: "#6bf0dc" },
  { id: 2, days: 200, name: "Hyper II", tint: "#c39cff" },
  { id: 3, days: 300, name: "Hyper III", tint: "#ffd685" },
] as const;

export function readFocusInventory(key: "game" | "profile" | "card" | "scenery", fallback = "") {
  try { return localStorage.getItem("calix-focus-" + key) ?? fallback; }
  catch { return fallback; }
}

export function saveFocusInventory(key: "game" | "profile" | "card", value: string) {
  try { localStorage.setItem("calix-focus-" + key, value); }
  catch { /* Keep in-memory selection. */ }
}
