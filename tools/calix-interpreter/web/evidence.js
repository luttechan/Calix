import { trn } from "./language-ui.js";
import { paragraphRuns } from "./passage.js";

const encoder = new TextEncoder();
const gram = new Intl.Segmenter("ko", { granularity: "sentence" });
// Link each normalized line break to a source offset. Do not use text outside
// the user's interval, including when this starts in the middle of a glyph run.
export function sourceSentences(items, page, selection) {
  const runs = paragraphRuns(items);
  const begin = selection?.from || 0,
    finish = selection?.to ?? Infinity;
  let source = "";
  const positions = [];
  const result = [];
  for (const row of runs) {
    const first = Math.max(begin, row.from),
      end = Math.min(finish, row.to);
    if (first >= end) continue;
    if (source) {
      source += "\n";
      positions.push(first);
    }
    for (let i = first; i < end; i++) {
      source += row.text[i - row.from];
      positions.push(i);
    }
    if (source.length > 1500000) throw Error(trn("본문이 너무 깁니다. 구절을 직접 선택하세요."));
  }
  for (const value of gram.segment(source)) {
    const raw = value.segment,
      first = raw.search(/\S/u);
    if (first < 0) continue;
    let offset = value.index + first;
    const last = value.index + raw.trimEnd().length;
    while (offset < last) {
      // Long OCR runs and paragraphs are split on Unicode word boundaries.
      let stop = Math.min(offset + 950, last);
      if (stop < last) {
        let end = stop;
        while (end > offset + 420 && !/\s/u.test(source[end])) end--;
        if (end > offset + 420) stop = end;
        if (/[\uDC00-\uDFFF]/u.test(source[stop])) --stop;
      }
      const text = source.slice(offset, stop);
      const from = positions[offset],
        to = positions[stop - 1] + 1;
      if (text.trim() && to > from) result.push({ text, page, from, to });
      offset = stop;
      while (offset < last && /\s/u.test(source[offset])) offset++;
    }
  }
  return result;
}

// Numbered running heads and footers often look like a simple answer. Restrict
// the filter to short lines at the edges of a page. A manual selection always
// keeps its original text and a one-line slide is never discarded.
export function studyBody(rows) {
  if (rows.length < 3) return rows;
  return rows.filter(({ text }, index) => {
    if (index !== 0 && index !== rows.length - 1) return true;
    const line = text.trim().replace(/\s+/gu, " ");
    if (line.length > 100) return true;
    return (
      !/^(?:[-–—]\s*)?(?:[Pp](?:age|\.)?\s*)?\d{1,5}(?:\s*(?:\/|of)\s*\d{1,5})?\s*(?:쪽|[-–—])?$/u.test(
        line,
      ) && !/[\p{L}]\s+[|/｜•]\s+(?:[\p{L}\p{M}._-]+\s+){0,5}\d{1,5}\s*(?:쪽)?$/u.test(line)
    );
  });
}

export function groupsOf(rows) {
  const batches = [];
  let current = [],
    size = 0;
  for (const excerpt of rows) {
    const len = encoder.encode(excerpt.text).length;
    if (current.length && (size + len > 6450 || current.length >= 40)) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(excerpt);
    size += len;
  }
  if (current.length) batches.push(current);
  return batches;
}
const skip = new Set(
  "the and its which after were would into this then from with their where these must that other about after has have before there some when could should under they though thus using have".split(
    " ",
  ),
);
function terms(text) {
  return (text.match(/[\p{L}\p{M}][\p{L}\p{M}\-]{1,}/gu) || []).filter(
    (t) => !skip.has(t.toLowerCase()) && t.length >= 3,
  );
}
function priority(text, freq, parts) {
  if (!parts.length || text.length < 12 || /^\W*\d+\W*$/u.test(text)) return -1;
  const tf = parts.reduce((s, w) => s + Math.log(1 + (freq.get(w.toLowerCase()) || 1)), 0);
  return (
    tf / Math.sqrt(parts.length) +
    (/[.!?。！？]$/u.test(text) ? 3 : 0) +
    (text.length >= 22 && text.length <= 240 ? 1 : 0) -
    (text.length > 370 ? 2 : 0)
  );
}
export function studyLocally(rows, kind, limit = 4) {
  const counts = new Map();
  const candidates = rows.map((e, index) => {
    const parts = [...new Set(terms(e.text))];
    for (const t of parts) {
      const k = t.toLowerCase();
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    return { e, index, parts };
  });
  const seen = new Set(),
    chosen = [];
  for (const item of candidates) item.rank = priority(item.e.text, counts, item.parts);
  for (const row of candidates.sort((a, b) => b.rank - a.rank)) {
    if (seen.has(row.e.text) || row.rank < 0) continue;
    seen.add(row.e.text);
    chosen.push(row);
    if (chosen.length === limit) break;
  }
  if (!chosen.length && rows.length && kind === "summary") return [{ source: rows[0] }];
  return chosen
    .sort((a, b) => a.index - b.index)
    .map(({ e, parts }) => {
      if (kind === "summary") return { source: e };
      const possible = parts.filter((p) => p.length < 66);
      if (!possible.length) return null;
      const answer = possible.sort((a, b) => b.length - a.length)[0];
      const question = e.text.replace(answer, "________");
      const rest = e.text
        .slice(Math.max(0, e.text.indexOf(answer) - 40), e.text.indexOf(answer))
        .trim();
      const after = e.text
        .slice(e.text.indexOf(answer) + answer.length, e.text.indexOf(answer) + answer.length + 35)
        .trim();
      const clue =
        rest && after.length > 2
          ? trn("‘{0}’와 ‘{1}’ 사이", rest, after)
          : rest
            ? trn("‘{0}’ 뒤", rest)
            : trn("‘{0}’ 앞", after);
      return {
        source: e,
        question,
        answer,
        explanation: trn("{0}에 들어가는 원문 표현은 ‘{1}’입니다.", clue, answer),
      };
    })
    .filter(Boolean);
}
export function verifyAnswers(reply, batch, kind) {
  if (!Array.isArray(reply?.items) || !reply.items.length || reply.items.length > 3)
    throw Error(trn("응답 형식을 확인하지 못했습니다."));
  return reply.items.map((it) => {
    if (!Number.isInteger(it?.source) || it.source < 1 || it.source > batch.length)
      throw Error(trn("지정한 범위에 없는 출처입니다."));
    const item = { source: batch[it.source - 1] };
    for (const key of kind === "summary" ? ["summary"] : ["question", "answer", "explanation"]) {
      if (typeof it[key] !== "string" || !it[key].trim() || it[key].length > 1800)
        throw Error(trn("내용이 빠진 응답입니다."));
      item[key] = it[key].trim();
    }
    return item;
  });
}
