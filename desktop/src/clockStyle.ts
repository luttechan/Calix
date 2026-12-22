export const scenes = {
  auto: "자동",
  morning: "동트는 호수",
  noon: "한낮의 호수",
  sunset: "해 질 녘",
  midnight: "달빛 호수",
  metro: "별빛 도시",
  peaks: "눈 덮인 산",
  woods: "여름 숲",
  coast: "푸른 해변",
  orbit: "지구의 밤",
  glacier: "오로라",
  fields: "보리밭",
  rain: "비 오는 창가",
  linen: "아침 안개",
  ink: "먹빛",
  gradient: "두 가지 색",
  photo: "내 사진",
} as const;
export type Scene = keyof typeof scenes;
export const filters = {
  original: ["원본", "none"],
  soft: ["소프트", "saturate(.86) brightness(1.12) contrast(.87)"],
  mono: ["흑백", "grayscale(1)"],
  cinema: ["시네마", "saturate(.82) contrast(1.3) brightness(.91)"],
  warm: ["햇살", "sepia(.28) saturate(1.2)"],
  dusk: ["라벤더", "sepia(.12) hue-rotate(28deg) saturate(1.08)"],
  cool: ["청량", "hue-rotate(-17deg) saturate(1.22)"],
  sepia: ["오래된 사진", "sepia(.83) contrast(.93)"],
} as const;

export const sliders = [
  ["blur", "블러", 0, 24, "px"],
  ["brightness", "밝기", 35, 155, "%"],
  ["contrast", "대비", 50, 160, "%"],
  ["saturation", "채도", 0, 200, "%"],
  ["shade", "그림자", 0, 90, "%"],
] as const;
export type ClockStyle = {
  scene: Scene;
  effect: keyof typeof filters;
  blur: number;
  brightness: number;
  contrast: number;
  saturation: number;
  shade: number;
  flip: boolean;
  start: string;
  end: string;
  align: "left" | "right";
  ink: "white" | "black";
  photoKey: string;
};
export const resetEffects = {
  effect: "original",
  blur: 0,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  shade: 18,
  flip: false,
} as const;
export const defaultStyle: ClockStyle = {
  ...resetEffects,
  scene: "auto",
  start: "#193a62",
  end: "#477e95",
  align: "left",
  ink: "white",
  photoKey: "",
};

export const filtersCSS = (style: ClockStyle) =>
  [
    style.effect !== "original" && filters[style.effect][1],
    style.brightness !== 100 && "brightness(" + style.brightness + "%)",
    style.contrast !== 100 && "contrast(" + style.contrast + "%)",
    style.saturation !== 100 && "saturate(" + style.saturation + "%)",
    style.blur > 0 && "blur(" + style.blur + "px)",
  ]
    .filter(Boolean)
    .join(" ") || "none";

export function cropWindow(width: number, height: number, zoom: number, x: number, y: number, exam = false) {
  const ratio = exam ? 16 / 9 : 20 / 7;
  const w = Math.min(width, height * ratio) / zoom,
    h = w / ratio;
  return { x: ((width - w) * x) / 100, y: ((height - h) * y) / 100, width: w, height: h };
}
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
export function exportCrop(image: HTMLImageElement, zoom: number, x: number, y: number, exam = false) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("사진을 열지 못했습니다.");
  const rect = cropWindow(image.naturalWidth, image.naturalHeight, zoom, x, y, exam);
  const sizes = rect.width > 1440 ? [1920, 1440, 960] : rect.width > 960 ? [1440, 960] : [960];
  for (const w of sizes) {
    canvas.width = w;
    canvas.height = exam ? (w * 9) / 16 : (w * 7) / 20;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#162438";
    ctx.fillRect(0, 0, w, canvas.height);
    ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, w, canvas.height);
    const src = canvas.toDataURL("image/webp", 0.94);
    if (src.startsWith("data:image/webp;base64,") && src.length <= 1_400_000) return src;
  }
  throw new Error("시계 배경 사진을 확인하세요.");
}
