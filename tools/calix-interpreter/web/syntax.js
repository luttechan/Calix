import { trn } from "./language-ui.js";
// Constituent spans are [from, to). The text is always supplied by the
// selected sentence, never by an AI-generated leaf.
export const labels = {
  S: trn("문장"),
  CP: trn("절"),
  NP: trn("명사구"),
  VP: trn("동사구"),
  PP: trn("전치사구"),
  AP: trn("형용사구"),
  ADVP: trn("부사구"),
  SBJ: trn("주어"),
  TOP: trn("주제"),
  OBJ: trn("목적어"),
  PRED: trn("서술어"),
  ADV: trn("부사어"),
  MOD: trn("관형어"),
  PART: trn("조사"),
  CONJ: trn("접속어"),
  AUX: trn("조동사"),
  DET: trn("한정사"),
  N: trn("명사"),
  PRON: trn("대명사"),
  V: trn("동사"),
  A: trn("형용사"),
  P: trn("전치사"),
  NUM: trn("수사"),
  PUNC: trn("문장 부호"),
  W: trn("어절"),
  X: trn("구"),
};
export const mark = (t) => /^[\p{P}\p{S}]+$/u.test(t);
const ja = /[\u3040-\u30ff]/u;
const han = /[\u3400-\u9FFF]/u;
const ko = /[\uac00-\ud7af]/u;
// Use a conservative particle split. The original token boundaries stay
// available for the tooltip, so a selection can always be read verbatim.
const krParts =
  /^(.+?)(으로부터|에게서|로부터|에서는|에게는|에서도|으로는|이라고|에서|으로|에게|한테|까지|부터|처럼|보다|과|와|은|는|이|가|을|를|도|의|에|로)$/u;
const noSplit =
  /^(우리|그녀|여기|아주|많이|같이|이미|어디|그대로|바로|서로|새로|주로|다시|그리고|그러나|그래도|때로|아마도|한편|하나|특히|누가|사과|결과|교과|연구|좋은|많은|작은|같은|높은|낮은|넓은|다른|짧은|읽은|먹은|있는|없는|모든|(?:.*)(?:하는|되는|했던|라는|이런|이러한|같은|하는데|적인))$/u;
