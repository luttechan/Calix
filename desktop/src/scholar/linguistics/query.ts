import { tx } from "../labels";
import { type Sentence } from "./conllu";

export const allRelations = {
  rel: "",
  dir: "",
  word: "",
  head: "",
  pos: "",
  headpos: "",
  feature: "",
  min: "",
  max: "",
};
export function queryEdges(
  all: Sentence[],
  q: typeof allRelations,
  skipPunct = true,
) {
  const normalized = (v: string) => v.trim().normalize("NFC").toLowerCase();
  const choices = (v: string) =>
    new Set(v.split("|").map(normalized).filter(Boolean));
  const words = choices(q.word),
    heads = choices(q.head),
    rels = choices(q.rel);
  const features = q.feature.split("|").map(normalized).filter(Boolean);
  const match = (f: Set<string>, cols: string[]) =>
    !f.size || f.has(normalized(cols[1])) || f.has(normalized(cols[2]));
  const distance = (v: string, def: number) => {
    if (v.trim() === "") return def;
    if (!/^[1-9]\d*$/.test(v.trim()) || !Number.isSafeInteger(+v))
      throw Error(tx("거리에는 1 이상의 정수를 입력하세요."));
    return +v;
  };
  const lo = distance(q.min, 1),
    hi = distance(q.max, Infinity);
  if (hi < lo) throw Error(tx("최대 거리가 최소 거리보다 작습니다."));
  const table: (string | number)[][] = [];
  let count = 0,
    total = 0,
    left = 0;
  for (const [k, s] of all.entries()) {
    if (s.errors.length) continue;
    let found = false;
    for (const w of s.words) {
      if (
        !w.head ||
        (skipPunct && w.pos === "PUNCT") ||
        (q.pos && w.pos !== q.pos)
      )
        continue;
      if (
        rels.size &&
        ![w.rel, w.rel.split(":")[0]].some((r) => rels.has(normalized(r)))
      )
        continue;
      const h = s.words[w.head - 1];
      if (q.headpos && h.pos !== q.headpos) continue;
      const signed = w.id - w.head,
        d = Math.abs(signed);
      if (
        d < lo ||
        d > hi ||
        (q.dir === "left" && signed > 0) ||
        (q.dir === "right" && signed < 0)
      )
        continue;
      const dep = s.rows[w.row],
        head = s.rows[h.row];
      if (!match(words, dep) || !match(heads, head)) continue;
      if (features.length) {
        const actual = choices(dep[5]);
        if (!features.every((t) => actual.has(t))) continue;
      }
      found = true;
      total += d;
      left += Number(signed < 0);
      // Omit the full sentence here. A long sentence with many edges would expand to a quadratic-size export.
      table.push([
        k + 1,
        s.id.slice(0, 256),
        w.form,
        w.pos,
        w.rel,
        h.form,
        h.pos,
        d,
        signed < 0 ? tx("선행") : tx("후행"),
        w.id,
        h.id,
        dep[2],
        head[2],
        dep[5],
      ]);
    }
    if (found) count++;
  }
  return {
    table,
    count,
    distance: table.length ? total / table.length : null,
    left,
  };
}
