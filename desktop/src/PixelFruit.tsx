import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { paintPixelFruit } from "./pixelFruitArt";


export function PixelFruit({ tier, grape, name, fire, reaction, onStretch, scene = false }: {
  tier: number; grape: boolean; name: string; fire: boolean; reaction?: number; onStretch?: () => void; scene?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ pointer: number; start: number; side: number; pulled: boolean } | null>(null);
  const previousReaction = useRef(reaction);
  const [pull, setPull] = useState(0);
  const stretchable = tier === 0 && !grape && Boolean(onStretch);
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
    if (event.type === "pointerup" && active.pulled) onStretch?.();
  }

  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    paintPixelFruit(ctx, tier, grape, fire, undefined, scene);
  }, [tier, grape, fire, scene]);
  return <canvas ref={canvas} width={40} height={32} className="focus-pixel-fruit" role="img" aria-label={name}
    data-stretchable={stretchable || undefined} data-pulling={pull > 0 || undefined}
    style={pull ? { transform: `scaleX(${1 + pull})` } : undefined}
    onPointerDown={startPull} onPointerMove={movePull} onPointerUp={releasePull}
    onPointerCancel={releasePull} onLostPointerCapture={releasePull} />;
}

export function StudyPixelSprite({ tier, grape }: { tier: number; grape: boolean }) {
  const still = useRef<HTMLCanvasElement>(null);
  const turn = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const first = still.current?.getContext("2d");
    const second = turn.current?.getContext("2d");
    if (first) paintPixelFruit(first, tier, grape, false, 0);
    if (second) paintPixelFruit(second, tier, grape, false, 1);
  }, [tier, grape]);
  return <span className="focus-study-sprite" aria-hidden="true">
    <canvas ref={still} width={40} height={32} />
    <canvas ref={turn} width={40} height={32} />
  </span>;
}
