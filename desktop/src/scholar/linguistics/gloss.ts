import { tx } from "../labels";
import { readCSV } from "../io";
export const baseGloss = {
  get source() { return tx("예문 1"); },
  surface: "학생이 책을 읽었다.",
  seg: "학생-이 책-을 읽-었-다",
  gloss: "student-NOM book-ACC read-PST-DECL",
  translation: "The student read a book.",
};
export type Gloss = typeof baseGloss;
export const tags: Record<string, string> = {
  "1": "1인칭",
  "2": "2인칭",
  "3": "3인칭",
  A: "타동사 주어",
  ABL: "탈격",
  ABS: "절대격",
  ACC: "대격",
  ADJ: "형용사",
  ADV: "부사",
  ALL: "향격",
  ART: "관사",
  AUX: "조동사",
  CAUS: "사동",
  CLF: "분류사",
  COM: "공동격",
  COMP: "보문소",
  COND: "조건",
  COP: "계사",
  DAT: "여격",
  DECL: "평서",
  DEF: "정관",
  DEM: "지시",
  DET: "한정사",
  DU: "쌍수",
  ERG: "능격",
  F: "여성",
  FUT: "미래",
  GEN: "속격",
  HON: "존대",
  IMP: "명령",
  INDF: "부정관",
  INF: "부정사",
  INS: "도구격",
  IPFV: "비완료상",
  LOC: "처격",
  M: "남성",
  NEG: "부정",
  NMLZ: "명사화",
  NOM: "주격",
  OBL: "사격",
  P: "타동사 목적어",
  PASS: "피동",
  PFV: "완료상",
  PL: "복수",
  POSS: "소유",
  PROG: "진행",
  PRS: "현재 시제",
  PRF: "완료 시제",
  PST: "과거",
  Q: "의문",
  REFL: "재귀",
  REL: "관계 표지",
  S: "자동사 주어",
  SG: "단수",
  TOP: "화제",
  VOC: "호격",
};
export function alignGloss(g: Gloss) {
  const tokens = (s: string) => s.trim().split(/\s+/).filter(Boolean);
  const a = tokens(g.seg),
    b = tokens(g.gloss);
  if (!a.length || !b.length) throw Error(tx("분절과 풀이를 입력하세요."));
  if (Math.max(a.length, b.length) > 350)
    throw Error(tx("한 예문은 350어절까지 지원합니다."));
  function marks(s: string) {
    return s.match(/[-=~]/g)?.join("") || "";
  }
  const rows = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => {
    const form = a[i] || "",
      meaning = b[i] || "";
    const issue =
      !form || !meaning
        ? tx("어절 수 불일치")
        : marks(form) !== marks(meaning)
          ? tx("경계 불일치")
          : /(^[-=~]|[-=~]$|[-=~]{2})/.test(form) ||
              /(^[-=~]|[-=~]$|[-=~]{2})/.test(meaning)
            ? tx("빈 형태소")
            : "";
    return { form, meaning, issue };
  });
  const abbr = [
    ...new Set(
      g.gloss.split(/[^A-Za-z0-9]+/).filter((a) => /^[A-Z0-9]+$/.test(a)),
    ),
  ].sort();
  return {
    rows,
    abbr,
    errors: rows.filter((x) => x.issue).length,
    morphemes: a.reduce((s, t) => s + 1 + marks(t).length, 0),
  };
}
export const ipaGroups: Record<string, string[]> = {
  자음: "p b t d ʈ ɖ c ɟ k ɡ q ɢ ʔ m ɱ n ɳ ɲ ŋ ɴ ʙ r ʀ ⱱ ɾ ɽ ɸ β f v θ ð s z ʃ ʒ ʂ ʐ ç ʝ x ɣ χ ʁ ħ ʕ h ɦ ɬ ɮ ʋ ɹ ɻ j ɰ l ɭ ʎ ʟ w ɥ ɕ ʑ t͡ɕ t͡ʃ d͡ʒ".split(
    " ",
  ),
  모음: "i y ɨ ʉ ɯ u ɪ ʏ ʊ e ø ɘ ɵ ɤ o ə ɛ œ ɜ ɞ ʌ ɔ æ ɐ a ɶ ɑ ɒ ɚ ɝ".split(
    " ",
  ),
  운율: "ˈ ˌ ː ˑ ̆ . | ‖ ‿ ↗ ↘ ˥ ˦ ˧ ˨ ˩ ꜛ ꜜ ́ ̀ ̂ ̌ ̄".split(" "),
  "보조 부호": [
    "͡",
    "͜",
    "ʰ",
    "ʷ",
    "ʲ",
    "ˠ",
    "ˤ",
    "ⁿ",
    "ˡ",
    "̥",
    "̬",
    "̹",
    "̜",
    "̟",
    "̠",
    "̈",
    "̽",
    "̩",
    "̯",
    "˞",
    "̤",
    "̰",
    "̼",
    "̪",
    "̺",
    "̻",
    "̃",
    "̚",
    "̝",
    "̞",
    "̘",
    "̙",
    "̴",
    "ʼ",
    "̋",
    "̏",
  ],
  기타: "ʘ ǀ ǃ ǂ ǁ ɓ ɗ ʄ ɠ ʛ ʍ ɧ ʜ ʢ ʡ ɺ ɫ ʦ ʣ ɐ ˀ ʱ ꜜ".split(" "),
};
const combine = /[\p{M}ːˑ˞ʰʷʲˠˤⁿˡʼʱˀ]/u;
export function ipaSegments(raw: string, stress: boolean, manual: boolean) {
  let s = raw
    .trim()
    .replace(/^\[|\]$|^\/|\/$/g, "")
    .normalize("NFD");
  if (!stress) s = s.replace(/[ˈˌ.‿]/g, "");
  if (manual)
    return s
      .split(/\s+/)
      .filter(Boolean)
      .map((t) => t.normalize("NFC"));
  const out: string[] = [];
  let tie = false;
  for (const c of s) {
    if (/\s/.test(c)) continue;
    if ((tie || combine.test(c)) && out.length) out[out.length - 1] += c;
    else out.push(c);
    tie = c === "\u0361" || c === "\u035c";
  }
  return out.map((t) => t.normalize("NFC"));
}
// The first row of a saved word list can outlive the UI language that created it.
const ipaHeaders = new Set([
  "wort,transkription",
  "palabra,transcripción",
  "mot,transcription",
  "palavra,transcrição",
  "từ,phiên âm",
  "слово,транскрипция",
  "كلمة,نسخ صوتي",
]);
export function minimalPairs(raw: string, stress: boolean, manual: boolean) {
  const lines = readCSV(raw, undefined, 4001);
  const [word, phonetics] = lines[0].slice(0, 2).map(s => s.trim());
  if (
    (/^(word|form|표제어|단어)$/i.test(word) && /^(IPA|전사|발음)$/i.test(phonetics)) ||
    ipaHeaders.has([word, phonetics].join(",").toLowerCase())
  )
    lines.shift();
  if (!lines.length || lines.length > 4000 || ![2, 3].includes(lines[0].length))
    throw Error(
      tx("단어와 전사 두 열을 입력하세요. 세 번째 열은 뜻입니다. 단어는 4,000개까지 분석합니다."),
    );
  const words = lines.map(([word, ipa, gloss], i) => {
    const tokens = ipaSegments(ipa, stress, manual);
    if (
      tokens.length < 1 ||
      tokens.length > 65 ||
      !word.trim() ||
      ipa.length > 256
    )
      throw Error(tx("{0}번째 단어와 전사를 확인하세요.", i + 1));
    return { word, ipa, gloss, tokens };
  });
  const groups = new Map<string, number[]>(),
    inventory = new Map<string, number>();
  const results: (number | string)[][] = [];
  const contrasts = new Map<string, number>();
  for (const [i, { word, tokens, ipa }] of words.entries()) {
    for (let j = 0; j < tokens.length; j++) {
      const seg = tokens[j];
      inventory.set(seg, (inventory.get(seg) || 0) + 1);
      const key = JSON.stringify([
        j,
        ...tokens.slice(0, j),
        null,
        ...tokens.slice(j + 1),
      ]);
      const ids = groups.get(key) || [];
      for (const alt of ids) {
        const item = words[alt],
          other = item.tokens[j];
        if (seg === other) continue;
        const pair = [seg, other].sort().join(" ∼ ");
        contrasts.set(pair, 1 + (contrasts.get(pair) || 0));
        results.push([
          item.word,
          item.ipa,
          word,
          ipa,
          other,
          seg,
          j + 1,
          (tokens[j - 1] || "#") + " __ " + (tokens[j + 1] || "#"),
        ]);
        if (results.length > 30000)
          throw Error(tx("최소대립 후보가 3만 쌍을 넘었습니다. 목록을 나누세요."));
      }
      ids.push(i);
      groups.set(key, ids);
    }
  }
  return {
    words,
    results,
    inventory: [...inventory].sort((a, b) => b[1] - a[1]),
    contrasts: [...contrasts].sort((a, b) => b[1] - a[1]),
  };
}
