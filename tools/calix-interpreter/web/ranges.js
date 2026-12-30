import { trn, pageDigits } from "./language-ui.js";
const maxPages = 20_000;
// compactPages can emit five digits and a comma-space per page in a custom order.
const maxRangeLength = maxPages * 7;

// Inputs are one-based. All callers receive the order the reader specified.
export function parsePages(raw, length, allowDuplicates = false) {
  const pages = [];
  const seen = new Set();
  if (!Number.isInteger(length) || length < 1 || typeof raw !== "string")
    throw Error(trn("쪽 번호를 입력하세요."));
  if (raw.length > maxRangeLength) throw Error(trn("쪽 번호 목록이 너무 깁니다."));
  if (!raw.trim()) throw Error(trn("쪽 번호를 입력하세요."));
  for (const part of pageDigits(raw).split(/[,，،]/)) {
    const m = /^\s*(\d{1,5})\s*(?:[-–~]\s*(\d{1,5}))?\s*$/.exec(part);
    if (!m) throw Error(trn("쪽 번호는 1, 3-5처럼 입력하세요."));
    const a = Number(m[1]),
      b = Number(m[2] || m[1]);
    if (a < 1 || b < a || b > length)
      throw Error(trn("1쪽부터 {0}쪽까지 지정하세요. 범위는 작은 쪽부터 입력하세요.", length));
    if (!allowDuplicates && pages.length === length) continue;
    for (let p = a; p <= b; p++) {
      if (!allowDuplicates) {
        if (seen.has(p)) continue;
        seen.add(p);
      }
      if (pages.length === maxPages) throw Error(trn("선택 한도는 20,000쪽입니다."));
      pages.push(p);
    }
  }
  return pages;
}
export function compactPages(values) {
  const groups = [];
  for (let i = 0; i < values.length; i++) {
    const a = values[i];
    while (i + 1 < values.length && values[i + 1] === values[i] + 1) i++;
    groups.push(a === values[i] ? String(a) : a + "-" + values[i]);
  }
  return groups.join(", ");
}
