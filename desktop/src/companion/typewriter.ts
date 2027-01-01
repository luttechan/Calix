let splitter: Intl.Segmenter | undefined;

export function glyphs(text: string) {
  if (!Intl.Segmenter) return Array.from(text);
  splitter ??= new Intl.Segmenter("ko", {granularity:"grapheme"});
  return Array.from(splitter.segment(text), part => part.segment);
}

export const spoken = (unit: string) => /[\p{L}\p{N}]/u.test(unit);

export function interval(unit: string, prior?: string) {
  if (unit === "…") return prior === "…" ? 80 : 140;
  if (/[.!?。！？]/.test(unit)) return 116;
  if (/[,，、]/.test(unit)) return 80;
  if (/\s/.test(unit)) return 24;
  return 42;
}

// Reveal at most one grapheme per frame. A suspended tab cannot accrue a queue of notes.
export class LetterRun {
  private readonly units: string[];
  private index = 0;
  private elapsed = 0;
  offset = 0;
  constructor(readonly text: string) { this.units = glyphs(text); }

  get done() { return this.index === this.units.length; }

  finish() {
    this.offset = this.text.length;
    this.index = this.units.length;
  }

  step(ms: number, play: (unit: string, index: number) => void) {
    if (this.done) return false;
    this.elapsed += Math.min(60, Math.max(0, ms));
    const i = this.index;
    const unit = this.units[i];
    const delay = interval(unit, this.units[i - 1]);
    if (this.elapsed < delay) return false;
    this.elapsed = Math.min(this.elapsed - delay, 22);
    this.offset += unit.length;
    this.index++;
    if (spoken(unit)) play(unit, i);
    return true;
  }
}
