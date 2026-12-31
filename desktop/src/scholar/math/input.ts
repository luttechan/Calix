import { scholarLocale, tx } from "../labels";
import { expression } from "./expressions";
import { number, type Pt, type Extent, finite } from "./numeric";
import { readCSV } from "../io";
export function scalar(
  raw: string,
  label = tx("값"),
  lo = -Infinity,
  hi = Infinity,
) {
  let value: number;
  try {
    value = finite(expression(raw, [])({}));
  } catch {
    throw Error(tx("{0}에 유한한 실수를 입력하세요.", label));
  }
  return number(value, label, lo, hi);
}
export function interval(a: string, b: string, label = tx("구간")): Extent {
  const x = scalar(a, tx("{0} 시작", label)),
    y = scalar(b, tx("{0} 끝", label));
  if (
    !(y > x) ||
    !Number.isFinite(y - x) ||
    y - x <= Math.max(Math.abs(x), Math.abs(y)) * Number.EPSILON * 10
  )
    throw Error(tx("{0}의 시작값과 끝값을 확인하세요.", label));
  return [x, y];
}
export function list(s: string, cap = 10000) {
  const arr = s.trim().split(/[\s,;،؛]+/);
  if (arr.length > cap)
    throw Error(tx("입력 한도는 {0}개입니다.", cap.toLocaleString(scholarLocale())));
  return arr.map((n, i) => scalar(n, tx("{0}번째 값", i + 1)));
}
export function matrix(raw: string, cap = 100) {
  const lines = raw
    .trim()
    .split(/[\n;؛]+/)
    .filter((s) => s.trim());
  if (!lines.length || lines.length > cap)
    throw Error(tx("행 수는 1 ~ {0}입니다.", cap));
  const m = lines.map((line) => list(line, cap));
  if (m.some((r) => r.length !== m[0].length))
    throw Error(tx("행마다 원소 수가 다릅니다."));
  return m;
}
export function pairs(s: string, cap = 5000): Pt[] {
  if (!s.trim()) return [];
  const data = readCSV(s, undefined, cap + 1);
  if (data[0].length !== 2) throw Error(tx("관측 자료는 x, y 두 열로 입력하세요."));
  if (data[0].every((v) => !/^[+\-.\d٠-٩۰-۹٫−]/u.test(v.trim()) && v.trim()))
    data.shift();
  if (!data.length || data.length > cap)
    throw Error(tx("관측 자료는 1~{0}쌍이어야 합니다.", cap));
  return data.map(([a, b], i) => [
    number(a, tx("{0}행 x", i + 1)),
    number(b, tx("{0}행 y", i + 1)),
  ]);
}
