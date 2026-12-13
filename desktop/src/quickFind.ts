const normalize = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");

// Compatibility jamo such as ㅈ become leading consonants (ᄌ) under NFKC.
function initials(text: string) {
  return text.replace(/[가-힣]/g, char => String.fromCharCode(0x1100 + Math.floor((char.charCodeAt(0) - 0xac00) / 588)));
}

export function quickFind(query: string) {
  const words = query.trim().split(/\s+/).filter(Boolean).map(normalize);
  return (...fields: string[]) => {
    const normalized = fields.map(normalize);
    return words.every(word => {
      const byInitial = /^[ᄀ-ᄒ]{2,}$/.test(word);
      return normalized.some(field => field.includes(word) || (byInitial && initials(field).includes(word)));
    });
  };
}

export function pageNumber(value: string, page: number, pages: number) {
  const number = value.normalize("NFKC").trim();
  return /^\d+$/.test(number) ? Math.min(pages, Math.max(1, Number(number))) : page;
}
