import { tx } from "../labels";
import type { Pt } from "../math/numeric";
import { fmt } from "../math/numeric";
import { projection, type View } from "./geometry";
import type { PlotRow, Knob } from "./relation";
import {
  blank,
  emptyRow,
  isSheet,
  newSheet,
  stepped,
  maxRows,
  usable,
  type WindowBox,
  type Sheet,
  type Row,
  type Cell,
} from "./sheetData";

export function fromCalculator(saved: unknown, input: string, degrees: boolean) {
  const prior = isSheet(saved) ? saved : newSheet();
  const one = prior.items.length === 1 && blank(prior.items[0]);
  const sheet = one ? { ...prior, prefs: { ...prior.prefs, degrees } } : prior;
  if (!input.trim()) return sheet;
  if (input.length > 600) throw Error(tx("수식당 최대 600자"));
  const slot = sheet.items.find(blank);
  if (slot) return changed(sheet, slot.id, { text: input });
  if (sheet.items.length >= maxRows) throw Error(tx("최대 {0}개", maxRows));
  return { ...sheet, items: sheet.items.concat(emptyRow(sheet, "expression", input)) };
}

export function changed(s: Sheet, id: string, patch: Partial<Row>) {
  return { ...s, items: s.items.map((r) => (r.id === id ? { ...r, ...patch } : r)) };
}
export function insert(s: Sheet, after: string, rows: Row[]) {
  const items = s.items.slice();
  if (rows.length + items.length > maxRows) throw Error(tx("최대 {0}개", maxRows));
  const idx = items.findIndex((r) => r.id === after);
  items.splice(idx < 0 ? items.length : idx + 1, 0, ...rows);
  return { ...s, items };
}
export function reorder(s: Sheet, id: string, at: number) {
  const from = s.items.findIndex((r) => r.id === id);
  if (from === -1 || from === at || at < 0 || at >= s.items.length) return s;
  const items = s.items.slice();
  const [item] = items.splice(from, 1);
  items.splice(at, 0, item);
  return { ...s, items };
}
export function knobText(k: Knob, n: number) {
  return k.name + "=" + fmt(k.scale ? stepped(k.scale, n) : n, 12);
}
function literalPoint(text: string, save: (i: 0 | 1, source: string) => string) {
  const start = text.indexOf("(");
  let depth = 0,
    comma = -1;
  for (let i = start; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === "," && depth === 1) comma = i;
    else if (text[i] === ")" && !--depth && comma !== -1) {
      return (
        text.slice(0, start + 1) +
        save(0, text.slice(start + 1, comma)) +
        "," +
        save(1, text.slice(comma + 1, i)) +
        text.slice(i)
      );
    }
  }
  return text;
}
export function translateDot(
  sheet: Sheet,
  rows: PlotRow[],
  id: string,
  index: number,
  point: Pt,
): Sheet {
  const source = rows.find((r) => r.row.id === id);
  if (!source || !point.every(Number.isFinite)) return sheet;
  const row = source.row;
  if (row.kind === "table") {
    if (!row.points[index]) return sheet;
    const pair = row.points[index].map((s, i) =>
      Number.isFinite(Number(s)) && s.trim() ? fmt(point[i], 11) : s,
    ) as Cell;
    return changed(sheet, id, { points: row.points.map((p, i) => (i === index ? pair : p)) });
  }
  const movable = source.paths[0]?.movable;
  if (!movable) return sheet;
  const values = new Map<string, number>();
  const text = literalPoint(row.text, (i, str) => {
    const v = movable[i];
    if (v === "#") return fmt(point[i], 11);
    if (v && !values.has(v)) values.set(v, point[i]);
    return str;
  });
  if (text.length > 600) return sheet;
  return {
    ...sheet,
    items: rows.map(({ row: r, knob }) => {
      if (r.id === id) return { ...r, text };
      if (!knob || !values.has(knob.name)) return r;
      return { ...r, text: knobText(knob, values.get(knob.name)!) };
    }),
  };
}
export function animateValue(knob: Knob, seconds: number, speed: number, bounce: boolean) {
  const s = knob.scale;
  if (!s) return knob.value;
  if (seconds === 0 || speed === 0) return stepped(s,knob.value);
  const span = s.max - s.min;
  const t = Math.max(0, Math.min(1, (knob.value - s.min) / span)) + (seconds * speed) / 5;
  const value = s.min + span * (bounce ? 1 - Math.abs(1 - (t % 2)) : t % 1);
  if (s.step) return stepped(s, value);
  // Resolve continuous motion to at least 10,000 positions across this range.
  // Range inputs with a user-defined increment always keep that increment.
  const decimals = Math.min(100, Math.max(0, Math.ceil(4 - Math.log10(span))));
  return stepped(s, Number(value.toFixed(decimals)));
}
export function framePoints(data: Pt[], view: View): WindowBox {
  if (!data.length) throw Error(tx("표에 표시할 좌표가 없습니다."));
  const xs = data.map((v) => v[0]),
    ys = data.map((v) => v[1]);
  const a = Math.min(...xs),
    b = Math.max(...xs),
    c = Math.min(...ys),
    d = Math.max(...ys);
  const { dx, dy } = projection(view);
  const mx = (b - a || Math.max(1, dx * 20)) * 0.18,
    my = (d - c || Math.max(1, dy * 20)) * 0.18;
  const box = { left: a - mx, right: b + mx, bottom: c - my, top: d + my };
  if (!usable(box)) throw Error(tx("표의 좌표 범위가 너무 큽니다."));
  return box;
}
export function series(sheet: Sheet, table: Row) {
  const reserved = sheet.items.map((r) => r.text.toLowerCase()).join("\n");
  const names = "mbacdefghjklmnopqrsuvwz"
    .split("")
    .filter(
      (v, i, a) =>
        a.indexOf(v) === i &&
        v !== "e" &&
        !new RegExp("(?:^|[^a-z])" + v + "(?:\\s*(?:=|\\()|\\s*x[_\\d]|\\s*$)", "m").test(
          reserved,
        ),
    );
  if (names.length < 2) throw Error(tx("사용 가능한 회귀계수 없음"));
  return "y_" + table.index + " ~ " + names[0] + " x_" + table.index + " + " + names[1];
}
export function unitTable(eq: string, start = -4, end = 4) {
  const m = eq.match(/^\s*([a-z])\s*\(\s*[a-z]\s*\)\s*=/i);
  if (!m) return [];
  return Array.from(
    { length: end - start + 1 },
    (_, i) => [String(start + i), m[1] + "(" + (start + i) + ")"] as Cell,
  );
}
export function asSample(input: string, selection: [number, number], token: string) {
  const [a, b] = selection,
    selected = input.slice(a, b),
    part = token.split("□");
  const text =
    input.slice(0, a) + part[0] + (part.length > 1 ? selected + part[1] : "") + input.slice(b);
  return { text, pos: a + part[0].length + (part.length > 1 ? selected.length : 0) };
}
