import { tx, localizedKey } from "../labels";
import { auroraTable, vocabularyTable } from "./calix-data";
import { integer, number } from "../math/numeric";
import { readCSV, type Cell } from "../io";
export type Document = {
  id: string;
  title: string;
  group: string;
  source: string;
  body: string;
};
export type Token = { v: string; from: number; to: number };
export type Line = {
  doc: Document;
  n: number;
  offset: number;
  text: string;
  tokens: Token[];
};
export type Dataset = {
  docs: Document[];
  lines: Line[];
  words: number;
  lex: Map<string, number>;
  byDoc: Map<string, Token[]>;
};
export const examples: Document[] = [
  {
    id: "practice1",
    title: "대화 01",
    group: "구어",
    source: "연습 자료 1",
    body: "오늘도 여기서 책을 읽고 있어?\n응, 나는 같은 책을 두 번 읽어.\n그러면 나도 오늘은 책을 읽을래.\n같은 책을 또 읽는 거야?",
  },
  {
    id: "practice2",
    title: "대화 02",
    group: "구어",
    source: "연습 자료 2",
    body: "저번에 빌린 책을 다 읽었어?\n응, 아침에 다 읽었어.\n나도 그 책을 읽어 보고 싶어.",
  },
  {
    id: "practice3",
    title: "기록 01",
    group: "문어",
    source: "연습 자료 3",
    body: "참여자는 같은 책을 두 번 읽었다.\n두 번째 읽기에서 소요 시간이 줄었다.\n참여자는 책을 다 읽고 질문에 답했다.\n연구진은 읽기 시간과 응답을 기록했다.",
  },
];
export const defaults = {
  tokenizer: "space",
  case: "fold",
  unicode: "NFC",
  scope: "",
  term: "책을",
  match: "word",
  left: "4",
  right: "4",
  count: "1",
  order: "natural",
  ngram: "2",
  window: "50",
  sort: "logDice",
  groupA: "",
  groupB: "",
  limit: "5000",
};
export type Options = typeof defaults;
export function splitCite(s: string) {
  // Interpreter appends a blank line and one citation. Check that line alone
  // so a title containing commas, or a long passage, isn't searched repeatedly.
  const line = /\r?\n\r?\n([^\r\n]{1,800})$/u.exec(s.trimEnd());
  if (!line) return { text: s, source: "", title: "" };
  const source = line[1].trimEnd();
  const sep = source.lastIndexOf(", ");
  const ref = source.slice(sep + 2);
  const isPage = /^(?:pp?\.|s\.|pág\.|trang|стр\.|ص\.)\s*\d+(?:[–—-]\d+)?$/iu;
  const isChapter = /^(?:Kapitel|Capítulo|Chapitre|Chương|Глава|الفصل) \d+(?: (?:Absatz|Párrafo|Paragraphe|Parágrafo|Đoạn|Абзац|الفقرة) \d+)?$/iu;
  const original = /^(?:\d+쪽|.{1,150}(?:장|문단|절).{0,100})$/u;
  return sep > 0 && sep <= 520 && (isPage.test(ref) || isChapter.test(ref) || original.test(ref))
    ? { text: s.slice(0, line.index), source, title: source.slice(0, sep) }
    : { text: s, source: "", title: "" };
}
export function validDocs(d: unknown): boolean {
  return (
    Array.isArray(d) &&
    d.length > 0 &&
    d.length <= 5000 &&
    d.every(
      (o) =>
        o &&
        ["id", "title", "group", "source", "body"].every(
          (k) => typeof o[k] === "string",
        ),
    ) &&
    new Set(d.map((z) => z.id)).size === d.length
  );
}
export function checkCorpus(docs: Document[]) {
  if (!validDocs(docs))
    throw Error(tx("문서 수는 1~5,000개여야 합니다."));
  if (docs.reduce((n, d) => n + d.body.length, 0) > 4_000_000)
    throw Error(tx("전체 말뭉치를 400만 자 이하로 나누세요."));
}
export function parseCorpusCSV(s: string) {
  const vocab = vocabularyTable(s);
  if (vocab) return vocab;
  const [head, ...rows] = readCSV(s, undefined, 5001);
  const papers = auroraTable(head, rows);
  if (papers) return papers;
  if (!rows.length || !head.length || head.length > 256)
    throw Error(tx("머리글과 본문이 있는 표가 필요합니다."));
  const norm = head.map((h) => h.trim().toLowerCase());
  const key = (names: string[]) =>
    String(norm.findIndex((x) => names.some(key => localizedKey(key, x))));
  const mapping = {
    body: key([
      "text",
      "body",
      "content",
      "sentence",
      "utterance",
      "원문",
      "본문",
      "내용",
      "텍스트",
      "예문",
      "문장",
      "발화",
    ]),
    title: key([
      "name",
      "doc",
      "id",
      "document",
      "title",
      "이름",
      "문서",
      "제목",
      "자료명",
      "자료",
    ]),
    group: key([
      "group",
      "register",
      "speaker",
      "화자",
      "집단",
      "유형",
      "그룹",
    ]),
    source: key(["source", "citation", "출처", "위치"]),
  };
  if (mapping.body === "-1") mapping.body = String(head.length - 1);
  return { head, rows, mapping, detail: "" };
}
export function documentsFromRows(
  file: string,
  rows: string[][],
  m: ReturnType<typeof parseCorpusCSV>["mapping"],
) {
  return rows
    .map((r, i) => ({
      id: crypto.randomUUID(),
      title: r[+m.title]?.trim() || file + " " + (i + 1),
      source: r[+m.source]?.trim() || file + " #" + (i + 2),
      group: r[+m.group]?.trim() || "A",
      body: r[+m.body],
    }))
    .filter((d) => d.body?.trim());
}
export const wordBoundaries: [string, string][] = [
  ["ko", "한국어 단어 경계"],
  ["ja", "일본어 단어 경계"],
  ["zh", "중국어 단어 경계"],
  ["en", "영어 단어 경계"],
  ["de", "독일어 단어 경계"],
  ["fr", "프랑스어 단어 경계"],
  ["th", "태국어 단어 경계"],
  ["es", "스페인어 단어 경계"],
  ["pt-BR", "포르투갈어 단어 경계"],
  ["vi", "베트남어 단어 경계"],
  ["ru", "러시아어 단어 경계"],
  ["ar", "아랍어 단어 경계"],
];
const supported = new Set(["grapheme", ...wordBoundaries.map(([code]) => code)]);
const segmenters = new Map<string, Intl.Segmenter>();
export function normal(s: string, o: Options) {
  const x =
    o.unicode === "raw"
      ? s
      : s.normalize(o.unicode === "NFKC" ? "NFKC" : "NFC");
  return o.case === "fold" ? x.toLowerCase() : x;
}
export function tokenize(text: string, o: Options) {
  const tokens: Token[] = [];
  const add = (s: string, from: number) =>
    tokens.push({ v: normal(s, o), from, to: from + s.length });
  if (
    o.tokenizer === "space" ||
    o.tokenizer === "words" ||
    o.tokenizer === "raw"
  ) {
    const re =
      o.tokenizer === "words"
        ? /[\p{L}\p{M}\p{N}]+(?:['’\-][\p{L}\p{M}\p{N}]+)*/gu
        : /\S+/gu;
    for (const m of text.matchAll(re)) {
      if (o.tokenizer !== "space") {
        add(m[0], m.index);
        continue;
      }
      const w = m[0].replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, "");
      if (w) add(w, m.index + m[0].indexOf(w));
    }
  } else {
    const locale = supported.has(o.tokenizer) ? o.tokenizer : "ko";
    let tok = segmenters.get(locale);
    if (!tok) {
      tok = new Intl.Segmenter(locale === "grapheme" ? "ko" : locale, {
        granularity: locale === "grapheme" ? "grapheme" : "word",
      });
      segmenters.set(locale, tok);
    }
    for (const s of tok.segment(text))
      if (s.isWordLike || (locale === "grapheme" && s.segment.trim()))
        add(s.segment, s.index);
  }
  return tokens;
}
export function indexCorpus(input: Document[], o: Options) {
  checkCorpus(input);
  const docs = input.filter((d) => !o.scope || o.scope === d.group);
  const lines: Line[] = [],
    lex = new Map<string, number>(),
    byDoc = new Map<string, Token[]>();
  let words = 0;
  for (const doc of docs) {
    const docWords: Token[] = [];
    let n = 0;
    for (const m of doc.body.matchAll(/[^\r\n]*(?:\r\n|\n|\r|$)/g)) {
      n++;
      if (!m[0].trim()) continue;
      const text = m[0].replace(/[\r\n]+$/, "");
      if (text.length > 100000)
        throw Error(tx("한 줄당 10만 자 초과. 문단을 나누세요."));
      const tokens = tokenize(text, o);
      words += tokens.length;
      if (words > 400000 || lines.length > 150000)
        throw Error(
          tx("토큰 40만 개 또는 15만 줄 초과. 자료를 나눠 입력하세요."),
        );
      for (const t of tokens) {
        lex.set(t.v, (lex.get(t.v) || 0) + 1);
        docWords.push(t);
      }
      if (tokens.length) lines.push({ doc, n, offset: m.index, text, tokens });
    }
    byDoc.set(doc.id, docWords);
  }
  if (!words) throw Error(tx("분석할 본문을 추가하세요."));
  return { docs, lines, words, lex, byDoc };
}
export function mattr(tokens: Token[], w: number) {
  if (tokens.length < w || !w) return undefined;
  const counts = new Map<string, number>();
  let total = 0;
  for (let i = 0; i < tokens.length; i++) {
    const v = tokens[i].v;
    counts.set(v, (counts.get(v) ?? 0) + 1);
    if (i >= w) {
      const a = tokens[i - w].v,
        n = counts.get(a)! - 1;
      if (n === 0) counts.delete(a);
      else counts.set(a, n);
    }
    if (i + 1 >= w) total += counts.size;
  }
  return total / w / (tokens.length + 1 - w);
}
type Seed = {
  headers: string[];
  rows: Cell[][];
  metrics: [string, number | string, string?][];
  total: number;
  type: string;
  meta: string;
};
export type Output = Seed & {
  docs: number;
  words: number;
  types: number;
  lines: number;
  groups: string[];
};
function countMap(data: Dataset, n = 1) {
  const freq = new Map<string, { c: number; d: number; prev: string }>();
  let N = 0;
  for (const { tokens, doc } of data.lines)
    for (let i = 0; i <= tokens.length - n; i++) {
      const k =
        n === 1
          ? tokens[i].v
          : tokens
              .slice(i, i + n)
              .map((p) => p.v)
              .join(" ");
      const f = freq.get(k);
      if (f) {
        f.c++;
        if (f.prev !== doc.id) {
          f.d++;
          f.prev = doc.id;
        }
      } else freq.set(k, { c: 1, d: 1, prev: doc.id });
      N++;
    }
  return { freq, N };
}
function matcher(o: Options) {
  const term = tokenize(o.term.trim(), o).map((x) => x.v);
  if (!term.length || term.length > 30)
    throw Error(tx("검색어는 1 ~ 30개 토큰으로 입력하세요."));
  const matches = (s: string, t: string) =>
    o.match === "contains"
      ? s.includes(t)
      : o.match === "prefix"
        ? s.startsWith(t)
        : o.match === "suffix"
          ? s.endsWith(t)
          : s === t;
  return {
    term,
    match: (tokens: Token[], i: number) =>
      term.every((v, j) => matches(tokens[i + j].v, v)),
  };
}
function ctx(line: Line, i: number, n: number, l: number, r: number) {
  const a = line.tokens[i],
    b = line.tokens[i + n - 1],
    s = line.tokens[Math.max(0, i - l)].from,
    e = line.tokens[Math.min(line.tokens.length - 1, i + n - 1 + r)].to;
  return [
    line.text.slice(s, a.from),
    line.text.slice(a.from, b.to),
    line.text.slice(b.to, e),
    line.doc.title,
    line.n,
    line.doc.group,
    line.doc.source,
    line.offset + a.from,
    line.offset + b.to,
    line.doc.id,
  ];
}
function kwic(data: Dataset, o: Options, limit: number, l: number, r: number) {
  const { term, match } = matcher(o);
  const hits: { line: Line; i: number; by: string }[] = [],
    seen = new Set<string>();
  const n = term.length;
  for (const line of data.lines)
    for (let i = 0; i + n <= line.tokens.length; i++)
      if (match(line.tokens, i)) {
        seen.add(line.doc.id);
        hits.push({
          line,
          i,
          by:
            o.order === "right"
              ? line.tokens[i + n]?.v || ""
              : o.order === "left"
                ? line.tokens[i - 1]?.v || ""
                : "",
        });
      }
  if (o.order !== "natural")
    hits.sort((a, b) => (a.by < b.by ? -1 : a.by > b.by ? 1 : 0));
  const rows = hits.slice(0, limit).map(({ line, i }) => ctx(line, i, n, l, r));
  return {
    rows,
    total: hits.length,
    headers: [
      tx("왼쪽"),
      tx("용례"),
      tx("오른쪽"),
      tx("문서"),
      tx("줄"),
      tx("집단"),
      tx("출처"),
      tx("시작 (UTF-16)"),
      tx("끝 (제외)"),
      tx("문서 ID"),
    ],
    metrics: [
      [tx("일치"), hits.length, tx("건")],
      [tx("출현 문서"), seen.size, tx("개")],
      [tx("백만 토큰당"), (hits.length * 1e6) / data.words],
    ],
    meta: tx("위치는 정규화 전 문서 기준입니다. 시작은 0부터, 끝은 해당 위치를 제외합니다."),
  };
}
function neighbours(
  data: Dataset,
  o: Options,
  min: number,
  l: number,
  r: number,
  limit: number,
) {
  const { term, match } = matcher(o);
  if (term.length !== 1) throw Error(tx("연어의 중심어는 토큰 하나로 입력하세요."));
  if (l + r < 1) throw Error(tx("연어 범위를 한쪽 이상 지정하세요."));
  const marg = new Map<string, number>(),
    hit = new Map<string, number[]>();
  let N = 0,
    X = 0,
    targets = 0;
  for (const { tokens: t } of data.lines)
    for (let i = 0; i < t.length; i++) {
      const head = match(t, i),
        right = Math.min(t.length - 1 - i, r),
        left = Math.min(i, l);
      N += right + left;
      const v = t[i].v;
      marg.set(
        v,
        (marg.get(v) || 0) + Math.min(r, i) + Math.min(l, t.length - 1 - i),
      );
      if (!head) continue;
      X += left + right;
      targets++;
      for (let j = i - left; j <= i + right; j++) {
        if (i === j) continue;
        const key = t[j].v,
          arr = hit.get(key) ?? [0, 0, 0];
        arr[j < i ? 0 : 1]++;
        arr[2] += j - i;
        hit.set(key, arr);
      }
    }
  const rows = Array.from(hit.entries())
    .filter(([_, v]) => v[0] + v[1] >= min)
    .map(([k, [left, right, d]]) => {
      const Y = marg.get(k)!,
        c = left + right;
      return [
        k,
        c,
        left,
        right,
        14 + Math.log2((2 * c) / (X + Y)),
        Math.log2((c * N) / (X * Y)),
        d / c,
        Y,
      ];
    });
  const idx = o.sort === "PMI" ? 5 : o.sort === "count" ? 1 : 4;
  rows.sort(
    (a, b) => Number(b[idx]) - Number(a[idx]) || Number(b[1]) - Number(a[1]),
  );
  return {
    rows: rows.slice(0, limit),
    total: rows.length,
    headers: [
      tx("연어"),
      tx("공기"),
      tx("왼쪽"),
      tx("오른쪽"),
      "logDice",
      "PMI",
      tx("평균 거리 (부호)"),
      "Y",
    ],
    metrics: [
      [tx("중심어"), targets, tx("회")],
      [tx("중심어 쌍 X"), X],
      [tx("전체 쌍 N"), N],
    ],
    meta: tx("지정한 창 안의 방향 있는 토큰 쌍을 단위로 셉니다. X와 Y는 각 위치의 주변합, C는 공기 횟수입니다. logDice = 14 + log₂(2C/(X+Y)), PMI = log₂(CN/XY). 창 양쪽에 같은 단어가 있으면 각각 셉니다."),
  };
}
export function ll(a: number, b: number, A: number, B: number) {
  const E = (a + b) / (A + B);
  return (
    2 *
    ((a ? a * Math.log(a / (A * E)) : 0) + (b ? b * Math.log(b / (B * E)) : 0))
  );
}
function keywords(data: Dataset, o: Options, min: number, limit: number) {
  const groups = [...new Set(data.docs.map((d) => d.group))];
  const a = o.groupA || groups[0],
    b = o.groupB || groups.find((g) => g !== a);
  const X = new Map<string, number>(),
    Y = new Map<string, number>();
  let A = 0,
    B = 0;
  for (const doc of data.docs) {
    const words = data.byDoc.get(doc.id)!;
    if (doc.group === a) A += words.length;
    else if (doc.group === b) B += words.length;
    else continue;
    const m = doc.group === a ? X : Y;
    for (const w of words) m.set(w.v, (m.get(w.v) || 0) + 1);
  }
  if (a === b || !A || !B)
    throw Error(tx("본문이 있는 서로 다른 두 집단을 선택하세요."));
  const rows = Array.from(data.lex.keys()).flatMap((k) => {
    const x = X.get(k) || 0,
      y = Y.get(k) || 0;
    if (x + y < min) return [];
    return [
      [
        k,
        x,
        y,
        (x * 1e6) / A,
        (y * 1e6) / B,
        Math.log2((x || 0.5) / A / ((y || 0.5) / B)),
        ll(x, y, A, B),
      ],
    ];
  });
  rows.sort((a, b) => Number(b[6]) - Number(a[6]));
  return {
    rows: rows.slice(0, limit),
    total: rows.length,
    headers: [
      tx("단어"),
      tx("A 빈도"),
      tx("B 빈도"),
      tx("A 백만당"),
      tx("B 백만당"),
      tx("log₂ 비"),
      "G²",
    ],
    metrics: [
      ["A   " + a, A],
      ["B   " + b, B],
      [tx("대상 어형"), rows.length],
    ],
    meta: tx("UCREL 두 말뭉치 로그우도 방식. G² = 2Σ O ln(O/E). log₂ 비에만 빈도 0을 0.5로 바꿉니다. 양수는 A에서 상대적으로 잦은 단어입니다. 원점수 순위로, 다중 비교에 대한 유의성 판정은 하지 않습니다."),
  };
}
export function study(data: Dataset, type: string, o: Options): Output {
  const min = integer(number(o.count || 1), 1, 400000),
    l = integer(number(o.left || 0), 0, 30),
    r = integer(number(o.right || 0), 0, 30),
    limit = integer(number(o.limit), 1, 30000);
  const base = {
    docs: data.docs.length,
    words: data.words,
    types: data.lex.size,
    groups: Array.from(new Set(data.docs.map((d) => d.group))),
    lines: data.lines.length,
    type,
  };
  if (type === "kwic")
    return { ...base, ...kwic(data, o, limit, l, r) } as Output;
  if (type === "collocation")
    return { ...base, ...neighbours(data, o, min, l, r, limit) } as Output;
  if (type === "keyword")
    return { ...base, ...keywords(data, o, min, limit) } as Output;
  if (type === "overview") {
    const w = integer(number(o.window), 2, 10000);
    const rows = data.docs.map((d) => {
      const t = data.byDoc.get(d.id)!,
        k = new Set(t.map((q) => q.v)).size;
      return [
        d.title,
        d.group,
        t.length,
        k,
        t.length ? k / t.length : null,
        mattr(t, w),
        d.source,
      ];
    });
    return {
      ...base,
      rows,
      total: rows.length,
      headers: [tx("문서"), tx("집단"), tx("토큰"), tx("어형"), "TTR", "MATTR", tx("출처")],
      metrics: [
        [tx("토큰"), data.words],
        [tx("어형"), data.lex.size],
        ["TTR", data.lex.size / data.words],
        [tx("단발어"), [...data.lex.values()].filter((s) => s === 1).length],
      ],
      meta: tx("TTR = 어형 수 ÷ 토큰 수. MATTR은 문서별로 지정한 길이의 구간을 한 토큰씩 이동하며 구한 TTR의 평균입니다. 구간보다 짧은 문서는 계산에서 제외합니다."),
    };
  }
  const n = type === "ngram" ? integer(number(o.ngram), 2, 8) : 1;
  const { freq, N } = countMap(data, n);
  const arr = [...freq.entries()]
    .filter(
      ([k, v]) =>
        v.c >= min && (!o.term.trim() || k.includes(normal(o.term.trim(), o))),
    )
    .sort((a, b) => b[1].c - a[1].c || (a[0] < b[0] ? -1 : 1));
  const rows = arr
    .slice(0, limit)
    .map(([k, v]) => [
      k,
      v.c,
      (v.c * 1e6) / N,
      v.d,
      (v.d / data.docs.length) * 100,
    ]);
  return {
    ...base,
    rows,
    total: arr.length,
    headers: [
      n > 1 ? tx("연속열") : tx("어형"),
      tx("빈도"),
      tx("백만당"),
      tx("문서 수"),
      tx("문서 비율 (%)"),
    ],
    metrics: [
      [tx("대상"), N, tx("개")],
      [tx("유형"), freq.size],
      [tx("조건 일치"), arr.length],
    ],
    meta: tx("연속열은 줄이나 문서 경계를 넘지 않습니다. 백만당 빈도의 분모는 조건으로 거르기 전 전체 {0} 수입니다.",
      n > 1 ? n + "-gram" : tx("토큰")),
  };
}
