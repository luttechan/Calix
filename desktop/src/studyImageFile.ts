import { invoke, isTauri } from "@tauri-apps/api/core";
import { t } from "./i18n";

export const mayCopyImage = () =>
  typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function";

function renderPng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((file) => {
      if (file && file.type === "image/png") resolve(file);
      else reject(new Error(t("이미지를 만들지 못했습니다.")));
    }, "image/png"),
  );
}
export async function exportStudyImage(canvas: HTMLCanvasElement, name: string, copy = false) {
  if (copy) {
    if (!mayCopyImage()) throw Error(t("이미지를 복사하지 못했습니다."));
    const image = renderPng(canvas);
    await navigator.clipboard.write([new ClipboardItem({ "image/png": image })]);
    return true;
  }
  const png = await renderPng(canvas);
  if (isTauri()) {
    return await invoke<boolean>("save_study_image", await png.arrayBuffer(), {
      headers: { "x-calix-name": name },
    });
  }
  const link = document.createElement("a");
  const url = URL.createObjectURL(png);
  link.href = url;
  link.download = name + ".png";
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
  return true;
}
