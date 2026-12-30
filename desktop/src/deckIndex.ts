type DeckLabel = { id: number; name: string };

const fold = (s: string) => s.normalize("NFKC").toLowerCase().trim().replace(/\s*(?:::|\/)\s*/gu, "::");

export function deckIndex<T extends DeckLabel>(decks: readonly T[]) {
  const byId = new Map(decks.map(d => [d.id, d]));
  const names = new Set(decks.map(d => d.name));
  const labels = decks.map(deck => {
    const parts = deck.name.split("::");
    // A hidden or missing parent (notably Default) is not a selectable deck.
    const root = !parts.slice(0,-1).some((_p,i) => names.has(parts.slice(0,i+1).join("::")));
    return {deck, root, text:fold(deck.name)};
  });
  return {
    byId,
    find(query:string, rootsOnly:boolean) {
      const key = fold(query);
      return labels.filter(({root, text}) => (!rootsOnly || root) && text.includes(key)).map(x => x.deck);
    },
  };
}
