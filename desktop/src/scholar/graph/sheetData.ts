import { tx } from "../labels";
import { uid, bag } from "../model";
import type { Pt } from "../math/numeric";
import { fmt } from "../math/numeric";
import { scalar } from "../math/input";

export const maxRows = 64;
export const maxPairs = 1000;
export const themes = [
  ["#b93b51", "#ff8898"],
  ["#1864cd", "#79baff"],
  ["#07846c", "#4fd3b0"],
  ["#804ec5", "#c39aff"],
  ["#bd5e13", "#ffad62"],
  ["#162436", "#f0f4fa"],
  ["#bb3488", "#f494ca"],
  ["#14899d", "#61e4ec"],
] as const;
export type Cell = [string, string];
export type Slider = { min: string; max: string; step: string; speed: number; bounce: boolean };
export type Row = {
  id: string;
  kind: "expression" | "table" | "note";
  text: string;
  color: number;
  visible: boolean;
  weight: number;
  dash: "solid" | "dash" | "dot";
  alpha: number;
  label: string;
  link: boolean;
  points: Cell[];
  index: number;
  slider: Slider;
  start: string;
  end: string;
};
export type WindowBox = { left: number; right: number; bottom: number; top: number };
export type GraphPrefs = {
  bounds: WindowBox;
  equal: boolean;
  grid: "square" | "polar" | "none";
  xAxis: boolean;
  yAxis: boolean;
  numbers: boolean;
  degrees: boolean;
  minor: boolean;
  showPOI: boolean;
  xlabel: string;
  ylabel: string;
};
export type Sheet = { items: Row[]; prefs: GraphPrefs };
export const homeBounds: WindowBox = { left: -10, right: 10, bottom: -6, top: 6 };
export const defaultPrefs: GraphPrefs = {
  bounds: homeBounds,
  equal: true,
  grid: "square",
  xAxis: true,
  yAxis: true,
  numbers: true,
  degrees: false,
  minor: true,
  showPOI: true,
  xlabel: "",
  ylabel: "",
};
export function newRow(kind: Row["kind"] = "expression", text = "", n = 0): Row {
  return {
    id: uid(),
    kind,
    text,
    color: n % themes.length,
    visible: true,
    weight: 2.6,
    dash: "solid",
    alpha: 0.19,
    label: "",
    link: false,
    points:
      kind === "table"
        ? [
            ["", ""],
            ["", ""],
            ["", ""],
          ]
        : [],
    index: 1,
    slider: { min: "-10", max: "10", step: "", speed: 1, bounce: true },
    start: "",
    end: "",
  };
}
export function newSheet(): Sheet {
  return { items: [newRow()], prefs: defaultPrefs };
}
export function blank(row: Row) {
  return row.kind === "expression" && !row.text.trim();
}
export function emptyRow(sheet: Sheet, kind: Row["kind"] = "expression", text = "") {
  const r = newRow(kind, text, sheet.items.length);
  if (kind === "table") {
    const used = new Set(sheet.items.filter((x) => x.kind === "table").map((x) => x.index));
    while (used.has(r.index)) r.index++;
  }
  return r;
}
export function usable(box: unknown): box is WindowBox {
  if (!bag(box)) return false;
  const { left, right, bottom, top } = box as WindowBox;
  return (
    [left, right, top, bottom].every((n) => Number.isFinite(n) && Math.abs(n) <= 1e12) &&
    right - left > Math.max(1e-10, 1e-13 * Math.abs(right)) &&
    top - bottom > Math.max(1e-10, 1e-13 * Math.abs(top))
  );
}
const str = (s: unknown, n = 600) => typeof s === "string" && s.length <= n;
function rowOk(a: unknown): a is Row {
  if (!bag(a)) return false;
  const r = a as Row;
  return (
    str(r.id, 72) &&
    /^[\w-]+$/.test(r.id) &&
    ["expression", "note", "table"].includes(r.kind) &&
    str(r.text, r.kind === "note" ? 3000 : 600) &&
    Number.isInteger(r.color) &&
    r.color >= 0 &&
    r.color < themes.length &&
    typeof r.visible === "boolean" &&
    Number.isFinite(r.weight) &&
    r.weight >= 0.5 &&
    r.weight <= 8 &&
    Number.isFinite(r.alpha) &&
    r.alpha >= 0 &&
    r.alpha <= 1 &&
    ["solid", "dash", "dot"].includes(r.dash) &&
    str(r.label, 80) &&
    typeof r.link === "boolean" &&
    Array.isArray(r.points) &&
    r.points.length <= maxPairs &&
    r.points.every((p) => Array.isArray(p) && p.length === 2 && p.every((x) => str(x, 100))) &&
    Number.isInteger(r.index) &&
    r.index > 0 &&
    r.index <= 999 &&
    bag(r.slider) &&
    str(r.slider.min, 42) &&
    str(r.slider.max, 42) &&
    str(r.slider.step, 42) &&
    Number.isFinite(r.slider.speed) &&
    r.slider.speed >= 0.125 &&
    r.slider.speed <= 8 &&
    typeof r.slider.bounce === "boolean" &&
    str(r.start, 42) &&
    str(r.end, 42)
  );
}
export function isSheet(value: unknown): value is Sheet {
  if (!bag(value) || !bag(value.prefs) || !Array.isArray(value.items)) return false;
  const p = value.prefs;
  return (
    value.items.length > 0 &&
    value.items.length <= maxRows &&
    value.items.every(rowOk) &&
    new Set(value.items.map((r) => r.id)).size === value.items.length &&
    usable(p.bounds) &&
    [p.equal, p.xAxis, p.yAxis, p.numbers, p.degrees, p.minor, p.showPOI].every(
      (v) => typeof v === "boolean",
    ) &&
    str(p.xlabel, 26) &&
    str(p.ylabel, 26) &&
    ["square", "polar", "none"].includes(String(p.grid))
  );
}
export function fitAxes(box: WindowBox, width: number, height: number) {
  const scale = Math.max((box.right - box.left) / width, (box.top - box.bottom) / height);
  const x = (box.left + box.right) / 2,
    y = (box.bottom + box.top) / 2;
  const result = {
    left: x - (scale * width) / 2,
    right: x + (scale * width) / 2,
    bottom: y - (scale * height) / 2,
    top: y + (scale * height) / 2,
  };
  return usable(result) ? result : box;
}
export function zoomAt(
  bounds: WindowBox,
  anchor: Pt,
  factor: number,
  axis: "xy" | "x" | "y" = "xy",
): WindowBox {
  const [x, y] = anchor,
    { left, right, top, bottom } = bounds,
    fx = axis === "y" ? 1 : factor,
    fy = axis === "x" ? 1 : factor;
  const next = {
    left: x + (left - x) * fx,
    right: x + (right - x) * fx,
    top: y + (top - y) * fy,
    bottom: y + (bottom - y) * fy,
  };
  return usable(next) ? next : bounds;
}
export function slide(box: WindowBox, x: number, y: number) {
  const { left, right, bottom, top } = box;
  const next = { left: left + x, right: right + x, top: top + y, bottom: bottom + y };
  return usable(next) ? next : box;
}
export type Scale = { min: number; max: number; step: number };
export function scaleOf(s: Slider): Scale {
  const min = scalar(s.min, tx("최솟값")),
    max = scalar(s.max, tx("최댓값")),
    step = s.step.trim() ? scalar(s.step, tx("간격")) : 0;
  if (max <= min || Math.max(Math.abs(min), Math.abs(max)) > 1e9)
    throw Error(tx("최솟값 < 최댓값"));
  if ((s.step.trim() && step <= 0) || step > max - min) throw Error(tx("간격 범위를 확인하세요."));
  return { min, max, step };
}
export function stepped(s: Scale, n: number) {
  const { min, max, step } = s;
  const v = step
    ? min +
      Math.min(
        Math.floor((max - min) / step + 1e-10),
        Math.max(0, Math.round((n - min) / step)),
      ) *
        step
    : n;
  return Number(fmt(Math.min(max, Math.max(min, v)), 12));
}
export function cellsOf(text: string): Cell[] {
  // Blank cells must stay on the same spreadsheet row and axis.
  const rows = text.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n");
  if (rows.length > maxPairs) throw Error(tx("표당 최대 1,000행"));
  return rows.map((raw) => {
    const cells = raw.includes("\t")
      ? raw.split("\t")
      : /[,،]/.test(raw)
        ? raw.split(/[,،]/)
        : raw.trim().split(/\s+/);
    if (cells.length > 2 || cells.some((x) => x.length > 100))
      throw Error(tx("두 열, 칸당 최대 100자"));
    return [cells[0].trim(), cells[1]?.trim() ?? ""];
  });
}
export function withExample(key: string): Sheet {
  const make = (texts: string[], bounds = homeBounds) => ({
    items: texts.map((s, i) => newRow("expression", s, i)),
    prefs: { ...defaultPrefs, bounds },
  });
  switch (key) {
    case "tangent":
      return make(["f(x)=0.16x^3-1.4x", "a=2", "y=f'(a)(x-a)+f(a)", "(a,f(a))"]);
    case "region":
      return make(["x^2+y^2 ≤ 25", "y>0.5x-1 {-6<x<6}", "x=3", "(-2,3)"]);
    case "polar":
      return {
        ...make(["r=4sin(3θ)", "(5cos(t),5sin(t))"]),
        prefs: { ...defaultPrefs, grid: "polar" },
      };
    case "fit": {
      const table = newRow("table");
      table.points = [
        ["-4", "-1.8"],
        ["-2", "-1"],
        ["0", "1.2"],
        ["2", "1.9"],
        ["3", "3.7"],
        ["5", "4.3"],
      ];
      return {
        items: [table, newRow("expression", "y_1 ~ m x_1 + b", 1)],
        prefs: defaultPrefs,
      };
    }
    case "parts":
      return make(["f(x)={x<-2:2,x<1:x^2-2,1-x}", "g(x)=sin(x) {-6≤x≤6}"]);
    default:
      return make(["y=a sin(x)+b", "a=2", "b=1", "y=0.4x"]);
  }
}
