import { describe, it, expect } from "vitest";
import { empty, cite, type Paper } from "./researchData";
import { paperText, readRIS } from "./researchIO";
import { newGroup, movePaper, setPapers, references } from "./manuscripts";

describe("manuscript sources", () => {
  it("keeps reading lists and references independent, removes duplicates and excludes the draft itself", () => {
    const first = newGroup("cite", "main");
    const second = newGroup("cite", "methods");
    const third = newGroup("read", "reading");
    let work = { source: "self", groups: [first, second, third] };
    work = setPapers(work, first, ["one", "one", "self"]);
    work = setPapers(work, second, ["one", "two"]);
    work = setPapers(work, third, ["three"]);
    expect(references(work, "cite")).toEqual(["one", "two"]);
    const updated = movePaper(work, work.groups[2], work.groups[0], "three");
    expect(references(work, "read")).toEqual(["three"]);
    expect(references(updated, "read")).toEqual([]);
    expect(references(updated, "cite")).toEqual(["one", "three", "two"]);
    expect(movePaper(work, work.groups[1], work.groups[0], "missing")).toBe(
      work,
    );
  });
  it("retains the arXiv identifier across citations, BibTeX and RIS import", () => {
    const rec: Paper = {
      ...empty("paper"),
      kind: "paper",
      id: "01",
      title: "Case",
      author: "A; B",
      arxiv: "1706.03762v7",
      venue: "arXiv",
    };
    expect(cite(rec)).toContain("https://arxiv.org/abs/1706.03762v7");
    expect(paperText([rec], "bib")).toContain("eprint = {1706.03762v7}");
    const text = paperText([rec], "ris");
    expect(text).toContain("UR  - https://arxiv.org/abs/1706.03762v7");
    expect(readRIS(text, []).rows[0].arxiv).toBe(rec.arxiv);
  });
});
