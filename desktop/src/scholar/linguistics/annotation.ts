import { tx, localizedKey } from "../labels";
import { readCSV } from "../io";
import { integer } from "../math/numeric";
import { mathInput } from "../math/localNumber";
export type Entry = {
  id: string;
  source: string;
  context: string;
  target: string;
  from: number;
  to: number;
  doc: string;
  left: string;
  right: string;
  comment: string;
};
export const fields = [
  "항목 ID",
  "출처",
  "원문",
  "대상",
  "시작 (UTF-16)",
  "끝 (제외)",
  "문서 ID",
  "주석 A",
  "주석 B",
  "메모",
];
export const asRow = (e: Entry) => [
  e.id,
  e.source,
  e.context,
  e.target,
  e.from,
  e.to,
  e.doc,
  e.left,
  e.right,
  e.comment,
];
export const validEntries = (x: unknown) =>
  Array.isArray(x) &&
  x.length <= 5000 &&
  x.every(
    (e) =>
      e &&
      [
        "id",
        "source",
        "context",
        "target",
        "doc",
        "left",
        "right",
        "comment",
      ].every((k) => typeof e[k] === "string") &&
      Number.isInteger(e.from) &&
      Number.isInteger(e.to),
  ) &&
  new Set(x.map((e) => e.id)).size === x.length;
export function importEntries(text: string) {
  const [header, ...data] = readCSV(text, undefined, 5001);
  const match = (...labels: string[]) =>
    header.findIndex((s) => labels.some(key => localizedKey(key, s)));
  const a = match("a", "coder a", "주석 a"),
    b = match("b", "coder b", "주석 b"),
    id = match("id", "항목 id"),
    firstCol = match("시작 (utf-16)", "start"),
    endCol = match("끝 (제외)", "end"),
    sourceCol = match("출처", "source"),
    contextCol = match("문맥", "text", "원문"),
    targetCol = match("대상", "target"),
    docCol = match("문서 id", "doc"),
    noteCol = match("메모", "memo");
  if (!data.length || a < 0 || b < 0)
    throw Error(tx("첫 줄에 A, B 또는 주석 A, 주석 B로 두 열을 지정하세요."));
  const entries = data.map((v, i) => {
    const offset=(cell:string|undefined)=>{
      const s=mathInput((cell??"").trim()).replace(/^−/,"-");
      if(!s) return -1;
      return integer(/^-?\d+$/.test(s)?Number(s):NaN,-1,10_000_000);
    };
    const from=offset(v[firstCol]), to=offset(v[endCol]);
    if((from<0)!==(to<0) || from>to) throw Error(tx("{0}행의 시작 위치와 끝 위치를 확인하세요.",i+2));
    return {
      id: v[id]?.trim() || crypto.randomUUID(),
      source: v[sourceCol] || String(i + 1),
      context: v[contextCol] || "",
      target: v[targetCol] || "",
      from,
      to,
      doc: v[docCol] || "",
      left: v[a].trim(),
      right: v[b].trim(),
      comment: v[noteCol] || "",
    };
  });
  if (!validEntries(entries)) throw Error(tx("항목 ID는 중복될 수 없습니다."));
  return entries;
}
export function agreement(entries: Entry[], weighted: string, order: string) {
  const pairs = entries
    .map((e) => [e.left.trim(), e.right.trim()])
    .filter(([a, b]) => a && b);
  const n = pairs.length;
  if (!n) throw Error(tx("두 주석자가 모두 분류한 항목이 없습니다."));
  const labels = Array.from(new Set(pairs.flat()));
  if (labels.length > 120)
    throw Error(tx("비교할 수 있는 범주는 최대 120개입니다."));
  if (weighted !== "none") {
    const rank = order
      .split(/[,;،؛\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (
      new Set(rank).size !== rank.length ||
      !rank.length ||
      rank.length > 120 ||
      !labels.every((s) => rank.includes(s))
    )
      throw Error(
        tx("순서가 있는 모든 범주를 작은 값부터 쉼표로 구분해 입력하세요."),
      );
    labels.splice(0, labels.length, ...rank);
  }
  const k = labels.length,
    mat = labels.map(() => labels.map(() => 0)),
    left = labels.map(() => 0),
    right = labels.map(() => 0);
  let hit = 0;
  for (const [a, b] of pairs) {
    const i = labels.indexOf(a),
      j = labels.indexOf(b);
    mat[i][j]++;
    left[i]++;
    right[j]++;
    if (a === b) hit++;
  }
  let observed = 0,
    expected = 0;
  for (let i = 0; i < k; i++)
    for (let j = 0; j < k; j++) {
      const distance = Math.abs(i - j) / Math.max(1, k - 1);
      const loss =
        weighted === "linear"
          ? distance
          : weighted === "squared"
            ? distance ** 2
            : Number(i !== j);
      observed += (mat[i][j] * loss) / n;
      expected += (left[i] / n) * (right[j] / n) * loss;
    }
  return {
    n,
    skipped: entries.length - n,
    labels,
    mat,
    left,
    right,
    agreement: hit / n,
    pe: 1 - expected,
    po: 1 - observed,
    kappa: expected === 0 ? null : 1 - observed / expected,
  };
}
