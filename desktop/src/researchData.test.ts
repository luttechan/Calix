import { describe, expect, it } from "vitest";
import { inProgram, programOf } from "./academicProgram";
import {
  attachmentCandidates,
  cleanFilters,
  matching,
  nextResearchDates,
  papers,
  record,
  relations,
  shortlist,
  studyLink,
  type Entry,
  type FileInfo,
  type Paper,
} from "./researchData";
import { readRIS, paperText, csvCell, calendarText } from "./researchIO";
import { researchMessages } from "./researchMessages";

const row = (id: string, patch: Partial<Entry> = {}): Paper => ({
  ...record({ id, kind: "paper", title: "기억과 인출", ...patch }),
  kind: "paper",
});
it("finds the next four incomplete research dates without including today's items", () => {
  const entries = Array.from({ length: 112 }, (_, i) => row(String(i), {
    day: new Date(Date.UTC(2025, 11, 28 + Math.floor(i / 2))).toISOString().slice(0, 10),
    status: i % 3 ? "done" : "todo",
  }));
  for (const day of ["2025-11-01", ...entries.map(e => e.day), "2027-01-01"]) {
    expect(nextResearchDates(entries, day)).toEqual(entries.filter(e => e.day > day && e.status !== "done").slice(0, 4));
  }
});

const file = (id: string, recentHits = 0, hits = recentHits, last = ""): FileInfo => ({
  id,
  recentHits,
  hits,
  last,
  title: "색인 제목",
  author: "Kim",
  pages: 71,
  keywords: "Learning",
  yearHint: "2024",
  locations: [{ root: "abcd", name: "하위/연구.pdf", size: 18930 }],
});
const library = () => {
  const a = row("a", { tags: ["분산"], project: "p", status: "doing", pinned: true });
  const b = row("b", { archived: true });
  const x = row("x", { title: "직접 등록", author: "한별" });
  const c = file("c", 4, 93, "2026-01-20");
  c.locations.push({ ...c.locations[0], name: "copy.pdf" });
  return papers({
    entries: [a, b, x],
    files: [file("a", 5, 7, "2026-01-19"), file("b", 399), c],
    folders: [],
    job: "",
    graduate: false,
  });
};

describe("Academic programs and research library", () => {
  it("ranks unattached files by exact then partial title and natural numeric order", () => {
    const candidate = (id:string,title:string) => ({...row(id,{title}),file:file(id)});
    const rows = [candidate("a","보고서 10"),candidate("b","관련성 연구 2"),candidate("c","관 련 성 연 구"),
      candidate("d","보고서 2"), {...candidate("e","관련성 연구"),rev:"attached"}, row("f")];
    expect(attachmentCandidates(rows, "관련성 연구").map(p=>p.id)).toEqual(["c","b","d","a"]);
    expect(rows.map(p=>p.id)).toEqual(["a","b","c","d","e","f"]);
  });
  it("preserves undergraduate names without treating graduate terms as the same semester", () => {
    expect(programOf("2026학년도 2학기")).toBe("undergraduate");
    expect(inProgram("2026학년도 2학기", "대학원 2026학년도 2학기")).toBe(false);
    expect(inProgram("대학원 2026학년도 2학기", "대학원 2027학년도 1학기")).toBe(true);
  });
  it("keeps user metadata, hides archives and ranks the last 30 days ahead of lifetime", () => {
    const rows = library();
    expect(rows).toHaveLength(4);
    expect(rows.find((p) => p.id === "a")?.title).toBe("기억과 인출");
    expect(shortlist(rows, "frequent").map((r) => r.id)).toEqual(["a", "c"]);
    expect(shortlist(rows, "recent").map((r) => r.id)).toEqual(["c", "a"]);
    expect(shortlist(rows, "pinned").map((r) => r.id)).toEqual(["a"]);
    expect(matching(rows, { ...cleanFilters, shelf: "duplicates" }, new Map()).map((x) => x.id)).toEqual([
      "c",
    ]);
    expect(matching(rows, { ...cleanFilters, shelf: "missing" }, new Map()).map((x) => x.id)).toEqual(["x"]);
    expect(
      matching(rows, { ...cleanFilters, q: "ㄱㅇㄱ", folder: "abcd", tag: "분산" }, new Map()).map(
        (x) => x.id,
      ),
    ).toEqual(["a"]);
    expect(studyLink(rows[0], record({ kind: "project", title: "심리학" }))).toMatchObject({
      category: "reading",
      subject: "심리학",
    });
  });
  it("distinguishes explicit, shared-author and shared-tag associations", () => {
    const a = row("a", { links: ["c"], author: "이한결, 김지우", tags: ["동기", "과학"] });
    const b = row("b", { author: "김지우; Smith, Ann", tags: ["과학"] });
    const c = row("c");
    const d = row("d", { archived: true, links: ["a"] });
    const e = row("e");
    expect(relations(a, [a, b, c, d, e]).map((r) => [r.item.id, r.manual, r.author, r.shared])).toEqual([
      ["c", true, false, []],
      ["b", false, true, ["과학"]],
    ]);
  });
});

