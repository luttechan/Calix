import { afterEach, expect, it } from "vitest";
import { languageOptions, prepareLanguage, setLanguage } from "../../i18n";
import { paperText } from "../../researchIO";
import { empty, type Paper } from "../../researchData";
import { parseCorpusCSV, documentsFromRows, splitCite } from "../linguistics/corpus";
import { minimalPairs } from "../linguistics/gloss";

afterEach(() => setLanguage("ko"));

it.each(languageOptions.map(([locale]) => locale))("reads Aurora's arXiv export in %s independent of the recipient language", async locale => {
  const paper: Paper = { ...empty("paper"), kind: "paper", tags: ["data"], question:"Question",
    title:"a,b", author:"Lee", year:"2026", arxiv:"1412.6980", quote:"=X + Y\nline 2", note:"private"};
  await prepareLanguage(locale);
  setLanguage(locale);
  const csv = paperText([paper], "csv");
  setLanguage("ko");
  const table = parseCorpusCSV(csv);
  expect(table.mapping, csv.slice(0,csv.indexOf("\r\n"))).toMatchObject({group:"2",body:"11",source:"13"});
  const [doc] = documentsFromRows("Aurora.csv", table.rows, table.mapping);
  expect(doc.title).toBe(paper.title);
  expect(doc.source).toBe("Lee, 2026, a,b, arXiv 1412.6980");
  expect(doc.body).toBe(paper.quote);
  expect(table.rows[0][12]).toBe(paper.note);
});

it("recognizes chapter and paragraph numbers while preserving the original", () => {
  for (const loc of ["1장 2문단", "Kapitel 1 Absatz 2","Capítulo 1 Párrafo 2","Chapitre 1 Paragraphe 2",
    "Capítulo 1 Parágrafo 2","Chương 1 Đoạn 2","Глава 1 Абзац 2","الفصل 1 الفقرة 2"]) {
    const tail = "Document, A.docx, " + loc;
    expect(splitCite("Text\n\n" + tail)).toEqual({text:"Text",source:tail,title:"Document, A.docx"});
  }
  expect(splitCite("Text\n\nDocument, 2026").source).toBe("");
});

it("recognizes a persisted IPA sample header in another display language", () => {
  for (const heading of ["Wort,Transkription","Palabra,Transcripción","Mot,Transcription","Palavra,Transcrição","Từ,Phiên âm","Слово,Транскрипция","كلمة,نسخ صوتي"])
    expect(minimalPairs(heading+"\npin,pɪn\nbin,bɪn", false, false).words).toHaveLength(2);
});
