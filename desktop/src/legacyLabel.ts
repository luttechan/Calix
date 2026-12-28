import type { Snapshot } from "./types";

export function legacyLabel(mode: NonNullable<Snapshot["legacyImport"]>["mode"], recovery = false) {
  if (recovery) return "1.x 기록과 복구본";
  if (mode === "copy") return "기존 2.0 기록으로 돌아가기";
  if (mode === "local") return "가져온 1.x 기록 열기";
  return "1.x 기록 가져오기";
}