function particle(word) {
  const match = word.match(krParts);
  if (!match || noSplit.test(word)) return null;
  const [, noun, p] = match,
    jong = (noun.charCodeAt(noun.length - 1) - 0xac00) % 28;
  if (/[가-힣]$/u.test(noun)) {
    if (jong === 0 && /^(은|이|을|과|으로)$/.test(p)) return null;
    if (jong !== 0 && /^(는|가|를|와)$/.test(p)) return null;
  }
  return [noun, p];
}
function separateKorean(raw) {
  let end = raw.length;
  while (end > 0 && mark(raw[end - 1])) end--;
  const parts = new Set(),
    tokens = [];
  raw.forEach((word, i) => {
    const pair = i < end - 1 ? particle(word) : null;
    if (!pair) {
      tokens.push(word);
      return;
    }
    tokens.push(...pair);
    parts.add(tokens.length - 1);
  });
  return { tokens, parts };
}
export function tokensFor(text) {
  const lang = ko.test(text)
    ? "ko"
    : ja.test(text)
      ? "ja"
      : han.test(text)
        ? "zh"
        : /^[\p{Script=Latin}\s\d\p{P}\p{S}]+$/u.test(text)
          ? "en"
          : "other";
  let tokens;
  if ((lang === "ja" || lang === "zh") && Intl.Segmenter) {
    tokens = [...new Intl.Segmenter(lang, { granularity: "word" }).segment(text)]
      .map((i) => i.segment)
      .filter((i) => i.trim());
  } else {
    tokens = text.match(/[\p{L}\p{M}\p{N}]+(?:['’\-][\p{L}\p{M}\p{N}]+)*|[^\s]/gu) || [];
  }
  if (lang === "ko") return { lang, ...separateKorean(tokens) };
  return { lang, tokens };
}
const leaf = (label, i) => ({ label, from: i, to: i + 1 });
const span = (label, start, end) => ({ label, from: start, to: end });
const words = (text) => new Set(text.split(" "));
const determiner = words(
  "a an the some any these those this that its their my your his her our many much each every few another no all both either neither",
);
const aux = words(
  "can could should would may might will shall do does did must have has had ought",
);
const copula = words("be am are is was were been being");
const prep = words(
  "in on through within without of under over at with outside despite inside into onto for to by through across behind before after from about upon towards toward as near between during since like off along around throughout",
);
const conj = words("but and or yet nor so");
const adverbs = words(
  "not always often rarely never then here there still very already yesterday now almost again together well soon today just also ever",
);
const pronouns = words("i you it we he she they somebody someone him her them us who whom me");
const adj = words(
  "new good big small large better best last first long easy easier hard difficult complex simple main important complex useful red blue brown happy lazy quick old tall short quiet interesting beautiful clear kind fast little different large several individual",
);
const verbs = words(
  "know want need sleep study learn work like love run walk come go take eat went took saw ate read write wrote build find found keep kept change play improve learn choose chose explain understand teach make made understand look sing jump live watch show saw become became open use test pass recognize grow require describe help compare comprise form allow appear follow provide create contain link mean see think reach support change spend slept stay sit sat talk buy bought put tell lie bring say said explain affect write hope fly flies have do include cause report increase decrease suggest return belong rely seem provide connect orbit practice visited visit learn remember preserve guide cause begin consider indicate observe",
);
const isV = (w) =>
  !!w &&
  (verbs.has(w) ||
    copula.has(w) ||
    aux.has(w) ||
    verbs.has(w.replace(/s$/, "")) ||
    verbs.has(w.replace(/es$/, "")) ||
    /(?:ed|ing|izes|ises|ifies|ates)$/.test(w));
function english(tokens, end) {
  const seq = tokens.map((t) => t.toLowerCase());
  let tags = seq.map((t, i) =>
    mark(t)
      ? "PUNC"
      : determiner.has(t)
        ? "DET"
        : pronouns.has(t)
          ? "PRON"
          : conj.has(t)
            ? "CONJ"
            : prep.has(t)
              ? "P"
              : adverbs.has(t) || (t.endsWith("ly") && !/^(?:family|friendly|only)$/.test(t))
                ? "ADV"
                : adj.has(t) || /(?:ous|able|ive|ful|less|ical|ant|ible)$/.test(t)
                  ? "A"
                  : /^\d+/.test(t)
                    ? "NUM"
                    : i > 0 && determiner.has(seq[i - 1])
                      ? "N"
                      : isV(t)
                        ? "V"
                        : "N",
  );
  const list = [];
  for (let i = 0; i < end; i++) {
    if (
      aux.has(seq[i]) &&
      (isV(seq[i + 1]) ||
        tags[i + 1] === "ADV" ||
        !["do", "have", "does", "did", "has", "had"].includes(seq[i]))
    )
      tags[i] = "AUX";
    if (copula.has(seq[i]))
      tags[i] = /(ed|ing|en)$/.test(seq[i + 1] || "") && isV(seq[i + 1]) ? "AUX" : "V";
    if (
      seq[i] === "like" &&
      i > 0 &&
      ["PRON", "N"].includes(tags[i - 1]) &&
      !tags.slice(0, i).includes("V")
    )
      tags[i] = "V";
  }
  let pos = tags.findIndex(
    (k, i) =>
      i < end &&
      (k === "V" || k === "AUX") &&
      !(i === 0 && seq[i].endsWith("ing") && tags.slice(1).includes("V")),
  );
  if (
    pos === 0 &&
    end > 1 &&
    tags.slice(1, end).some((t) => t === "V" || t === "AUX") &&
    !aux.has(seq[0]) &&
    !copula.has(seq[0])
  ) {
    tags[0] = "N";
    pos = tags.findIndex((t) => t === "V" || t === "AUX");
  }
  let approximate = pos < 0;
  if (pos < 0 && end >= 3) {
    let i = tags[0] === "DET" ? 2 : 1;
    while (i < end && (tags[i] === "ADV" || tags[i] === "A")) i++;
    if (i < end && tags[i] === "N") {
      pos = i;
      tags[pos] = "V";
    }
  }
  function phrases(begin, stop) {
    let i = begin;
    while (i < stop) {
      const t = tags[i];
      if (t === "P") {
        let k = i + 1;
        while (k < stop && !["P", "AUX", "V", "CONJ", "PUNC"].includes(tags[k])) k++;
        if (k > i + 1) {
          list.push(span("PP", i, k), span("NP", i + 1, k));
          i = k;
          continue;
        }
      }
      if (t === "ADV") {
        list.push(span("ADVP", i, i + 1));
        i++;
        continue;
      }
      if (["PRON", "N", "DET", "A", "NUM"].includes(t)) {
        let k = i + 1;
        while (k < stop && ["PRON", "N", "DET", "A", "NUM"].includes(tags[k])) k++;
        list.push(span(t === "A" && k === i + 1 ? "AP" : "NP", i, k));
        i = k;
        continue;
      }
      i++;
    }
  }
  if (pos > 0) {
    let first = pos;
    while (first > 0 && tags[first - 1] === "ADV") first--;
    phrases(0, first);
    list.push(span("VP", first, end));
    phrases(first, end);
  } else {
    if (pos === 0) list.push(span("VP", 0, end));
    phrases(0, end);
  }
  return { tags, list, approximate };
}
const particleRole = (s) =>
  /^(은|는|は|も|도)$/.test(s)
    ? "TOP"
    : /^(이|가|が)$/.test(s)
      ? "SBJ"
      : /^(을|를|を)$/.test(s)
        ? "OBJ"
        : /^(의|の)$/.test(s)
          ? "MOD"
          : /^(와|과|と)$/.test(s)
            ? "CONJ"
            : "ADV";
function east(tokens, lang, end, parts) {
  const list = [],
    tags = tokens.map((t) => (mark(t) ? "PUNC" : "W"));
  let left = 0,
    predicate = 0;
  const known = words("は が を に で へ から より まで も の と には では しか だけ");
  for (let i = 0; i < end - 1; i++) {
    const t = tokens[i];
    if (mark(t)) {
      left = i + 1;
      continue;
    }
    if (lang === "ko" && !parts.has(i)) {
      if (
        left === i &&
        /^(어제|오늘|내일|그때|이미|지금|다시|곧|항상|가끔|매일|함께|빨리|천천히|잘|자주|조금|아주|매우|정말)$/.test(
          t,
        )
      ) {
        list.push(span("ADV", i, i + 1));
        left = i + 1;
      }
      continue;
    }
    if (lang === "ja" && !known.has(t)) continue;
    const role = particleRole(t);
    tags[i] = "PART";
    if (left < i) {
      list.push(span(role, left, i + 1), span("NP", left, i));
      if (i - left === 1) tags[left] = "N";
      if (role === "SBJ" || role === "TOP") predicate = i + 1;
    }
    left = i + 1;
  }
  if (left < end) {
    list.push(span("PRED", left, end));
    if (predicate < left && list.every((g) => g.from >= predicate || g.to <= predicate)) {
      list.push(span("VP", predicate, end));
    }
  }
  return { list, tags, approximate: !left };
}
export function treeFromGroups(tokens, groups, tags = [], strict = true) {
  if (!tokens.length || tokens.length > 128) throw Error(trn("한 문장당 128단어 이내로 선택하세요."));
  if (!Array.isArray(groups) || groups.length > 280) throw Error(trn("구문 분석 결과를 확인하세요."));
  const root = { ...span("S", 0, tokens.length), children: [] };
  const sorted = [...groups].sort((a, b) => a.from - b.from || b.to - a.to);
  let stack = [root];
  for (const group of sorted) {
    const { label, from, to } = group;
    if (
      !Object.hasOwn(labels, label) ||
      !Number.isInteger(from) ||
      !Number.isInteger(to) ||
      from < 0 ||
      to > tokens.length ||
      to <= from
    )
      throw Error(trn("선택 범위 밖의 분석 결과는 제외했습니다."));
    if (label === "S" && from === 0 && to === tokens.length) continue;
    while (stack.length > 1 && from >= stack.at(-1).to) stack.pop();
    const parent = stack.at(-1);
    if (to > parent.to || stack.length > 12) {
      if (strict) throw Error(trn("구문 경계가 겹칩니다. 문장을 짧게 나누어 다시 분석하세요."));
      continue;
    }
    if (parent.label === label && parent.from === from && parent.to === to) continue;
    const node = { label, from, to, children: [] };
    parent.children.push(node);
    stack.push(node);
  }
  function complete(node) {
    const parts = node.children;
    node.children = [];
    let pos = node.from;
    const fill = (limit) => {
      while (pos < limit) {
        const word = tokens[pos],
          tag = mark(word) ? "PUNC" : tags[pos] || "W";
        const atom = { ...leaf(tag, pos), word };
        node.children.push(atom);
        pos++;
      }
    };
    for (const child of parts) {
      fill(child.from);
      complete(child);
      node.children.push(child);
      pos = child.to;
    }
    fill(node.to);
  }
  complete(root);
  return root;
}
export function syntax(text, ai) {
  const { tokens, lang, parts } = tokensFor(text);
  if (!tokens.length || tokens.length > 128)
    throw Error(trn("한 번에 한 문장, 최대 128단어까지 선택하세요."));
  let end = tokens.length;
  while (end > 0 && mark(tokens[end - 1])) end--;
  if (!end) throw Error(trn("분석할 문장을 선택하세요."));
  const estimate =
    lang === "en"
      ? english(tokens, end)
      : lang === "ja" || lang === "ko"
        ? east(tokens, lang, end, parts)
        : null;
  if (!estimate && !ai)
    throw Error(
      trn("기본 분석 언어는 영어, 한국어, 일본어입니다. 그 외 언어는 로컬 모델을 선택하세요."),
    );
  let groups = estimate?.list;
  if (ai) {
    if (!Array.isArray(ai.groups) || !ai.groups.length)
      throw Error(trn("구조를 해석하지 못했습니다. 다시 분석하세요."));
    groups = ai.groups
      .map((g) => {
        if (
          !Number.isInteger(g.start) ||
          !Number.isInteger(g.end) ||
          g.start < 1 ||
          g.end > tokens.length ||
          g.end < g.start
        )
          throw Error(trn("문장에 없는 낱말 번호입니다."));
        return { label: g.label, from: g.start - 1, to: Math.min(g.end, end) };
      })
      .filter((g) => g.from < g.to);
    if (!groups.length) throw Error(trn("구조를 해석하지 못했습니다. 다시 분석하세요."));
  }
  const tags = estimate?.tags.slice() || [];
  // A POS node returned by the model already labels its word.
  if (ai)
    for (const g of groups)
      if (g.from + 1 === g.to && ["V", "N", "AUX", "DET", "PART", "ADV", "CONJ"].includes(g.label))
        tags[g.from] = "W";
  const root = treeFromGroups(tokens, groups, tags, !!ai);
  let cursor = 0;
  const offsets = tokens.map((word) => {
    const i = text.indexOf(word, cursor);
    cursor = i + word.length;
    return [i, cursor];
  });
  const surface = (from, to) => text.slice(offsets[from][0], offsets[to - 1][1]);
  return {
    root,
    tokens,
    surface,
    lang,
    description: ai?.description || "",
    approximate: !ai && estimate.approximate,
  };
}
