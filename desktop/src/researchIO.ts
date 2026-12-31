import { invoke, isTauri } from "@tauri-apps/api/core";
import { t } from "./i18n";
import { authorNames, cite, clip, tagList, type Draft, type Entry, type Paper } from "./researchData";

export type Output = "bib" | "ris" | "csv" | "txt";

function oneLine(s: string) {
  return s
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function csvCell(s: string) {
  const value = s.replace(/\r\n?/g, "\n");
  // Spreadsheet formula syntax must remain inert even after leading whitespace.
  const prefix = /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/.test(value) || /^[\t\r\n]/.test(value) ? "'" : "";
  return '"' + prefix + value.replaceAll('"', '""') + '"';
}
const tex: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "^": "\\textasciicircum{}",
  "~": "\\textasciitilde{}",
};
const bibEscape = (s: string) => oneLine(s).replace(/[\\{}#&$%_^~]/g, (c) => tex[c] || "\\" + c);
export function paperText(rows: Paper[], format: Output) {
  if (format === "txt") return rows.map(cite).join("\r\n\r\n");
  if (format === "csv") {
    const headings = [
      "논문",
      "저자",
      "발행 연도",
      "학술지",
      "DOI",
      "arXiv",
      "태그",
      "연구 질문",
      "연구 방법",
      "주요 결과",
      "한계",
      "인용 구절",
      "메모",
    ];
    return (
      "\ufeff" +
      [
        headings.map((v) => t(v)),
        ...rows.map((p) => [
          p.title,
          p.author,
          p.year,
          p.venue,
          p.doi,
          p.arxiv || "",
          p.tags.join(", "),
          p.question,
          p.method,
          p.finding,
          p.limits,
          p.quote,
          p.note,
        ]),
      ]
        .map((row) => row.map(csvCell).join(","))
        .join("\r\n")
    );
  }
  if (format === "bib")
    return rows
      .map((p, i) => {
        const fields = [
          ["title", p.title],
          ["author", authorNames(p.author).join(" and ")],
          ["year", p.year],
          ["journal", p.venue],
          ["doi", p.doi],
          ...(p.arxiv ? [["eprint", p.arxiv],["archivePrefix","arXiv"],["url","https://arxiv.org/abs/"+p.arxiv]] : []),
          ["keywords", p.tags.join(", ")],
        ].filter(([, value]) => value);
        return (
          "@" +
          (p.venue ? "article" : "misc") +
          "{calix" +
          p.id.slice(0, 12) +
          "_" +
          (i + 1) +
          ",\n" +
          fields.map(([k, v]) => "  " + k + " = {" + bibEscape(v) + "}").join(",\n") +
          "\n}"
        );
      })
      .join("\n\n");
  return rows
    .map((p) =>
      [
        ["TY", p.venue ? "JOUR" : "GEN"],
        ["TI", p.title],
        ...authorNames(p.author).map((a) => ["AU", a]),
        ["PY", p.year],
        ["JO", p.venue],
        ["DO", p.doi],
        ...(p.arxiv ? [["UR","https://arxiv.org/abs/"+p.arxiv]] : []),
        ...p.tags.map((tag) => ["KW", tag]),
      ]
        .filter(([, v]) => v)
        .map(([k, v]) => k + "  - " + oneLine(v))
        .concat("ER  - ")
        .join("\r\n"),
    )
    .join("\r\n\r\n");
}

export function notesText(entries: Entry[]) {
  return entries
    .map((item) =>
      [
        item.title,
        [item.day, item.at, item.location, item.people].filter(Boolean).join(" / "),
        ...(["question", "method", "finding", "limits", "quote", "note", "action"] as const).map((k) =>
          item[k]
            ? t(
                {
                  question: "연구 질문",
                  method: "연구 방법",
                  finding: "주요 결과",
                  limits: "한계",
                  quote: "인용 구절",
                  note: "메모",
                  action: "후속 작업",
                }[k],
              ) +
              "\n" +
              item[k]
            : "",
        ),
      ]
        .filter(Boolean)
        .join("\n\n"),
    )
    .join("\n\n--------------------\n\n");
}

export async function output(format: Output | "ics" | "md", contents: string) {
  if (!contents || new Blob([contents]).size > 20 * 1024 * 1024)
    throw new Error(t("내보낼 항목 수를 줄이세요."));
  if (isTauri()) return invoke<boolean>("save_references", { format, contents });
  const url = URL.createObjectURL(
    new Blob([contents], {
      type:
        format === "csv"
          ? "text/csv;charset=utf-8"
          : format === "ics"
            ? "text/calendar;charset=utf-8"
            : format === "md" ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "Calix-Research." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}

const doiLink = /^https?:\/\/(?:dx\.)?doi\.org\//i;
const preprintLink = /^https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf)\/((?:[0-9]{4}\.[0-9]{4,5}|[a-zA-Z][a-zA-Z0-9.-]{0,39}\/[0-9]{7})(?:v[1-9][0-9]{0,4})?)(?:\.pdf)?(?:[?#].*)?$/i;
function risValue(raw: string) {
  return oneLine(raw.replace(/(?!\u200d)[\p{Cf}\p{Cs}\p{Co}\p{Cn}]/gu, " "));
}

export function readRIS(source: string, existing: Paper[]) {
  const rows: Draft[] = [];
  const canonical = (value:string)=>value.toLowerCase().replace(/v\d+$/,"");
  const identifiers = new Set(existing.flatMap(p=>p.arxiv?[canonical(p.arxiv)]:[]));
  const dois = new Set(existing.filter((p) => p.doi).map((p) => p.doi.toLowerCase()));
  const key = (p: Draft) => JSON.stringify([p.title, p.author, p.year].map(
    (v) => (v || "").toLowerCase().normalize("NFKC").replace(/\s/g, "")));
  const titles = new Set(existing.map(key));
  let fields = new Map<string, string[]>(),
    discarded = 0,
    repeated = 0,
    shortened = 0;
  function finish() {
    if (!fields.size) return;
    const get = (...ids: string[]) => ids.map((k) => fields.get(k)?.find(Boolean)).find(Boolean) || "";
    const title = get("TI", "T1", "CT");
    const links = fields.get("UR") || [];
    const doi = (get("DO") || links.find(url => doiLink.test(url))?.split(/[?#]/)[0] || "")
      .replace(/^doi:\s*/i, "").replace(doiLink, "");
    const arxiv = links.find(url => preprintLink.test(url))?.match(preprintLink)?.[1].replace(/V(?=\d+$)/, "v");
    const author = [...new Set(fields.get("AU")?.filter(Boolean))].join("; ");
    const venue = get("JF", "JO", "T2", "JA");
    const year = get("PY", "Y1", "DA").match(/\b[12][0-9]{3}\b/)?.[0] || "";
    const tags = tagList((fields.get("KW") || []).join(","));
    fields.clear();
    if (!title) {
      discarded++;
      return;
    }
    const valid = !doi || (/^10\.[0-9]{4,9}\/[^\s]{1,191}$/.test(doi) && doi.length <= 200);
    const item: Draft = {
      kind: "paper",
      title: clip(title, 300),
      author: clip(author, 300),
      year,
      doi: valid ? doi : "",
      ...(arxiv?{arxiv}:{}),
      venue: clip(venue, 180),
      tags: tags.slice(0, 18).map((s) => clip(s, 40)),
    };
    if ((arxiv && identifiers.has(canonical(arxiv))) || (item.doi && dois.has(item.doi.toLowerCase())) || titles.has(key(item))) {
      repeated++;
      return;
    }
    if (
      !valid ||
      title !== item.title ||
      author !== item.author ||
      venue !== item.venue ||
      tags.length > 18 ||
      tags.some((s) => s.length > 40)
    )
      shortened++;
    if (arxiv) identifiers.add(canonical(arxiv));
    if (item.doi) dois.add(item.doi.toLowerCase());
    titles.add(key(item));
    rows.push(item);
  }
  let previous = "";
  for (const line of source.replace(/^\ufeff/, "").split(/\r\n?|\n/)) {
    const parts = line.match(/^([A-Z0-9]{2})\s{1,4}-\s?(.*)$/);
    if (!parts) {
      const last = fields.get(previous);
      if (last?.length && /^\s+\S/.test(line)) last[last.length - 1] = (last.at(-1) + " " + risValue(line)).trim();
      continue;
    }
    const [, tag, raw] = parts;
    const field = tag === "A1" ? "AU" : tag;
    if (field === "TY" || field === "ER") {
      finish();
      previous = "";
      continue;
    }
    previous = field;
    if (!/^(TI|T1|CT|DO|AU|JF|JO|T2|JA|PY|Y1|DA|KW|UR)$/.test(field)) continue;
    const value = risValue(raw);
    if (!fields.has(field)) fields.set(field, []);
    fields.get(field)!.push(value);
  }
  finish();
  return { rows, discarded, repeated, shortened };
}

// RFC 5545 sections 3.1, 3.3.11. Fold only between Unicode code points.
const calendarEscape = (s: string) => oneLine(s).replace(/[\\;,]/g, (c) => "\\" + c);
function foldLine(line: string) {
  let block = "",
    bytes = 0;
  for (const c of line) {
    const n = c.codePointAt(0)!;
    const length = n < 128 ? 1 : n < 2048 ? 2 : n < 65536 ? 3 : 4;
    if (bytes + length > 75) {
      block += "\r\n ";
      bytes = 1;
    }
    bytes += length;
    block += c;
  }
  return block;
}
const utcStamp = (at: Date) =>
  at
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");
export function calendarText(rows: Entry[], stamp = new Date()) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Calix//Research//EN", "CALSCALE:GREGORIAN"];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row.day || row.archived || row.kind === "note" || seen.has(row.id)) continue;
    seen.add(row.id);
    // Dates and meeting times follow the same Korean academic calendar as the planner.
    const start = row.at
      ? "DTSTART:" + utcStamp(new Date(row.day + "T" + row.at + ":00+09:00"))
      : "DTSTART;VALUE=DATE:" + row.day.replaceAll("-", "");
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + row.id + "@calix.local",
      "DTSTAMP:" + utcStamp(stamp),
      start,
      "CLASS:PRIVATE",
      "SUMMARY:" + calendarEscape(row.title),
    );
    if (row.kind === "meeting" && row.location) lines.push("LOCATION:" + calendarEscape(row.location));
    if (!row.at) lines.push("TRANSP:TRANSPARENT");
    lines.push("END:VEVENT");
  }
  if (!seen.size) return "";
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
