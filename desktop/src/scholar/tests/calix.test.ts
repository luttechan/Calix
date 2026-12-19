import { expect, it } from "vitest";
import {
  parseCorpusCSV,
  documentsFromRows,
  splitCite,
} from "../linguistics/corpus";
import { vocabularyTable } from "../linguistics/calix-data";
import { asCSV } from "../io";
const words =
  "\uFEFF#separator:tab\r\n#html:true\r\n" +
  "&#35;A&amp;B\t뜻이 두<br>줄<br><br>Line one &amp; two<br>가&#9;나<br><small>문서 &lt;B&gt; — p. 3</small><br><br>둘째 &lt;script&gt;<br><small>문서 B — pp. 4–5</small>\r\n" +
  "test\tmeaning, no example\n";
it("imports attributed examples in Interpreter HTML TSV as text", () => {
  const t = parseCorpusCSV(words);
  expect(t.detail).toContain("1개 제외");
  const docs = documentsFromRows("study.tsv", t.rows, t.mapping);
  expect(docs).toHaveLength(2);
  expect(docs[0].body).toBe("Line one & two\n가\t나");
  expect(docs[0].group).toBe("#A&B");
  expect(docs[1].body).toBe("둘째 <script>");
  expect(docs[1].source).toBe("문서 B — pp. 4–5");
  expect(t.rows[0][5]).toBe("뜻이 두\n줄");
  expect(() =>
    vocabularyTable(words.replace("&lt;script&gt;", "<mark>")),
  ).toThrow();
  expect(splitCite("다시 읽기\n\n자료.pdf, pp. 3–6").source).toBe(
    "자료.pdf, pp. 3–6",
  );
});
it("inherits the Aurora library citation and leaves notes separate", () => {
  const file = asCSV([
    [
      "논문",
      "저자",
      "발행 연도",
      "학술지",
      "DOI",
      "태그",
      "연구 질문",
      "연구 방법",
      "주요 결과",
      "한계",
      "인용 구절",
      "메모",
    ],
    [
      "A, B",
      "Kim",
      "2026",
      "저널",
      "10.demo/1",
      "",
      "",
      "",
      "",
      "",
      "=기호를 포함한 인용\n둘째 줄",
      "메모",
    ],
    ["C", "Lee", "2026", "저널", "", "", "", "", "", "", "", "개인 메모"],
  ]);
  const t = parseCorpusCSV(file);
  const docs = documentsFromRows("Aurora.csv", t.rows, t.mapping);
  expect(docs).toHaveLength(1);
  expect(docs[0]).toMatchObject({
    title: "A, B",
    group: "2026",
    source: "Kim, 2026, A, B, 저널, DOI 10.demo/1",
    body: "=기호를 포함한 인용\n둘째 줄",
  });
  expect(
    documentsFromRows("x", t.rows, { ...t.mapping, body: "11" }),
  ).toHaveLength(2);
});
it("keeps generic column mapping when reading unrelated exports", () => {
  const t = parseCorpusCSV("title\tbody\tsource\nNote\tA\tPaper");
  expect(t.detail).toBe("");
  expect(t.mapping).toMatchObject({ body: "1", source: "2" });
});
