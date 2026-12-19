import { test, expect, describe } from "vitest";
import {
  draft,
  parseTree,
  treeLayout,
  serialize,
  forest,
  changeTree,
} from "../linguistics/trees";
import {
  parseConllu,
  serializeUD,
  example,
  updateUD,
  dependencySummary,
} from "../linguistics/conllu";
describe("구 구조", () => {
  test.each(["I study languages.", "학생이 책을 읽었다.", "私は本を読んだ。"])(
    "초안 왕복 %s",
    (s) => {
      const t = parseTree(draft(s)),
        l = treeLayout(t);
      expect(l.nodes.length).toBeGreaterThan(2);
      expect(serialize(parseTree(serialize(t)))).toEqual(serialize(t));
      expect(
        l.nodes.every((n) => n.x >= n.w / 2 && n.x + n.w / 2 <= l.width),
      ).toBe(true);
    },
  );
  test("괄호, 띄어쓰기, TeX 기호", () => {
    const t = parseTree('(S (N "A (cat)") (N &))');
    expect(t.children[0].word).toBe("A (cat)");
    expect(serialize(changeTree(t, [1], "N", "B"))).toContain("(N B)");
    expect(forest(t)).toContain("\\&");
    expect(() => parseTree("(S (N abc)")).toThrow();
    expect(() => parseTree("(S )")).toThrow();
  });
});
describe("UD", () => {
  test("정상 입력 유지", () => {
    const input = parseConllu(example);
    expect(input.map((q) => q.errors)).toEqual([[], []]);
    expect(serializeUD(input)).toBe(example);
    expect(dependencySummary(input).n).toBe(4);
    expect(dependencySummary(input).distance).toBe(1.25);
    const out = updateUD(input, 0, 1 + 1, { 3: "PROPN" });
    expect(parseConllu(out)[0].words[0].pos).toBe("PROPN");
  });
  test("다단어 토큰, 소수 ID와 주석을 유지", () => {
    const s =
      "# sent_id = A\n1-2\tcan't\t_\t_\t_\t_\t_\t_\t_\t_\n1\tca\tcan\tAUX\t_\t_\t3\taux\t3:aux\t_\n2\tn't\tnot\tPART\t_\t_\t3\tadvmod\t3:advmod\t_\n2.1\tI\tI\tPRON\t_\t_\t_\t_\t3:nsubj\t_\n3\tgo\tgo\tVERB\t_\t_\t0\troot\t0:root\t_\n\n";
    const list = parseConllu(s);
    expect(list[0].errors).toEqual([]);
    expect(list[0].tokens).toBe(3);
    expect(serializeUD(list)).toBe(s);
  });
  test("루트, 순환, 지배소 검사", () => {
    const changed = example
      .replace("2\tnsubj", "3\tnsubj")
      .replace("2\tobj", "1\tobj");
    expect(parseConllu(changed)[0].errors.join("")).toContain("순환");
    expect(
      parseConllu(example.replace("2\tnsubj", "9\tnsubj"))[0].errors.join(""),
    ).toContain("문장 밖");
    expect(
      parseConllu(example.replace("0\troot", "1\tdep"))[0].errors.join(""),
    ).toContain("루트");
    expect(dependencySummary(parseConllu(changed)).skipped).toBe(1);
  });
});
