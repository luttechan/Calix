import { useSyncExternalStore } from "react";

export const performanceOptions = [
  ["standard", "기본", "기본 화질과 화면 효과"],
  ["balanced", "균형", "배경 블러 끔, 이미지 캐시 축소"],
  ["low", "저사양", "시스템 메모리 3.5GB 기준, 모션과 이미지 해상도 축소"],
] as const;
export type PerformanceMode = typeof performanceOptions[number][0];

// A PC's resource budget must not follow the user's study data to other devices.
const key = "calix-performance";
const listeners = new Set<() => void>();
export function readPerformanceMode(): PerformanceMode {
  try {
    const value = localStorage.getItem(key);
    if (value === "low" || value === "balanced") return value;
  } catch { /* A restricted WebView can use a session-only setting. */ }
  return "standard";
}
let mode = readPerformanceMode();
export const performanceMode = () => mode;
export function onPerformanceChange(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function usePerformanceMode() {
  return useSyncExternalStore(onPerformanceChange, performanceMode, performanceMode);
}
export function applyPerformanceMode() {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.performance = mode;
}
export function setPerformanceMode(value: PerformanceMode) {
  let saved = true;
  try {
    if (value === "standard") localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { saved = false; }
  if (value !== mode) {
    mode = value;
    applyPerformanceMode();
    for (const listener of listeners) listener();
  }
  return saved;
}
