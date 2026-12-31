import { tx } from "../labels";
import { integer, number } from "../math/numeric";
export interface Span {
  a: number;
  b: number;
  label: string;
}
export interface Tier {
  name: string;
  point: boolean;
  items: Span[];
}
export interface TimeGrid {
  min: number;
  max: number;
  tiers: Tier[];
}
export const tol = 1e-8;
export function blankGrid(duration: number, offset = 0): TimeGrid {
  return {
    min: offset,
    max: duration + offset,
    tiers: [
      { name: tx("발화"), point: false, items: [] },
      { name: tx("분절음"), point: false, items: [] },
    ],
  };
}
export function validGrid(g: any): g is TimeGrid {
  if (
    !g ||
    !Number.isFinite(g.max) ||
    !Number.isFinite(g.min) ||
    g.max <= g.min ||
    !Array.isArray(g.tiers) ||
    g.tiers.length > 96 ||
    g.tiers.length < 1
  )
    return false;
  let count = 0;
  for (const t of g.tiers) {
    if (
      typeof t?.name !== "string" ||
      typeof t?.point !== "boolean" ||
      !Array.isArray(t.items) ||
      (count += t.items.length) > 60000
    )
      return false;
    let prev = -Infinity;
    for (const i of t.items) {
      if (
        typeof i?.label !== "string" ||
        !Number.isFinite(i.a) ||
        !Number.isFinite(i.b) ||
        i.a < g.min - tol ||
        i.b > g.max + tol ||
        i.a < prev - tol ||
        (t.point ? i.b !== i.a || i.a <= prev : i.b <= i.a)
      )
        return false;
      prev = i.b;
    }
  }
  return true;
}
export function updateSpan(
  g: TimeGrid,
  idx: number,
  input: Span,
  replace = -1,
) {
  const t = g.tiers[idx];
  if (!t) throw Error(tx("주석 층을 선택하세요."));
  if (
    input.a < g.min ||
    input.b > g.max ||
    !Number.isFinite(input.a + input.b) ||
    (!t.point && input.b <= input.a)
  )
    throw Error(tx("주석 시간이 범위를 벗어났습니다."));
  const item = {
    a: input.a,
    b: t.point ? input.a : input.b,
    label: input.label,
  };
  const rows = t.items
    .filter((_, j) => j !== replace)
    .flatMap((s) => {
      if (
        !t.point &&
        s.label === "" &&
        item.a >= s.a - tol &&
        item.b <= s.b + tol
      ) {
        return [
          { a: s.a, b: item.a, label: "" },
          { a: item.b, b: s.b, label: "" },
        ].filter((q) => q.b - q.a > tol);
      }
      return [s];
    });
  for (const i of rows)
    if (
      t.point
        ? Math.abs(i.a - item.a) < tol
        : i.a < item.b - tol && item.a < i.b - tol
    )
      throw Error(
        tx("같은 층의 다른 주석과 겹칩니다. 기존 주석을 편집하거나 새 층을 추가하세요."),
      );
  const items = [...rows, item].sort((a, b) => a.a - b.a);
  const grid = {
    ...g,
    tiers: g.tiers.map((u, i) => (i === idx ? { ...u, items } : u)),
  };
  if (!validGrid(grid)) throw Error(tx("주석 시간 또는 전체 개수를 확인하세요."));
  return grid;
}
function fullTier(g: TimeGrid, t: Tier) {
  if (t.point) return t.items;
  const out: Span[] = [];
  let pos = g.min;
  for (const s of t.items) {
    if (s.a - pos > tol) {
      out.push({ a: pos, b: s.a, label: "" });
      pos = s.a;
    }
    out.push({ a: pos, b: s.b, label: s.label });
    pos = s.b;
  }
  if (pos < g.max - tol || !out.length)
    out.push({ a: pos, b: g.max, label: "" });
  else out[out.length - 1] = { ...out[out.length - 1], b: g.max };
  return out;
}
const quote = (s: string) => '"' + s.replaceAll('"', '""') + '"';
export function serializeGrid(g: TimeGrid) {
  if (!validGrid(g)) throw Error(tx("주석 층과 시간 범위를 확인하세요."));
  const lines = [
    'File type = "ooTextFile"',
    'Object class = "TextGrid"',
    "",
    "xmin = " + g.min,
    "xmax = " + g.max,
    "tiers? <exists>",
    "size = " + g.tiers.length,
    "item []:",
  ];
  g.tiers.forEach((t, i) => {
    const rows = fullTier(g, t),
      prefix = t.point ? "points" : "intervals";
    lines.push(
      "    item [" + (i + 1) + "]:",
      "        class = " + quote(t.point ? "TextTier" : "IntervalTier"),
      "        name = " + quote(t.name),
      "        xmin = " + g.min,
      "        xmax = " + g.max,
      "        " + prefix + ": size = " + rows.length,
    );
    rows.forEach((v, j) => {
      lines.push("        " + prefix + " [" + (j + 1) + "]:");
      if (t.point)
        lines.push(
          "            number = " + v.a,
          "            mark = " + quote(v.label),
        );
      else
        lines.push(
          "            xmin = " + v.a,
          "            xmax = " + v.b,
          "            text = " + quote(v.label),
        );
    });
  });
  return lines.join("\n") + "\n";
}
// In long and short text formats Praat interprets only free-standing
// numbers, double-quoted strings and flags. Ignore labels and indices.
function tokens(text: string) {
  const vals: { v: string; quoted: boolean }[] = [];
  const s = text.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  const re = /\s+|![^\n]*|"(?:[^"]|"")*"|[^\s"]+/gy;
  let i = 0;
  while (i < s.length) {
    re.lastIndex = i;
    const m = re.exec(s);
    if (!m) throw Error(tx("TextGrid에서 닫히지 않은 인용 부호를 발견했습니다."));
    const v = m[0];
    if (v.startsWith('"'))
      vals.push({ v: v.slice(1, -1).replaceAll('""', '"'), quoted: true });
    else if (/^(?:<[^>]+>|[+-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?)$/u.test(v))
      vals.push({ v, quoted: false });
    i += v.length;
    if (vals.length > 380000) throw Error(tx("너무 많은 TextGrid 항목입니다."));
  }
  return vals;
}
export function parseGrid(text: string) {
  const ts = tokens(text);
  let i = 0;
  const read = (quoted: boolean) => {
    if (!ts[i] || ts[i].quoted !== quoted)
      throw Error(tx("TextGrid {0}번째 값 형식이 잘못되었습니다.", i + 1));
    return ts[i++].v;
  };
  const str = () => read(true),
    num = () => number(read(false), tx("TextGrid 시간"));
  if (
    !["ooTextFile", "ooTextFile short"].includes(str()) ||
    str() !== "TextGrid"
  )
    throw Error(tx("Praat TextGrid 텍스트 파일을 선택하세요."));
  const min = num(),
    max = num();
  if (!(max > min) || read(false) !== "<exists>")
    throw Error(tx("시간 또는 주석 층을 확인하세요."));
  const n = integer(num(), 1, 96),
    tiers: Tier[] = [];
  for (let j = 0; j < n; j++) {
    const type = str(),
      point = type === "TextTier";
    if (!point && type !== "IntervalTier")
      throw Error(tx("IntervalTier와 TextTier만 지원합니다."));
    const name = str(),
      a = num(),
      b = num(),
      size = integer(num(), 0, 120001);
    if (Math.abs(a - min) > tol || Math.abs(b - max) > tol)
      throw Error(
        tx("층마다 시간 범위가 다른 파일입니다. Praat에서 먼저 범위를 맞추세요."),
      );
    const items: Span[] = [];
    let end = min;
    for (let k = 0; k < size; k++) {
      const l = num(),
        r = point ? l : num(),
        label = str();
      if (!point && (Math.abs(l - end) > tol || r <= l))
        throw Error(tx("겹치거나 끊어진 구간이 있습니다. {0}", name));
      // Preserve even empty annotated boundaries. Empty filler is emitted only on export.
      items.push({ a: l, b: r, label });
      end = r;
    }
    if (!point && Math.abs(end - max) > tol)
      throw Error(tx("마지막 구간을 확인하세요. {0}", name));
    tiers.push({ name, point, items });
  }
  const g = { min, max, tiers };
  if (i !== ts.length || !validGrid(g))
    throw Error(tx("시간 순서나 항목 수가 맞지 않습니다."));
  return g;
}
export async function readGridFile(file: File) {
  if (file.size > 12 * 1048576) throw Error(tx("TextGrid는 12 MiB까지 읽습니다."));
  const d = new Uint8Array(await file.arrayBuffer());
  const encoding =
    d[0] === 255 && d[1] === 254
      ? "utf-16le"
      : d[0] === 254 && d[1] === 255
        ? "utf-16be"
        : "utf-8";
  return parseGrid(new TextDecoder(encoding, { fatal: true }).decode(d));
}
export function captions(g: TimeGrid, i: number) {
  if (!g.tiers[i] || g.tiers[i].point)
    throw Error(tx("자막에는 구간 층을 선택하세요."));
  function fmt(ms: number) {
    const two = (s: number) => String(s).padStart(2, "0");
    return (
      [
        two(Math.floor(ms / 3600000)),
        two(Math.floor(ms / 60000) % 60),
        two(Math.floor(ms / 1000) % 60),
      ].join(":") +
      "," +
      String(ms % 1000).padStart(3, "0")
    );
  }
  const list = g.tiers[i].items.filter((i) => i.label.trim());
  if (!list.length) throw Error(tx("자막으로 내보낼 내용이 없습니다."));
  return list
    .map((q, k) => {
      const start = Math.round((q.a - g.min) * 1000),
        end = Math.round((q.b - g.min) * 1000);
      if (!(end > start)) throw Error(tx("1 ms보다 짧은 자막을 확인하세요."));
      return (
        k +
        1 +
        "\r\n" +
        fmt(start) +
        " --> " +
        fmt(end) +
        "\r\n" +
        q.label.trim().replace(/(?:[\r\n][ \t]*)+/g, "\r\n") +
        "\r\n"
      );
    })
    .join("\r\n");
}
