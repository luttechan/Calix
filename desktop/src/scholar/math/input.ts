import { expression } from "./expressions";
import { number, type Pt, type Extent, finite } from "./numeric";
import { readCSV } from "../io";
export function scalar(
  raw: string,
  label = "값",
  lo = -Infinity,
  hi = Infinity,
) {
  try {
    return number(finite(expression(raw, [])({})), label, lo, hi);
  } catch (e) {
    if (e instanceof Error && e.message.startsWith(label + " 범위")) throw e;
    throw Error(label + "에 유한한 실수를 입력하세요.");
  }
}
export function interval(a: string, b: string, label = "구간"): Extent {
  const x = scalar(a, label + " 시작"),
    y = scalar(b, label + " 끝");
  if (
    !(y > x) ||
    !Number.isFinite(y - x) ||
    y - x <= Math.max(Math.abs(x), Math.abs(y)) * Number.EPSILON * 10
  )
    throw Error(label + "의 시작값과 끝값을 확인하세요.");
  return [x, y];
}
export function list(s: string, cap = 10000) {
  const arr = s.trim().split(/[\s,;]+/);
  if (arr.length > cap)
    throw Error("값은 " + cap.toLocaleString() + "개까지 입력할 수 있습니다.");
  return arr.map((n, i) => scalar(n, i + 1 + "번째 값"));
}
export function matrix(raw: string, cap = 100) {
  const lines = raw
    .trim()
    .split(/[\n;]+/)
    .filter((s) => s.trim());
  if (!lines.length || lines.length > cap)
    throw Error("행 수는 1 ~ " + cap + "입니다.");
  const m = lines.map((line) => list(line, cap));
  if (m.some((r) => r.length !== m[0].length))
    throw Error("행마다 원소 수가 다릅니다.");
  return m;
}
export function pairs(s: string, cap = 5000): Pt[] {
  if (!s.trim()) return [];
  const data = readCSV(s, undefined, cap + 1);
  if (data[0].length !== 2) throw Error("관측 자료는 x, y 두 열로 입력하세요.");
  if (data[0].every((v) => !/^[+\-.\d]/.test(v.trim()) && v.trim()))
    data.shift();
  if (!data.length || data.length > cap)
    throw Error("관측 자료는 1 ~ " + cap + "쌍까지 읽을 수 있습니다.");
  return data.map(([a, b], i) => [
    number(a, i + 1 + "행 x"),
    number(b, i + 1 + "행 y"),
  ]);
}
