import { useEffect, useRef } from "react";

// Paint once at sprite resolution. Only the composited backdrop moves.
export function ChaliceLandscape() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const w = 480, h = 270, shore = 175, moonX = 318;
    let seed = 291;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const sky = ctx.createLinearGradient(0, 0, 0, shore);
    sky.addColorStop(0, "#0b122b");
    sky.addColorStop(.62, "#454361");
    sky.addColorStop(1, "#b08a89");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, shore);
    for (let i = 0; i < 100; i++) {
      ctx.fillStyle = i % 5 ? "#aaaac2" : "#fff0d3";
      ctx.fillRect(Math.floor(random() * w), Math.floor(random() * 100), 1, 1);
    }
    ctx.fillStyle = "#f4dfc1";
    ctx.beginPath();
    ctx.arc(moonX, 80, 13, 0, Math.PI * 2);
    ctx.fill();
    // Each ridge has its own silhouette and atmospheric depth.
    for (const [layer, color] of ["#787086", "#504e69", "#32364e"].entries()) {
      ctx.fillStyle = color;
      for (let x = 0; x < w; x++) {
        const crest = Math.sin(x / 48 + layer * 2) * 14 + Math.sin(x / 18 + layer) * 5
          + Math.abs(Math.sin(x / 73 + layer)) * 16;
        const y = Math.round(110 + layer * 18 + crest);
        ctx.fillRect(x, y, 1, shore - y);
      }
    }
    const lake = ctx.createLinearGradient(0, shore, 0, h);
    lake.addColorStop(0, "#59566c");
    lake.addColorStop(1, "#141e33");
    ctx.fillStyle = lake;
    ctx.fillRect(0, shore, w, h - shore);
    for (let i = 0; i < 540; i++) {
      const depth = random(), x = random() * w;
      const reflected = Math.abs(x - moonX) < 4 + depth * 37;
      ctx.fillStyle = reflected ? "#e9c69b88" : "#a9a4bf23";
      ctx.fillRect(Math.floor(x), Math.floor(shore + depth * 95), 1 + Math.floor(random() * (2 + depth * 9)), 1);
    }
    // Dark banks close the frame around the open water.
    ctx.fillStyle = "#101829";
    for (let x = 0; x < w; x++) {
      const edge = Math.pow(Math.abs(x / w * 2 - 1), 3);
      const y = Math.round(276 - edge * 68 + Math.sin(x / 13) * 3);
      ctx.fillRect(x, y, 1, h - y);
    }
  }, []);
  return <canvas ref={ref} width={480} height={270} className="focus-finale-landscape" aria-hidden="true" />;
}
