import { useEffect, useRef } from "react";

type Act = 1 | 2 | 3;

export function OathBackdrop({ act }: { act: Act }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const ctx = context;
    const width = ctx.canvas.width, height = ctx.canvas.height;
    const center = width / 2, horizon = 332;
    const accent = ["#c399cc", "#a9cbef", "#e5cc9d"][act - 1];
    const glow = ctx.createRadialGradient(center, horizon, 12, center, horizon, 620);
    glow.addColorStop(0, ["#25192e", "#121f38", "#3b312d"][act - 1]);
    glow.addColorStop(1, "#070810");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    function line(x1: number, y1: number, x2: number, y2: number, color: string) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    if (act === 1) {
      // Rows step down toward the sealed door, leaving a dark central aisle.
      for (const side of [-1, 1]) for (const depth of [3, 2, 1, 0]) {
        const x = center + side * (248 + (3 - depth) * 122);
        const top = depth * 24 - 30, bottom = 627 - depth * 66;
        ctx.fillStyle = depth % 2 ? "#100e19" : "#0d0c17";
        ctx.fillRect(x - 55, top, 110, bottom - top);
        line(x - 55, top, x - 55, bottom, "#6c537475");
        line(x + 54, top, x + 54, bottom, "#6c537475");
        for (let shelf = top + 48; shelf < bottom; shelf += 52) {
          const colors = ["#38283a", "#473347", "#292335", "#554052"];
          for (let book = 0; book < 12; book++) {
            const bookHeight = 17 + (book * 13 + depth * 19) % 22;
            ctx.fillStyle = colors[(book + Math.abs(shelf) + depth) % colors.length];
            ctx.fillRect(x - 48 + book * 8, shelf - bookHeight, 6, bookHeight);
          }
          line(x - 53, shelf, x + 54, shelf, "#76647d85");
        }
      }
    } else if (act === 2) {
      let seed = 41;
      for (let i = 0; i < 102; i++) {
        seed = (seed * 16807) % 2147483647;
        const x = seed % width;
        seed = (seed * 16807) % 2147483647;
        const y = seed % (horizon + 105);
        ctx.fillStyle = i % 6 === 0 ? accent : "#86a7cc55";
        const size = i % 6 === 0 ? 2 : 1;
        ctx.fillRect(x, y, size, size);
      }
    }

    for (const side of [-1, 1]) {
      for (const depth of [0, 1, 2, 3, 4]) {
        const x = center + side * (116 + depth * 118);
        const top = 185 - depth * 75, bottom = 430 + depth * 66;
        if (act !== 1) {
          ctx.fillStyle = "#0a0c17";
          ctx.fillRect(x - 10, top, 20, bottom - top);
          line(x + side * 9, top, x + side * 9, bottom, accent + "65");
          line(x, top, center, horizon - 110, accent + "26");
        }
        line(x, bottom, center, horizon, accent + "3b");
      }
    }
    for (let row = 1; row < 10; row++) {
      const y = horizon + row * row * 5;
      line(0, y, width, y, accent + "21");
    }
  }, [act]);

  return <>
    <canvas ref={canvas} width={1280} height={720} className="oath-backdrop" aria-hidden="true" />
    <div className="oath-architecture" aria-hidden="true">
      {act === 1 ? <div className="oath-door"><i /><i /><b /></div>
        : act === 2 ? <div className="oath-lanterns">
          {Array.from({ length: 7 }, (_, index) => <i key={index} style={{ animationDelay: `${4.04 + index * .30}s` }} />)}
        </div>
        : <div className="oath-gateway"><b /><i /><i /></div>}
    </div>
  </>;
}
