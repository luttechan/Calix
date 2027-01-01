/** Currency stays an integer in the ledger. Indices refer to the visible text, including commas. */
const grouping = new Intl.NumberFormat("ko-KR", { useGrouping: true, maximumFractionDigits: 0 });
export const groupedWon = (amount: number) =>
  Number.isSafeInteger(amount) ? grouping.format(amount === 0 ? 0 : amount) : "";
function normalize(text: string) {
  return text
    .normalize("NFKC")
    .replace(/[−﹣]/gu, "-")
    .replace(/[٠-٩۰-۹]/gu, (c) => String(c.charCodeAt(0) % 16))
    .replace(/٬/gu, ",");
}

// Reject decimals, combined values and misgrouped imports rather than silently changing the amount.
export function pastedWon(text: string) {
  if (text.length > 80) return;
  const raw = normalize(text.trim())
    .replace(/^(?:₩|KRW)\s*/iu, "")
    .replace(/\s*(?:원|KRW)$/iu, "")
    .trim();
  if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+)$/u.test(raw)) return;
  return raw.replace(/[, ]/g, "");
}
export function editWon(text: string, caret: number, negative: boolean) {
  if (text.length > 80) return;
  const raw = normalize(text);
  const digits = raw.replaceAll(",", "");
  if (!/^-?\d*$/.test(digits) || (!negative && digits.startsWith("-"))) return;
  if (!digits || digits === "-") return { text: digits, caret: digits.length, value: Number.NaN };
  const value = Number(digits);
  if (!Number.isSafeInteger(value)) return;
  const visible = (Object.is(value, -0) ? "-" : "") + groupedWon(value);
  // Ignore grouping separators when matching the digits to the right of the insertion point.
  const right = raw.slice(caret).replace(/\D/g, "").length;
  let position = visible.length;
  for (let i = 0; i < right && position > 0; i++) {
    while (position > 0 && visible[position - 1] === ",") position--;
    if (position > 0) position--;
  }
  if (caret === 0) position = 0;
  else if (visible[position - 1] === "," && raw[caret - 1] !== ",") position--;
  return { text: visible, caret: position, value };
}
export function deleteAtComma(value: string, pos: number, backwards: boolean) {
  if (backwards && value[pos - 1] === ",") return { from: pos - 2, to: pos };
  if (!backwards && value[pos] === ",") return { from: pos, to: pos + 2 };
}

// A digit deleted inside 100,000 must not collapse the remaining five zeros.
// Keep their places while the caret is in the middle, then normalize on blur.
export function draftWon(
  raw: string,
  caret: number,
  negative: boolean,
  inserted: string,
  pendingGroup: boolean,
) {
  const clean = normalize(raw);
  const invalid = (error: "negative" | "digits" | "group" | "limit") => ({
    text: raw,
    caret,
    value: Number.NaN,
    error,
  });
  if (clean.length > 80) return invalid("limit");
  if (!negative && clean.includes("-")) return invalid("negative");
  if (!/^-?[\d,]*$/.test(clean)) return invalid("digits");
  // A manually entered comma is only a thousands separator once the group is complete.
  // Reformat automatically inserted separators normally while editing adjacent digits.
  if (
    (pendingGroup || normalize(inserted).includes(",")) &&
    clean.includes(",") &&
    !/^-?\d{1,3}(,\d{3})+$/.test(clean)
  )
    return invalid("group");
  const next = editWon(clean, caret, negative);
  if (!next) return invalid("limit");
  if (next.text === "-") return invalid("digits");
  const plain = clean.replaceAll(",", "");
  if (/^-?0\d/.test(plain) && /\d/.test(clean.slice(caret))) {
    const text = plain.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    next.caret = 0;
    let before = clean.slice(0, caret).replaceAll(",", "").length;
    while (before && next.caret < text.length) {
      if (text[next.caret++] !== ",") before--;
    }
    next.text = text;
  }
  return { ...next, error: undefined };
}
