import { trn } from "./language-ui.js";
// Positions count glyphs, not the line separators shown in quotes.
export function paragraphRuns(items) {
  const result = [];
  let from = 0,
    text = "",
    at = 0;
  const flush = () => {
    if (text.trim()) result.push({ text, from, to: from + text.length });
    text = "";
    from = at;
  };
  for (const item of items) {
    const str = item.str || "";
    text += str;
    at += str.length;
    if (item.hasEOL) flush();
  }
  flush();
  return result;
}
export function passage(items, start = 0, end = Number.MAX_SAFE_INTEGER) {
  return paragraphRuns(items)
    .filter((r) => r.to > start && r.from < end)
    .map((r) => r.text.slice(Math.max(0, start - r.from), Math.min(r.text.length, end - r.from)))
    .join("\n")
    .trim();
}
export async function pageText(view, n) {
  return passage((await view.content(n)).items);
}
export function cite(view, n, from) {
  return view.label?.(n, from) || trn("{0}쪽", n);
}
export async function sourceSpan(view, row) {
  const spans = paragraphRuns((await view.content(row.page)).items);
  const runs = spans.filter((r) => r.to > row.from && r.from < row.to);
  if (!runs.length) return row.text;
  return runs
    .map((r) => r.text)
    .join("\n")
    .trim();
}
