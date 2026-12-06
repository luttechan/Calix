import { useEffect, useRef } from "react";

export function paintPixelTile(canvas: HTMLCanvasElement, image: HTMLImageElement, tile?: number) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const divisions = tile === undefined ? 1 : 2;
  const sourceWidth = Math.floor(image.naturalWidth / divisions);
  const sourceHeight = Math.floor(image.naturalHeight / divisions);
  const x = (tile ?? 0) % divisions * sourceWidth;
  const y = Math.floor((tile ?? 0) / divisions) * sourceHeight;
  canvas.width = sourceWidth;
  canvas.height = sourceHeight;
  context.imageSmoothingEnabled = false;
  context.drawImage(image, x, y, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
}

export function PixelScene({ src, tile, className, onReady }: {
  src: string; tile?: number; className?: string; onReady?: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const callback = useRef(onReady);
  callback.current = onReady;
  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    const image = new Image();
    image.onload = () => {
      paintPixelTile(frame, image, tile);
      callback.current?.();
    };
    image.onerror = () => callback.current?.();
    image.src = src;
    return () => { image.onload = image.onerror = null; };
  }, [src, tile]);
  return <canvas key={src + ":" + tile} ref={ref} width={256} height={144} className={className} aria-hidden="true" />;
}
