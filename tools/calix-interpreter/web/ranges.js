// Inputs are one-based. All callers receive the order the reader specified.
export function parsePages(raw, length, allowDuplicates = false) {
  const pages = [];
  const seen = new Set();
  if (!Number.isInteger(length) || length < 1 || !raw?.trim() || raw.length > 100000)
    throw Error("쪽 번호를 입력하세요.");
  for (const part of raw.split(/[,，]/)) {
    const m = /^\s*(\d{1,5})\s*(?:[-–~]\s*(\d{1,5}))?\s*$/.exec(part);
    if (!m) throw Error("쪽 번호는 1, 3-5처럼 입력하세요.");
    const a = Number(m[1]),
      b = Number(m[2] || m[1]);
    if (a < 1 || b < a || b > length)
      throw Error("1쪽부터 " + length + "쪽까지 지정하세요. 범위는 작은 쪽부터 입력하세요.");
    for (let p = a; p <= b; p++) {
      if (allowDuplicates || !seen.has(p)) pages.push(p);
      seen.add(p);
      if (pages.length > 20000) throw Error("최대 20,000쪽까지 선택할 수 있습니다.");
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
