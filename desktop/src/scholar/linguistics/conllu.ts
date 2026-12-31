import { tx } from "../labels";
export const upos =
  "ADJ ADP ADV AUX CCONJ DET INTJ NOUN NUM PART PRON PROPN PUNCT SCONJ SYM VERB X".split(
    " ",
  );
export const head = [
  "ID",
  "FORM",
  "LEMMA",
  "UPOS",
  "XPOS",
  "FEATS",
  "HEAD",
  "DEPREL",
  "DEPS",
  "MISC",
];
export type Word = {
  id: number;
  form: string;
  pos: string;
  head: number;
  rel: string;
  row: number;
};
export type Sentence = {
  rows: string[][];
  words: Word[];
  id: string;
  text: string;
  errors: string[];
  tokens: number;
};
export function parseConllu(raw: string): Sentence[] {
  if (raw.length > 6_000_000)
    throw Error(tx("1회 입력 한도는 600만 자입니다."));
  const s = raw
    .replace(/^\ufeff/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/^\n+|\n+$/g, "");
  if (!s.trim()) throw Error(tx("CoNLL-U 문장을 입력하세요."));
  const entries = s.split(/\n[ \t]*\n+/);
  if (entries.length > 12000)
    throw Error(tx("1회 입력 한도는 문장 12,000개입니다."));
  return entries.map((block, i) => {
    const rows = block
      .split("\n")
      .map((line) => (line.startsWith("#") ? [line] : line.split("\t")));
    const words: Word[] = [],
      errors: string[] = [];
    const fail = (m: string) => {
      if (errors.length < 40) errors.push(m);
    };
    let id = String(i + 1),
      text = "",
      next = 1,
      last = 0,
      empty = 0;
    for (let j = 0; j < rows.length; j++) {
      const cells = rows[j],
        a = cells[0],
        where = (tx("{0}행", j + 1) + " ");
      if (a.startsWith("#")) {
        if (words.length) fail(tx("{0}주석은 문장 앞에 둡니다.", where));
        if (/^#\s*sent_id\s*=/.test(a)) id = a.slice(a.indexOf("=") + 1).trim();
        if (/^#\s*text\s*=/.test(a)) text = a.slice(a.indexOf("=") + 1).trim();
        continue;
      }
      if (cells.length !== 10) {
        fail(tx("{0}탭으로 구분한 10개 열이 필요합니다.", where));
        continue;
      }
      if (cells.some((c) => !c.trim()))
        fail(tx("{0}빈칸에는 _를 입력하세요.", where));
      const [, form, , pos, , , h, rel, deps] = cells;
      if (/^[1-9]\d*-[1-9]\d*$/.test(a)) {
        const [l, r] = a.split("-").map(Number);
        if (
          l !== next ||
          l >= r ||
          l <= last ||
          [2, 3, 4, 6, 7, 8].some((j) => cells[j] !== "_") ||
          !["_", "Typo=Yes"].includes(cells[5])
        )
          fail(tx("{0}다단어 토큰 범위 또는 빈 열을 확인하세요.", where));
        last = r;
        continue;
      }
      if (/^(?:0|[1-9]\d*)\.[1-9]\d*$/.test(a)) {
        const [base, n] = a.split(".").map(Number);
        if (
          base !== next - 1 ||
          n !== ++empty ||
          h !== "_" ||
          rel !== "_" ||
          deps === "_"
        )
          fail(tx("{0}빈 노드의 순번 또는 DEPS를 확인하세요.", where));
        continue;
      }
      if (!/^[1-9]\d*$/.test(a) || +a !== next)
        fail(tx("{0}단어 ID는 1부터 순서대로 입력합니다.", where));
      next++;
      empty = 0;
      if (!upos.includes(pos)) fail(tx("{0}UPOS를 확인하세요.", where));
      if (!/^(?:0|[1-9]\d*)$/.test(h) || a === h)
        fail(tx("{0}지배소 번호를 확인하세요.", where));
      if (
        !/^[a-z]+(?::[a-z][a-z0-9_]*)?$/.test(rel) ||
        (h === "0") !== (rel === "root")
      )
        fail(tx("{0}HEAD와 DEPREL이 맞지 않습니다.", where));
      words.push({ id: +a, form, pos, head: +h, rel, row: j });
    }
    if (!words.length || words.length > 1500)
      fail(tx("문장당 1 ~ 1,500개 단어를 지원합니다."));
    if (last > words.length) fail(tx("다단어 토큰이 문장 범위를 벗어납니다."));
    if (words.filter((w) => w.head === 0).length !== 1)
      fail(tx("루트가 하나여야 합니다."));
    if (words.some((w) => w.head > words.length))
      fail(tx("문장 밖을 가리키는 지배소가 있습니다."));
    if (!errors.length) {
      const done = new Set<number>([0]);
      for (const w of words) {
        const seen = new Set<number>();
        let cur = w.id;
        while (!done.has(cur)) {
          if (seen.has(cur)) {
            fail(tx("순환 의존 관계가 있습니다. ID {0}", cur));
            break;
          }
          seen.add(cur);
          cur = words[cur - 1].head;
        }
        for (const n of seen) done.add(n);
      }
    }
    return {
      id,
      text: text || words.map((w) => w.form).join(" "),
      words,
      rows,
      errors,
      tokens: words.length,
    };
  });
}
export function serializeUD(ss: Sentence[]) {
  return (
    ss.map((s) => s.rows.map((r) => r.join("\t")).join("\n")).join("\n\n") +
    "\n\n"
  );
}
export function updateUD(
  ss: Sentence[],
  index: number,
  row: number,
  changes: { [k: number]: string },
) {
  const s = ss[index];
  if(!s?.rows[row]||Object.keys(changes).some(col=>!Object.hasOwn(s.rows[row],col)||!/^\d+$/.test(col)))
    throw Error(tx("수정할 행과 열을 확인하세요."));
  const rows = s.rows.map((r, i) =>
      i === row ? r.map((c, k) => changes[k] ?? c) : r,
    );
  if (Object.values(changes).some((v) => !v.trim() || /[\t\r\n]/.test(v)))
    throw Error(tx("탭 또는 빈 값은 입력할 수 없습니다."));
  return serializeUD(ss.map((z, i) => (i === index ? { ...s, rows } : z)));
}
export function dependencySummary(ss: Sentence[], skipPunct = true) {
  const totals = new Map<
    string,
    { c: number; dist: number; pre: number; post: number }
  >();
  let dist = 0,
    n = 0,
    skipped = 0;
  for (const s of ss) {
    if (s.errors.length) {
      skipped++;
      continue;
    }
    for (const w of s.words) {
      if (!w.head || (skipPunct && w.pos === "PUNCT")) continue;
      const d = Math.abs(w.id - w.head);
      const z = totals.get(w.rel) || { c: 0, dist: 0, pre: 0, post: 0 };
      z.c++;
      z.dist += d;
      n++;
      dist += d;
      if (w.id < w.head) z.pre++;
      else z.post++;
      totals.set(w.rel, z);
    }
  }
  return {
    n,
    distance: n ? dist / n : null,
    skipped,
    rows: Array.from(totals.entries())
      .sort((a, b) => b[1].c - a[1].c)
      .map(([k, v]) => [k, v.c, v.dist / v.c, v.pre, v.post]),
  };
}
export function lanes(words: Word[]) {
  const seen: [number, number][][] = [];
  const arcs = words
    .filter((w) => w.head)
    .map((w) => ({ w, a: Math.min(w.id, w.head), b: Math.max(w.id, w.head) }))
    .sort((l, r) => l.b - l.a - r.b + r.a);
  return arcs.map(({ w, a, b }) => {
    let i = 0;
    while (seen[i]?.some(([l, r]) => l < b && r > a)) i++;
    if (!seen[i]) seen[i] = [];
    seen[i].push([a, b]);
    return { w, i };
  });
}
export const example = `# sent_id = example-1
# text = I read books.
1	I	I	PRON	_	Case=Nom	2	nsubj	_	_
2	read	read	VERB	_	Tense=Pres	0	root	_	_
3	books	book	NOUN	_	Number=Plur	2	obj	_	SpaceAfter=No
4	.	.	PUNCT	_	_	2	punct	_	_

# sent_id = example-2
# text = 새가 하늘을 난다.
1	새가	새+가	NOUN	_	_	3	nsubj	_	_
2	하늘을	하늘+을	NOUN	_	_	3	obj	_	_
3	난다	날다	VERB	_	_	0	root	_	SpaceAfter=No
4	.	.	PUNCT	_	_	3	punct	_	_

`;
