import { performanceMode } from "./performanceMode";

export type SheetImage = HTMLImageElement | ImageBitmap;
export const sheetWidth = (image: SheetImage) => "naturalWidth" in image ? image.naturalWidth : image.width;
export const sheetHeight = (image: SheetImage) => "naturalHeight" in image ? image.naturalHeight : image.height;

// Limit transient full-size decodes as well as the size of the retained image.
// Two sources at once in balanced mode, one at a time on low-memory machines.
let decoding = 0;
const queue: Array<() => void> = [];
function runNext() {
  const mode = performanceMode();
  const limit = mode === "low" ? 1 : mode === "balanced" ? 2 : Infinity;
  while (queue.length && decoding < limit) {
    decoding++;
    queue.shift()!();
  }
}
export async function decodeSheetImage(load: () => Promise<HTMLImageElement>, resolution: "budget" | "original" = "budget") {
  const mode = performanceMode();
  if (mode === "standard") return { image: await load(), scaleX: 1, scaleY: 1 };
  await new Promise<void>(resolve => { queue.push(resolve); runNext(); });
  try {
    const image = await load();
    // Registered character sheets share the queue, but retain the master pixels.
    if (resolution === "original") return { image, scaleX: 1, scaleY: 1 };
    const w = image.naturalWidth, h = image.naturalHeight;
    const ratio = mode === "low" ? 0.5 : 0.75;
    if (w > 768 && h > 512 && typeof createImageBitmap === "function") {
      try {
        const bitmap = await createImageBitmap(image, {
          resizeWidth: Math.round(w * ratio), resizeHeight: Math.round(h * ratio),
          resizeQuality: "high",
        });
        return { image: bitmap, scaleX: bitmap.width / w, scaleY: bitmap.height / h };
      } catch { /* The decoded original also works in older WebViews. */ }
    }
    return { image, scaleX: 1, scaleY: 1 };
  } finally {
    decoding--;
    runNext();
  }
}
