import { test, expect, describe } from "vitest";
import {
  defaults as d,
  examples,
  indexCorpus,
  study,
  splitCite,
  tokenize,
  mattr,
  ll,
  parseCorpusCSV,
  documentsFromRows,
} from "../linguistics/corpus";
import { importEntries, agreement } from "../linguistics/annotation";
import { readCSV, asCSV } from "../io";
const doc = (body: string, id = "1", group = "A") => ({
  ...examples[0],
  id,
  group,
  body,
});
const basic = [doc("b a c b\na b a")];
describe("말뭉치 분석", () => {
  test("Interpreter 인용의 줄과 쪽 범위", () => {
    expect(splitCite("한글 문장.\r\n\r\nfile, one.pdf, pp. 13–15")).toEqual({
      text: "한글 문장.",
      source: "file, one.pdf, pp. 13–15",
      title: "file, one.pdf",
    });
    expect(splitCite("text\n\npage, 133").source).toBe("");
  });
  test("정규화 전의 UTF-16 좌표 유지", () => {
    const body = "🥕 a\r\n《가》 같이 가자.";
    const d2 = study(indexCorpus([doc(body)], d), "kwic", { ...d, term: "가" });
    const row = d2.rows[0];
    expect(row[1]).toBe("가");
    expect(row[4]).toBe(2);
    expect(body.slice(+row[7]!, +row[8]!)).toBe(row[1]);
  });
  test("토큰 경계와 MATTR", () => {
    expect(mattr(tokenize("a b b a", d), 2)).toBeCloseTo(5 / 6, 10);
    expect(mattr(tokenize("a", d), 2)).toBeUndefined();
    const z = indexCorpus(basic, d);
    expect(study(z, "ngram", { ...d, term: "" }).metrics[0][1]).toBe(5);
    expect(study(z, "kwic", { ...d, term: "b a" }).total).toBe(2);
    expect(study(z, "kwic", { ...d, term: "c b a" }).total).toBe(0);
  });
  test("방향성 연어의 주변합과 점수", () => {
    const z = indexCorpus(basic, d);
    const r = study(z, "collocation", {
      ...d,
      left: "0",
      right: "1",
      term: "a",
      sort: "count",
    });
    expect(r.metrics.map((x) => x[1])).toEqual([3, 2, 5]);
    const b = r.rows.find((x) => x[0] === "b")!;
    expect(b.slice(0, 4)).toEqual(["b", 1, 0, 1]);
    expect(b[4]).toBeCloseTo(13, 10);
    expect(b[5]).toBeCloseTo(Math.log2(5 / 4), 10);
  });
  test("집단 비교", () => {
    expect(ll(10, 10, 100, 100)).toBeCloseTo(0);
    expect(ll(5, 0, 100, 100)).toBeCloseTo(10 * Math.log(2));
    const z = indexCorpus(
      [doc("a a b a", "1", "A"), doc("b b c b", "2", "B")],
      d,
    );
    const r = study(z, "keyword", d);
    expect(r.rows.find((e) => e[0] === "a")?.[5]).toBeCloseTo(Math.log2(6));
  });
  test("표 가져오기, 따옴표와 줄바꿈", () => {
    const a = parseCorpusCSV('text,group,id\n"a,b\nc",A,S1');
    expect(documentsFromRows("a.csv", a.rows, a.mapping)[0].body).toBe(
      "a,b\nc",
    );
    expect(
      readCSV(
        asCSV([
          ["a,b", "1\n2", "🦊"],
          ["=1+1", "a\tb", '"봄"'],
        ]),
      )[1],
    ).toEqual(["'=1+1", "a\tb", '"봄"']);
  });
});
describe("교차 주석", () => {
  const list = importEntries("id,A,B\n1,a,a\n2,a,b\n3,b,b\n4,b,b\n5,a,");
  test("빈 쌍 제외", () => {
    const v = agreement(list, "none", "");
    expect(v.kappa).toBe(0.5);
    expect(v.skipped).toBe(1);
    expect(v.mat).toEqual([
      [1, 1],
      [0, 2],
    ]);
  });
  test("동일 범주뿐일 때 κ 미정", () =>
    expect(agreement([list[0]], "none", "").kappa).toBe(null));
  test("순서척도 범주 검증", () => {
    expect(() => agreement(list, "linear", "a")).toThrow();
    expect(agreement(list, "squared", "a,b").kappa).toBe(0.5);
  });
});