describe("Research file formats", () => {
  it("round-trips RIS and drops duplicates by DOI or normalized title / author / year", () => {
    const p = row("1", {
      doi: "10.5555/text",
      author: "Lee, Jun; 송한나",
      tags: ["학습", "기억"],
      year: "2025",
    });
    const source = paperText([p], "ris");
    const parsed = readRIS(source + "\nTY  - GEN\nTI  - 번역\nDO  - https://doi.org/10.5555/TEXT\nER  -", []);
    expect(parsed.repeated).toBe(1);
    expect(parsed.rows[0]).toMatchObject({
      title: p.title,
      author: p.author,
      tags: p.tags,
      doi: p.doi,
      year: p.year,
    });
    expect(readRIS(source, [{ ...p, doi: "" }]).repeated).toBe(1);
    expect(readRIS("TY  - GEN\nAU  - No title\nER  -", []).discarded).toBe(1);
  });
  it("escapes markup and leading spreadsheet formulas without changing ordinary Korean text", () => {
    expect(csvCell("=1+1")).toBe('"\'=1+1"');
    expect(csvCell("   +1")).toBe('"\'   +1"');
    expect(csvCell("가,나")).toBe('"가,나"');
    expect(csvCell('한"글')).toBe('"한""글"');
    expect(paperText([row("42", { title: "Q&A {50%}" })], "bib")).toContain("Q\\&A \\{50\\%\\}");
  });
  it("exports folded iCalendar text in KST, without notes, people or hidden records", () => {
    const day = "2026-08-01";
    const meeting = record({
      kind: "meeting",
      id: "a",
      title: "회의; " + "한글🌱".repeat(25),
      location: "교실, A\\B",
      people: "김연구",
      at: "01:30",
      note: "연구실 비공개",
      day,
    });
    const result = calendarText(
      [
        meeting,
        meeting,
        { ...meeting, id: "b", archived: true },
        row("c", { day }),
        { ...meeting, id: "d", kind: "note" },
        row("e"),
      ],
      new Date("2026-01-02T10:11:12Z"),
    );
    expect(result.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(result).toContain("DTSTART:20260731T163000Z");
    expect(result).toContain("DTSTART;VALUE=DATE:20260801");
    expect(result).toContain("DTSTAMP:20260102T101112Z");
    expect(result).toContain("LOCATION:교실\\, A\\\\B");
    expect(result.replaceAll("\r\n ", "")).toContain("SUMMARY:회의\\; " + "한글🌱".repeat(25));
    expect(result).not.toMatch(/김연구|비공개|�/);
    expect(result.split("\r\n").every((s) => new TextEncoder().encode(s).length <= 75)).toBe(true);
  });
  it("preserves the field placeholders in all supported languages", () => {
    const tokens = (k: string) => [...k.matchAll(/\{\d+\}/g)].map((r) => r[0]).sort();
    for (const [key, values] of Object.entries(researchMessages)) {
      expect(values).toHaveLength(4);
      for (const translated of values) {
        expect(translated.trim()).not.toBe("");
        expect(tokens(translated)).toEqual(tokens(key));
      }
    }
  });
});
