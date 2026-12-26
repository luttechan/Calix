import { useLayoutEffect, useRef } from "react";
import { paintPixelFruit } from "./pixelFruitArt";
import "./orchard-loading.css";

// Paint all four cels on mount. The compositor advances the strip without a timer.
function Walker({ index }: { index: number }) {
  const strip = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = strip.current?.getContext("2d");
    if (!ctx) return;
    const tile = document.createElement("canvas");
    tile.width = 40;
    tile.height = 32;
    const pet = tile.getContext("2d");
    if (!pet) return;
    paintPixelFruit(pet, index === 5 ? 0 : index, index === 5, false, undefined, false, false, false, true);
    const heel = [27, 28, 29, 28, 29, 30][index];
    ctx.clearRect(0, 0, 160, 36);
    for (let k = 0; k < 4; k++) {
      const x = 40 * k;
      const hop = k % 2;
      const stride = [3, 0, -3, 0][k];
      ctx.fillStyle = "#35416446";
      ctx.fillRect(x + 11 + hop, 34, 19 - 2 * hop, 1);
      for (const dir of [-1, 1]) {
        const offset = dir * stride;
        const foot = x + 20 + dir * 3 + offset;
        const level = 32 - Number(offset < 0);
        ctx.fillStyle = "#38223c";
        ctx.fillRect(x + 19 + dir * 3, 25, 2, 5);
        ctx.fillRect(foot - 1 - Math.trunc(offset / 2), 29, 2, 2);
        ctx.fillRect(foot - 1, 30, 2, level - 29);
        ctx.fillRect(foot - 1, level, 4, 2);
        ctx.fillStyle = "#fa9178";
        ctx.fillRect(foot, level, 2, 1);
      }
      ctx.drawImage(tile, x, 29 - heel - hop);
    }
  }, [index]);
  return <span><canvas ref={strip} width={160} height={36} /></span>;
}

export function OrchardParade() {
  return <div className="orchard-loading-track" aria-hidden="true">
    <div className="orchard-loading-parade">
      {Array.from({ length: 6 }, (_, index) => <Walker key={index} index={index} />)}
    </div>
  </div>;
}
