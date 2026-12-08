import { useEffect, useRef } from "react";
import { motionReduced } from "./motion";

const accents = [
  ["#86dcff", "#ffe8bf", "#ac9afa"], ["#ffe3a0", "#78b6f7", "#ee9a88"],
  ["#7deddb", "#ddd2ff", "#f7cc82"], ["#7ae8e9", "#c9faff", "#82a5ff"],
  ["#fff1bb", "#f3a6be", "#c1a0e7"], ["#ffdf96", "#eea269", "#b5afe8"],
  ["#eed8ff", "#bdabff", "#88e5dc"], ["#f9b6dd", "#8566f5", "#ffd39d"],
  ["#fff3bc", "#ffc983", "#9da7f7"], ["#fff0c3", "#c5fbff", "#ad9fec"],
] as const;

function paintGenesisMotion(ctx: CanvasRenderingContext2D, stage: number, seconds: number) {
  const palette = accents[stage - 20];
  if (!palette) return;
  const [main, second, third] = palette;
  const t = seconds * 0.65;
  ctx.clearRect(0, 0, 320, 180);

  function pixel(x: number, y: number, width: number, height: number, color: string, alpha = 1) {
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.fillRect(Math.round(x), Math.round(y), width, height);
  }

  function spark(x: number, y: number, radius: number, color: string, alpha: number) {
    pixel(x - radius, y, radius * 2 + 1, 1, color, alpha);
    pixel(x, y - radius, 1, radius * 2 + 1, color, alpha);
    pixel(x, y, 1, 1, "#fffaff", alpha);
  }

  switch (stage) {
    case 20: // Moving light split by the stone ribs.
      for (let i = 0; i < 5; i++) {
        const shift = Math.sin(t + i * .8) * 9;
        for (let y = 6; y < 124; y++) {
          const x = 87 + i * 30 + (y - 35) * (i - 2) * .19 + shift;
          pixel(x, y, 2 + Math.floor(y / 38), 1, palette[i % 3], .21 * (1 - y / 135));
        }
        spark(86 + i * 30 + shift, 21 + i * 11, 3, palette[i % 3], .68);
      }
      break;
    case 21: // Planets on two crossing inclined tracks.
      for (let i = 0; i < 4; i++) {
        const phase = t * (i % 2 ? -.8 : 1) + i * Math.PI / 2;
        const x = 160 + 97 * Math.cos(phase);
        const y = 72 + 25 * Math.sin(phase) + (x - 160) * (i % 2 ? -.26 : .26);
        pixel(x - 3, y - 2, 6, 4, i % 2 ? second : main, .9);
        spark(x, y, 2, "#fff7db", .75);
      }
      break;
    case 22: // Star fruit drops out of the exposed roots and sinks.
      for (let i = 0; i < 13; i++) {
        const p = (t * .16 + i * .107) % 1;
        const x = 48 + (i * 53) % 225 + Math.sin(p * 9 + i) * 9;
        const y = 43 + p * 100;
        spark(x, y, i % 3 ? 1 : 2, palette[i % 3], Math.sin(p * Math.PI) * .87);
        if (y > 114) pixel(x - 1, 116 + (y - 114) * .6, 4, 1, main, .33);
      }
      break;
    case 23: // Foam breaks into bright moving wave crests.
      for (let i = 0; i < 6; i++) {
        const x = (i * 59 + t * 32) % 392 - 36;
        const y = 99 + i * 9;
        for (let step = 0; step < 24; step++) {
          const crest = Math.sin(step / 23 * Math.PI) * (5 + i * .5);
          pixel(x + step * 2, y - crest, step % 5 === 0 ? 3 : 2, 1, i % 2 ? main : second, .44);
        }
      }
      break;
    case 24: // Terraced lanterns rise and leave drifting petals.
      for (let i = 0; i < 13; i++) {
        const p = (t * .19 + i * .13) % 1;
        const x = 13 + i * 24 + Math.sin(t + i) * 12;
        const y = 132 - p * 115;
        const alpha = Math.sin(p * Math.PI) * .8;
        pixel(x - 2, y, 5, 5, second, alpha * .38);
        pixel(x, y + 1, 2, 3, main, alpha);
        pixel(x + 6, y + 8, 3, 1, third, alpha * .8);
      }
      break;
    case 25: // Sand drops from the upper reservoir into a growing pile.
      for (let i = 0; i < 38; i++) {
        const p = (t * .63 + i * .153) % 1;
        const y = 55 + p * 62;
        const x = 160 + Math.sin(i * 19 + p * 4) * (1 + p * 17);
        pixel(x, y, 1 + (i % 5 === 0 ? 1 : 0), 1, i % 4 ? main : second, Math.sin(p * Math.PI) * .86);
      }
      for (const x of [39, 280]) {
        const phase = t * .6;
        const leaf = x + Math.sin(phase) * 12;
        for (let i = 0; i < 15; i++) pixel(x + (leaf - x) * i / 14, 63 + i, 1, 2, third, .58);
      }
      break;
    case 26: // Beacons hand their light into the central monad.
      for (let ray = 0; ray < 6; ray++) {
        const a = (ray * 58 + 14) * Math.PI / 180;
        const progress = (t * .29 + ray * .13) % 1;
        const x = 160 + Math.cos(a) * 130 * (1 - progress);
        const y = 73 + Math.sin(a) * 48 * (1 - progress);
        for (let i = 0; i < 8; i++) {
          pixel(x + Math.cos(a) * i * 2, y + Math.sin(a) * i, 2, 1, palette[ray % 3], (8-i) / 12);
        }
        spark(x, y, 2, main, .84);
      }
      break;
    case 27: // Lens-distorted starlight moves around the rim of the void.
      for (let i = 0; i < 40; i++) {
        const phase = t * .64 + i * Math.PI / 20;
        const radius = 62 + (i % 6) * 5;
        const x = 160 + radius * Math.cos(phase);
        const y = 72 + radius * .44 * Math.sin(phase) - (x - 160) * .17;
        pixel(x, y, 2 + i % 3, 1, palette[i % 3], .52 + .25 * Math.sin(phase));
      }
      break;
    case 28: // Successive beacons rise through the hanging city.
      for (let i = 0; i < 8; i++) {
        const p = (t * .28 + i * .14) % 1;
        const x = 36 + i * 36;
        const y = 127 - p * (83 - 4 * Math.abs(3 - i));
        pixel(x, y, 1, 15, second, .22 * Math.sin(p * Math.PI));
        spark(x, y, i % 3 + 1, palette[i % 3], .78 * Math.sin(p * Math.PI));
      }
      break;
    case 29: // Glowing streams make their way toward the final constellation.
      for (let i = 0; i < 25; i++) {
        const p = (t * .22 + i * .076) % 1;
        const a = i * 2.39;
        const x = 160 + Math.cos(a + p * 1.5) * (130 - p * 113);
        const y = 74 + Math.sin(a + p * 1.5) * (52 - p * 46);
        spark(x, y, i % 5 ? 1 : 3, palette[i % 3], Math.sin(p * Math.PI) * .78);
      }
      break;
  }
  ctx.globalAlpha = 1;
}

export function GenesisMotion({ tier }: { tier: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = ref.current?.getContext("2d");
    if (!context) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let start = 0;
    let last = -100;
    const update = (now: number) => {
      start ||= now;
      if (now - last >= 1000 / 24) {
        paintGenesisMotion(context, tier, (now - start) / 1000);
        last = now;
      }
      frame = requestAnimationFrame(update);
    };
    const restart = () => {
      cancelAnimationFrame(frame);
      start = 0;
      last = -100;
      if (motionReduced()) paintGenesisMotion(context, tier, 1.4);
      else frame = requestAnimationFrame(update);
    };
    const observer = new MutationObserver(restart);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-reduce-motion"] });
    media.addEventListener("change", restart);
    restart();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      media.removeEventListener("change", restart);
    };
  }, [tier]);
  return <canvas ref={ref} className="genesis-motion" width={320} height={180} aria-hidden="true" />;
}
