import { imageType } from "./avatar";
import { t } from "./i18n";

export type DayPhoto = { id: string; thumb: string };
export type MonthPhotos = Record<string, DayPhoto[]>;
export type PhotoPair = { image: string; thumb: string };
export type PhotoSource = HTMLImageElement | HTMLCanvasElement;

export async function loadSurface(url: string) {
  const img = new Image();
  if (/^https?:\/\/orchard\.localhost\//.test(url)) img.crossOrigin = "anonymous";
  img.src = url;
  try {
    await img.decode();
  } catch {
    throw Error(t("사진을 읽지 못했습니다."));
  }
  if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > 65_000_000)
    throw Error(t("사진을 읽지 못했습니다."));
  return img;
}

export async function localImage(file: File) {
  if (!file.size || file.size > 25 * 1024 * 1024) throw Error(t("25MB 이하의 사진을 선택하세요."));
  let mime: string;
  try {
    mime = imageType(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  } catch {
    throw Error(t("사진은 PNG, JPG, WebP 형식만 지원합니다."));
  }
  const url = URL.createObjectURL(file.slice(0, file.size, mime));
  try {
    return await loadSurface(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function coverBox(
  srcW: number,
  srcH: number,
  width: number,
  height: number,
  x = 0.5,
  y = 0.5,
  zoom = 1,
) {
  const scale = Math.max(width / srcW, height / srcH) * zoom;
  const w = Math.min(srcW, width / scale),
    h = Math.min(srcH, height / scale);
  return { x: Math.max(0, srcW - w) * x, y: Math.max(0, srcH - h) * y, w, h };
}
export function drawCover(
  ctx: CanvasRenderingContext2D,
  source: PhotoSource,
  x: number,
  y: number,
  w: number,
  h: number,
  px = 0.5,
  py = 0.5,
  zoom = 1,
) {
  const src = coverBox(
    source instanceof HTMLImageElement ? source.naturalWidth : source.width,
    source instanceof HTMLImageElement ? source.naturalHeight : source.height,
    w,
    h,
    px,
    py,
    zoom,
  );
  ctx.drawImage(source, src.x, src.y, src.w, src.h, x, y, w, h);
}

function shrink(source: HTMLImageElement, thumb: boolean) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw Error(t("사진을 읽지 못했습니다."));
  const limit = thumb ? 12_288 : 230_400;
  const W = source.naturalWidth,
    H = source.naturalHeight;
  const steps = thumb
    ? [
        [192, 0.86],
        [192, 0.72],
        [192, 0.54],
        [192, 0.32],
      ]
    : [
        [1600, 0.83],
        [1440, 0.76],
        [1260, 0.72],
        [1080, 0.64],
        [900, 0.52],
        [768, 0.45],
      ];
  for (const [length, quality] of steps) {
    const scale = Math.min(length / Math.max(W, H), 1);
    canvas.width = thumb ? 192 : Math.max(1, Math.round(W * scale));
    canvas.height = thumb ? 192 : Math.max(1, Math.round(H * scale));
    ctx.fillStyle = "#f9f5e9";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (thumb) drawCover(ctx, source, 0, 0, 192, 192);
    else ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    // Re-encode only the oriented pixels. Original file names and EXIF never reach the journal.
    const data = canvas.toDataURL("image/webp", quality);
    if (data.startsWith("data:image/webp;base64,") && data.length <= 23 + 4 * Math.floor(limit / 3))
      return data;
  }
  throw Error(t("사진을 읽지 못했습니다."));
}

export async function preparePhotos(files: File[]): Promise<PhotoPair[]> {
  const result: PhotoPair[] = [];
  for (const file of files) {
    const source = await localImage(file);
    result.push({ image: shrink(source, false), thumb: shrink(source, true) });
  }
  return result;
}
