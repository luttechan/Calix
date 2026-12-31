import { currentLanguage, t } from "./i18n";

// Normalize only search keys. A global NFD/mark removal would change Korean
// initials and the distinction between か and が in Japanese text.
const arabicDigits = /[٠-٩۰-۹]/g;
const dayFirst = new Set(["de", "es", "fr", "pt-BR", "ru", "vi", "ar"]);
const digits = (s: string) => s.replace(arabicDigits, c => String(c.charCodeAt(0) & 15));

export function searchText(text: string) {
  const folded = text.normalize("NFKC").toLowerCase();
  if (!/[^\x00-\x7fᄀ-ᇿ가-힣一-鿿ぁ-ヿ]/.test(folded)) return folded;
  return digits(folded)
    .replace(/[\u061c\u200e\u200f\u2066-\u2069ـ]/g, "")
    .replace(/[’‘]/g, "'")
    .replace(/[\p{Script=Latin}\p{Script=Arabic}][\p{Script=Latin}\p{Script=Arabic}\p{M}]*/gu,
      w => w.normalize("NFD").replace(/\p{M}/gu, ""))
    .replace(/đ/g, "d").replace(/ß/g, "ss").replace(/ё/g, "е");
}
const normalize = (text: string) => searchText(text).replace(/\s+/g, "");

// Compatibility jamo such as ㅈ become leading consonants (ᄌ) under NFKC.
function initials(text: string) {
  return text.replace(/[가-힣]/g, char => String.fromCharCode(0x1100 + Math.floor((char.charCodeAt(0) - 0xac00) / 588)));
}

// Aliases are built-in search hints, never titles or text entered by the user.
export function searchHints(source = "") {
  const translated = t(source);
  return !translated || source === translated ? source : source + " " + translated;
}

export function quickFind(query: string) {
  const words = query.trim().split(/\s+/).filter(Boolean).map(word => {
    const text = normalize(word);
    return { text, byInitial: /^[ᄀ-ᄒ]{2,}$/.test(text) };
  });
  return (...fields: string[]) => {
    if (!words.length) return true;
    const normalized = fields.map(normalize);
    let first: string[] | undefined;
    return words.every(({text, byInitial}) =>
      normalized.some((field, index) => field.includes(text) ||
        (byInitial && ((first ??= [])[index] ??= initials(field)).includes(text))));
  };
}

// Search displayed calendar dates with or without separators. A literal
// title ("A-1", "1.2") can still match before date normalization.
const displayedDate = /(^|\s)(?:(\d{4})\s*[./年년-]\s*)?(\d{1,2})\s*[./月월-]\s*(\d{1,2})[.日일]?(?!\S)/g;
export function findDated(query: string) {
  const text = searchText(query);
  const match = quickFind(text);
  if (!/\d/.test(text)) return (_date: string, ...fields: string[]) => match(...fields);
  const sortable = dayFirst.has(currentLanguage()) ? text.replace(
    /(^|\s)(\d{1,2})\s*[./-]\s*(\d{1,2})(?:[./-]\s*(\d{4}))?\.?(?=\s|$)/g,
    (original, prefix: string, day: string, month: string, year?: string) =>
      Number(month) > 12 ? original : prefix + (year ? year + "-" : "") + month + "-" + day
  ) : text;
  const dates: string[] = [];
  const rest = sortable.replace(displayedDate, (_, prefix: string, year: string, month: string, day: string) => {
    dates.push((year ? year + "-" : "") + month.padStart(2, "0") + "-" + day.padStart(2, "0"));
    return prefix;
  });
  if (dates.length) {
    const words = quickFind(rest);
    return (date: string, ...fields: string[]) =>
      (dates.every(key => key.length === 5 ? date.slice(5, 10) === key : date.slice(0, 10) === key)
        && words(...fields)) || match(...fields);
  }
  return (date: string, ...fields: string[]) => {
    if (!date) return match(...fields);
    return match(...fields, date, date.replaceAll("-", "."), date.replaceAll("-", "/"), date.replaceAll("-", ""));
  };
}

export function pageNumber(value: string, page: number, pages: number) {
  const number = digits(value.normalize("NFKC")).trim();
  return /^\d+$/.test(number) ? Math.min(pages, Math.max(1, Number(number))) : page;
}
