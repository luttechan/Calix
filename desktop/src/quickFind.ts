const normalize = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");

// Compatibility jamo such as ㅈ become leading consonants (ᄌ) under NFKC.
function initials(text: string) {
  return text.replace(/[가-힣]/g, char => String.fromCharCode(0x1100 + Math.floor((char.charCodeAt(0) - 0xac00) / 588)));
}

export function quickFind(query: string) {
  const words = query.trim().split(/\s+/).filter(Boolean).map(normalize);
  return (...fields: string[]) => {
    if (!words.length) return true;
    const normalized = fields.map(normalize);
    return words.every(word => {
      const byInitial = /^[ᄀ-ᄒ]{2,}$/.test(word);
      return normalized.some(field => field.includes(word) || (byInitial && initials(field).includes(word)));
    });
  };
}

// Search displayed calendar dates with or without separators. A literal
// title ("A-1", "1.2") can still match before date normalization.
const displayedDate = /(^|\s)(?:(\d{4})\s*[./年년-]\s*)?(\d{1,2})\s*[./月월-]\s*(\d{1,2})[.日일]?(?!\S)/g;
export function findDated(query: string) {
  const text = query.normalize("NFKC");
  const match = quickFind(text);
  if (!/\d/.test(text)) return (_date: string, ...fields: string[]) => match(...fields);
  const normalized = text.replace(displayedDate, (_, prefix: string, year: string, month: string, day: string) =>
    prefix + (year ? year + "-" : "") + month.padStart(2, "0") + "-" + day.padStart(2, "0"));
  const byDate = normalized === text ? match : quickFind(normalized);
  return (date: string, ...fields: string[]) => {
    if (!date) return match(...fields);
    if (byDate !== match && match(...fields)) return true;
    return byDate(...fields, date, date.replaceAll("-", "."), date.replaceAll("-", "/"), date.replaceAll("-", ""));
  };
}

export function pageNumber(value: string, page: number, pages: number) {
  const number = value.normalize("NFKC").trim();
  return /^\d+$/.test(number) ? Math.min(pages, Math.max(1, Number(number))) : page;
}
