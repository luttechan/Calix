import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { fruitFace, paintPixelFruit } from "./pixelFruitArt";
import { paintStudyPet } from "./transcendencePreview";

const gearSlots = ["weapon", "trinket"] as const;
export type FruitGear = Partial<Record<typeof gearSlots[number], { art: ReactNode; grip: "diagonal" | "center" | "side" }>>;

function setGrip(layer: HTMLElement, pixels: Uint8ClampedArray, slot: typeof gearSlots[number], eye: number) {
  const side = slot === "weapon" ? 1 : -1;
  const end = Math.min(26, eye + (side === 1 ? 4 : 6));
  const edge = side === 1 ? 34 : 4;
  for (let y = end; y >= end - 4; y--) {
    for (let x = edge; side * (x - edge) > -20; x -= side) {
      const index = (40 * y + x) * 4;
      if (!pixels[index + 3]) continue;
      const inside = index - 8 * side;
      const color = pixels[inside + 3] ? inside : index;
      layer.style.setProperty("--" + slot + "-x", (x + side * 0.9) / 40 * 100 + "%");
      layer.style.setProperty("--" + slot + "-y", (y + 0.5) / 32 * 100 + "%");
      layer.style.setProperty("--" + slot + "-grip", `rgb(${pixels[color]} ${pixels[color + 1]} ${pixels[color + 2]})`);
      return;
    }
  }
}

export function PixelFruit({ tier, grape, name, fire, reaction, onStretch, scene = false, perched = false, gear, crying = false }: {
  tier: number; grape: boolean; name: string; fire: boolean; reaction?: number; onStretch?: () => void; scene?: boolean; perched?: boolean;
  gear?: FruitGear;
  crying?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const equippedSprite = useRef<HTMLSpanElement>(null);
  const hasWeapon = Boolean(gear?.weapon);
  const hasTrinket = Boolean(gear?.trinket);
  const equipped = hasWeapon || hasTrinket;
  const drag = useRef<{ pointer: number; start: number; side: number; pulled: boolean } | null>(null);
  const previousReaction = useRef(reaction);
  const [pull, setPull] = useState(0);
  const stretchable = Boolean(onStretch);
  const [angry, setAngry] = useState(false);
  const reactionTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(reactionTimer.current), []);
  function reactToPull() {
    clearTimeout(reactionTimer.current);
    setAngry(true);
    reactionTimer.current = setTimeout(() => setAngry(false), 850);
    onStretch?.();
  }
  useEffect(() => {
    if (previousReaction.current === reaction) return;
    previousReaction.current = reaction;
    if (document.documentElement.hasAttribute("data-reduce-motion") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = (equippedSprite.current ?? canvas.current)?.animate([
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
    const [center, eyes, spacing] = fruitFace(tier, grape);
    const distance = Math.abs(x - center);
    if (y < eyes - 1 || y > eyes + 7 || distance < 2 || distance > spacing + 5) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, start: event.clientX, side: x < center ? -1 : 1, pulled: false };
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
    if (event.type === "pointerup" && active.pulled) reactToPull();
  }

  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const layer = equippedSprite.current;
    paintPixelFruit(ctx, tier, grape, fire, undefined, scene, angry, false, perched, layer ? () => {
      const pixels = ctx.getImageData(0, 0, 40, 32).data;
      const [, eye] = fruitFace(tier, grape);
      if (hasWeapon) setGrip(layer, pixels, "weapon", eye);
      if (hasTrinket) setGrip(layer, pixels, "trinket", eye);
    } : undefined, crying);
  }, [tier, grape, fire, scene, angry, perched, hasWeapon, hasTrinket, crying]);
  const stretch = pull ? { transform: `scaleX(${1 + pull})` } : undefined;
  const figure = <canvas ref={canvas} width={40} height={32} className="focus-pixel-fruit" role="img" aria-label={name}
    data-angry={angry || undefined} data-stretchable={stretchable || undefined} data-pulling={pull > 0 || undefined}
    style={equipped ? undefined : stretch}
    onPointerDown={startPull} onPointerMove={movePull} onPointerUp={releasePull}
    onPointerCancel={releasePull} onLostPointerCapture={releasePull} />;
  if (!equipped) return figure;
  return <span className="fruit-equipped-sprite" ref={equippedSprite}
    style={stretch}>
    {figure}
    {gearSlots.map(slot => {
      const item = gear?.[slot];
      return item && <span key={slot} className="fruit-gear-anchor" data-slot={slot} aria-hidden="true">
        <span className="fruit-gear-art" data-grip={item.grip}>{item.art}</span>
        <i className="fruit-gear-grip" />
      </span>;
    })}
  </span>;
}

export function StudyPixelSprite({ tier, grape, sleeping = false }: { tier: number; grape: boolean; sleeping?: boolean }) {
  const still = useRef<HTMLCanvasElement>(null);
  const turn = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const first = still.current?.getContext("2d");
    const second = turn.current?.getContext("2d");
    if (first) paintStudyPet(first, tier, grape, 0, sleeping);
    if (second) paintStudyPet(second, tier, grape, 1, sleeping);
  }, [tier, grape, sleeping]);
  return <span className="focus-study-sprite" aria-hidden="true">
    <canvas ref={still} width={40} height={32} />
    <canvas ref={turn} width={40} height={32} />
  </span>;
}
