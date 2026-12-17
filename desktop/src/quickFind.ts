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

// Search displayed calendar dates with or without separators. Avoid changing
// unrelated title text ("A-1" and "A1" may refer to different assignments).
export function findDated(query: string) {
  const match = quickFind(query);
  const includeDate = /\d/.test(query.normalize("NFKC"));
  return (date: string, ...fields: string[]) => {
    if (!date || !includeDate) return match(...fields);
    return match(...fields, date, date.replaceAll("-", "."), date.replaceAll("-", "/"), date.replaceAll("-", ""));
  };
}

export function pageNumber(value: string, page: number, pages: number) {
  const number = value.normalize("NFKC").trim();
  return /^\d+$/.test(number) ? Math.min(pages, Math.max(1, Number(number))) : page;
}
