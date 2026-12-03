import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";

const colors = {
  ink: "#242138", blush: "#ffad9e", leaf: "#50a779", leafLight: "#93db92",
  tomato: ["#91364e", "#eb5365", "#ff877e"],
  banana: ["#ae7629", "#f9c953", "#fff09a"],
  mango: ["#a75a30", "#f39d4a", "#ffcb74"],
  kiwi: ["#805236", "#91b75b", "#d8eaa2"],
  pineapple: ["#a86b32", "#e8ad4a", "#f9d979"],
  grape: ["#614c97", "#a484d9", "#c5b0ef"],
} as const;

export function PixelFruit({ tier, grape, name, fire, reaction, onStretch }: {
  tier: number; grape: boolean; name: string; fire: boolean; reaction: number; onStretch: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ pointer: number; start: number; side: number; pulled: boolean } | null>(null);
  const previousReaction = useRef(reaction);
  const [pull, setPull] = useState(0);
  const stretchable = tier === 0 && !grape;
  useEffect(() => {
    if (previousReaction.current === reaction) return;
    previousReaction.current = reaction;
    if (document.documentElement.hasAttribute("data-reduce-motion") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = canvas.current?.animate([
      { transform: "translateY(0) scale(1.04,.94)" },
      { transform: "translateY(-18px) scale(.97,1.05)", offset: 0.45 },
      { transform: "translateY(0) scale(1)" },
    ], { duration: 380, easing: "steps(9,end)" });
    return () => animation?.cancel();
  }, [reaction]);

  function startPull(event: PointerEvent<HTMLCanvasElement>) {
    if (!stretchable || event.button !== 0 || drag.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.x) / rect.width * 40;
    const y = (event.clientY - rect.y) / rect.height * 32;
    if (y < 16 || y > 24 || x < 12 || x > 28 || Math.abs(x - 20) < 3) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, start: event.clientX, side: x < 20 ? -1 : 1, pulled: false };
  }

  function movePull(event: PointerEvent<HTMLCanvasElement>) {
    const active = drag.current;
    if (event.pointerId !== active?.pointer) return;
    const distance = (event.clientX - active.start) * active.side / event.currentTarget.clientWidth;
    if (distance > 0.08) active.pulled = true;
    setPull(Math.max(0, Math.min(distance, 0.12)));
  }

  function releasePull(event: PointerEvent<HTMLCanvasElement>) {
    const active = drag.current;
    if (event.pointerId !== active?.pointer) return;
    drag.current = null;
    setPull(0);
    if (event.type === "pointerup" && active.pulled) onStretch();
  }

  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 40, 32);
    const box = (x: number, y: number, width: number, height: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, width, height);
    };
    const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
      for (let dy = -ry; dy <= ry; dy++) {
        const span = Math.floor(rx * Math.sqrt(1 - (dy / (ry + 0.5)) ** 2));
        box(x - span, y + dy, span * 2 + 1, 1, color);
      }
    };
    const fruit = (x: number, y: number, rx: number, ry: number, palette: readonly string[]) => {
      oval(x, y, rx, ry, palette[0]);
      oval(x, y - 1, rx - 1, ry - 1, palette[1]);
      box(x - Math.floor(rx / 2), y - Math.floor(ry / 2) - 1, Math.max(2, Math.floor(rx / 2)), 2, palette[2]);
    };
    const face = (x: number, y: number, spacing = 4) => {
      box(x - spacing, y, 2, 3, colors.ink);
      box(x + spacing - 1, y, 2, 3, colors.ink);
      box(x - spacing - 2, y + 3, 3, 1, colors.blush);
      box(x + spacing, y + 3, 3, 1, colors.blush);
      box(x - 1, y + 3, 3, 1, colors.ink);
      box(x, y + 4, 1, 1, colors.ink);
    };
    const crown = (x: number, y: number) => {
      box(x - 1, y - 4, 2, 6, colors.leafLight);
      box(x - 5, y - 1, 4, 2, colors.leaf);
      box(x + 1, y - 2, 5, 2, colors.leaf);
      box(x - 3, y + 1, 7, 2, colors.leafLight);
    };
    const bowl = (x: number, y: number, halfWidth: number) => {
      box(x - halfWidth, y, halfWidth * 2 + 1, 2, "#f8b99a");
      box(x - halfWidth + 1, y + 2, halfWidth * 2 - 1, 3, "#b45d6b");
      box(x - halfWidth + 3, y + 5, halfWidth * 2 - 5, 2, "#814358");
    };
    oval(20, 29, 13, 2, "#121f36");
    switch (tier) {
      case 0:
        if (grape) {
          for (const [x, y] of [[15, 13], [24, 13], [18, 20], [26, 20], [22, 25]]) fruit(x, y, 6, 5, colors.grape);
          crown(21, 8);
          face(21, 18, 3);
        } else {
          fruit(20, 18, 12, 10, colors.tomato);
          crown(20, 9);
          face(20, 17);
        }
        break;
      case 1:
        fruit(21, 20, 12, 8, colors.banana);
        fruit(11, 15, 5, 6, colors.banana);
        fruit(29, 14, 5, 5, colors.banana);
        box(8, 8, 3, 3, "#815b3b");
        box(30, 8, 3, 3, "#815b3b");
        face(20, 18);
        break;
      case 2:
        fruit(20, 18, 11, 11, colors.mango);
        fruit(25, 13, 6, 6, colors.tomato);
        box(12, 13, 4, 2, colors.mango[2]);
        crown(23, 7);
        face(20, 17);
        break;
      case 3:
        fruit(20, 18, 12, 10, ["#6d4537", "#85573d", "#c28b58"]);
        oval(20, 17, 9, 8, colors.kiwi[1]);
        oval(20, 17, 3, 4, colors.kiwi[2]);
        for (const [x, y] of [[15, 13], [18, 11], [23, 12], [26, 14], [14, 19], [25, 20], [17, 23], [22, 23]]) {
          box(x, y, 1, 1, colors.ink);
        }
        face(20, 16);
        break;
      case 4:
        fruit(20, 18, 9, 10, colors.pineapple);
        crown(20, 8);
        box(18, 3, 3, 5, colors.leafLight);
        for (const [x, y] of [[15, 12], [20, 11], [24, 13], [14, 23], [20, 25], [25, 23]]) {
          box(x, y, 2, 2, colors.pineapple[0]);
        }
        face(20, 17);
        break;
      case 5:
        bowl(20, 20, 13);
        fruit(13, 18, 4, 3, colors.tomato);
        fruit(20, 17, 4, 4, colors.kiwi);
        fruit(27, 18, 4, 3, colors.mango);
        box(16, 8, 1, 4, "#f9d6be");
        box(24, 6, 1, 5, "#f9d6be");
        box(17, 7, 1, 2, "#f9d6be");
        face(20, 21, 3);
        break;
      case 6:
        box(19, 2, 2, 27, "#dcb693");
        fruit(20, 7, 5, 4, colors.tomato);
        fruit(25, 10, 5, 3, colors.banana);
        fruit(16, 13, 5, 4, colors.mango);
        fruit(24, 16, 5, 4, colors.kiwi);
        fruit(16, 20, 5, 4, colors.pineapple);
        bowl(22, 23, 5);
        face(21, 14, 2);
        break;
      default:
        for (let y = 0; y < 18; y++) {
          const half = Math.floor(y * 0.76) + 1;
          box(22 - half, 8 + y, half * 2 + 1, 1, y < 5 ? "#dce2ff" : "#7189c7");
          box(22, 8 + y, half + 1, 1, y < 5 ? "#b6c3f0" : "#566fa9");
        }
        for (let y = 0; y < 13; y++) {
          const half = Math.floor(y * 0.69) + 1;
          box(13 - half, 15 + y, half * 2 + 1, 1, y < 3 ? "#cbdfff" : "#86a4d8");
        }
        face(22, 19);
        break;
    }
    if (fire) {
      box(34, 11, 2, 7, "#eb785b");
      box(32, 15, 6, 4, "#eb785b");
      box(34, 15, 2, 4, "#facc66");
    }
  }, [tier, grape, fire]);
  return <canvas ref={canvas} width={40} height={32} className="focus-pixel-fruit" role="img" aria-label={name}
    data-stretchable={stretchable || undefined} data-pulling={pull > 0 || undefined}
    style={pull ? { transform: `scaleX(${1 + pull})` } : undefined}
    onPointerDown={startPull} onPointerMove={movePull} onPointerUp={releasePull}
    onPointerCancel={releasePull} onLostPointerCapture={releasePull} />;
}
