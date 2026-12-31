import { expect, it } from "vitest";
import { empty, type Paper } from "./researchData";
import { paperText, readRIS } from "./researchIO";

const ris = (fields: string) => "TY  - JOUR\r\n" + fields + "\r\nER  - \r\n";
const paper = (author: string): Paper => ({
  ...empty("paper"),
  kind: "paper",
  id: "a",
  title: "연구",
  author,
});

it("RC49 preserves identifiers from multiple RIS links and catches duplicate preprints", () => {
  const text = ris(
    "TI  - 사본\nUR  - https://example.org/test\nUR  - https://doi.org/10.1234/xyz\n" +
      "UR  - https://www.arxiv.org/pdf/2601.01234v2.pdf",
  );
  expect(readRIS(text, []).rows[0]).toMatchObject({ doi: "10.1234/xyz", arxiv: "2601.01234v2" });
  expect(readRIS(text, [{ ...paper("J"), arxiv: "2601.01234v1" }]).repeated).toBe(1);
  expect(readRIS(ris("TI  - X\nUR  - https://example.org/10.1234/xyz"), []).rows[0].doi).toBe("");
});

it("RC50 keeps every primary author in order when AU and A1 are interleaved", () => {
  const text = ris("TI  - 원고\nA1  - Ada\nAU  - Chen\nA1  - Kim\nA2  - Editor");
  expect(readRIS(text, []).rows[0].author).toBe("Ada; Chen; Kim");
  expect(readRIS(ris("TI  - T\nAU  - Lee\nA1  - Lee"), []).rows[0].author).toBe("Lee");
});

it("RC51 does not collapse different papers when a title or author contains a vertical bar", () => {
  const text = ris("TI  - A | B\nAU  - C") + ris("TI  - A\nAU  - B | C") + ris("TI  - A\nAU  - B|C");
  const result = readRIS(text, []);
  expect(result.rows).toHaveLength(2);
  expect(result.repeated).toBe(1);
});

it("RC52 exports separate authors in both bibliography formats, retaining family-name commas", () => {
  const papers = [paper("Lee, Hana；Kelly, Sam; 홍길동, 김가나")];
  const text = paperText(papers, "ris");
  expect(text.split("\r\n").filter((line) => line.startsWith("AU"))).toEqual([
    "AU  - Lee, Hana",
    "AU  - Kelly, Sam",
    "AU  - 홍길동",
    "AU  - 김가나",
  ]);
  expect(paperText(papers, "bib")).toContain("author = {Lee, Hana and Kelly, Sam and 홍길동 and 김가나}");
});

it("RC53 strips unsupported invisible characters on continuation lines before saving", () => {
  const text = ris("TI  - 머신\n      러닝\u200b모형\nAU  - Lee\n      \u2067J\u2069");
  expect(readRIS(text, []).rows[0]).toMatchObject({ title: "머신 러닝 모형", author: "Lee J" });
});
