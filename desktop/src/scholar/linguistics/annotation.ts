import { readCSV } from "../io";
import { integer } from "../math/numeric";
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
    header.findIndex((s) => labels.includes(s.trim().toLowerCase()));
  const a = match("a", "coder a", "주석 a"),
    b = match("b", "coder b", "주석 b"),
    id = match("id", "항목 id");
  if (!data.length || a < 0 || b < 0)
    throw Error("첫 줄에 A, B 또는 주석 A, 주석 B로 두 열을 지정하세요.");
  const entries = data.map((v, i) => {
    const start = v[match("시작 (utf-16)", "start")],
      end = v[match("끝 (제외)", "end")];
    const from = start ? integer(+start, -1, 10_000_000) : -1;
    return {
      id: v[id]?.trim() || crypto.randomUUID(),
      source: v[match("출처", "source")] || String(i + 1),
      context: v[match("문맥", "text", "원문")] || "",
      target: v[match("대상", "target")] || "",
      from,
      to: end ? integer(+end, from, 10_000_000) : -1,
      doc: v[match("문서 id", "doc")] || "",
      left: v[a].trim(),
      right: v[b].trim(),
      comment: v[match("메모", "memo")] || "",
    };
  });
  if (!validEntries(entries)) throw Error("항목 ID는 중복될 수 없습니다.");
  return entries;
}
export function agreement(entries: Entry[], weighted: string, order: string) {
  const pairs = entries
    .map((e) => [e.left.trim(), e.right.trim()])
    .filter(([a, b]) => a && b);
  const n = pairs.length;
  if (!n) throw Error("두 주석자가 모두 분류한 항목이 없습니다.");
  const labels = Array.from(new Set(pairs.flat()));
  if (labels.length > 120)
    throw Error("범주는 120가지까지 비교할 수 있습니다.");
  if (weighted !== "none") {
    const rank = order
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (
      new Set(rank).size !== rank.length ||
      !rank.length ||
      rank.length > 120 ||
      !labels.every((s) => rank.includes(s))
    )
      throw Error(
        "순서가 있는 모든 범주를 작은 값부터 쉼표로 구분해 입력하세요.",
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
