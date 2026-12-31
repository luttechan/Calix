import { describe, it, expect } from "vitest";
import { defaults, tokenize, mattr, normal } from "../../linguistics/corpus";
import { agreement, importEntries } from "../../linguistics/annotation";
import { parseConllu, serializeUD, updateUD } from "../../linguistics/conllu";
import { alignGloss, baseGloss, ipaSegments, minimalPairs } from "../../linguistics/gloss";
import { blankGrid, updateSpan, parseGrid, serializeGrid, captions } from "../../linguistics/textgrid";
const ud =
  "# sent_id = 01\n1\t새가\t새\tNOUN\t_\t_\t2\tnsubj\t_\t_\n2\t난다\t날다\tVERB\t_\t_\t0\troot\t_\t_";
const grid = () => updateSpan(blankGrid(10, 2), 0, { a: 2.5, b: 3.5, label: '동일 "화자"' });

describe("언어학, 말뭉치와 주석", () => {
  it("S167 한글 자모와 음절의 일치", () => {
    expect(normal("가", defaults)).toBe("가");
  });
  it("S168 정규화 후 원문 위치", () => {
    const raw = "🥭 A\u0301!";
    const [t] = tokenize(raw, defaults);
    expect(t.v).toBe("á");
    expect(raw.slice(t.from, t.to)).toBe("A\u0301");
  });
  it("S169 단어 내부 아포스트로피와 하이픈", () => {
    expect(
      tokenize("don’t state-of-the-art!", { ...defaults, tokenizer: "words" }).map((t) => t.v),
    ).toEqual(["don’t", "state-of-the-art"]);
  });
  it("S170 확장 자소군의 경계", () => {
    expect(tokenize("👩‍🔬한", { ...defaults, tokenizer: "grapheme" })).toHaveLength(2);
  });
  it("S171 이동평균 어휘 다양도", () => {
    expect(mattr(tokenize("a a b", defaults), 2)).toBe(0.75);
  });
  it("S172 IPA 결합선과 장음", () => {
    expect(ipaSegments("/t͡ʃaː/", false, false)).toEqual(["t͡ʃ", "aː"]);
  });
  it("S173 강세 제외 시 최소대립쌍", () => {
    const r = minimalPairs("pat,pæt\nbat,bæt\npat2,ˈpæt", false, false);
    expect(r.results).toHaveLength(2);
  });
  it("S174 형태소와 주석 경계 불일치", () => {
    expect(alignGloss({ ...baseGloss, seg: "학생-이", gloss: "student" }).errors).toBe(1);
  });
  it("S175 두 주석자의 미분류 항목", () => {
    expect(agreement(importEntries("A,B\nx,x\ny,y\nx,"), "none", "")).toMatchObject({
      n: 2,
      skipped: 1,
      kappa: 1,
    });
  });
  it("S176 모든 주석 결과가 단일 범주", () => {
    expect(agreement(importEntries("A,B\nx,x\nx,x"), "none", "")).toMatchObject({
      agreement: 1,
      kappa: null,
    });
  });
  it("S177 주석 위치의 현지 숫자", () => {
    expect(importEntries("A,B,start,end\nx,x,١,٣")[0]).toMatchObject({ from: 1, to: 3 });
  });
  it("S178 주석 위치에 끝값만 있는 행", () => {
    expect(() => importEntries("A,B,start,end\nx,y,,5")).toThrow();
  });
  it("S179 의존 구조의 주석과 원형 복원", () => {
    const data = parseConllu("\ufeff" + ud.replaceAll("\n", "\r\n"));
    expect(data[0].errors).toEqual([]);
    expect(serializeUD(data)).toBe(ud + "\n\n");
  });
  it("S180 의존 관계의 순환 검출", () => {
    const cycle = ud.replace("0\troot", "1\tobj");
    expect(parseConllu(cycle)[0].errors.length).toBeGreaterThan(0);
  });
  it("S181 잘못된 행에 주석 저장", () => {
    expect(() => updateUD(parseConllu(ud), 0, 100, { 2: "변경" })).toThrow();
  });
  it("S182 TextGrid 인용부호 보존", () => {
    const t = parseGrid(serializeGrid(grid()));
    expect(t.tiers[0].items.some((x) => x.label === '동일 "화자"')).toBe(true);
  });
  it("S183 레이어 내부 겹침 검출", () => {
    expect(() => updateSpan(grid(), 0, { a: 3, b: 4, label: "후속" })).toThrow();
  });
  it("S184 자막의 상대 시각", () => {
    expect(captions(grid(), 0)).toContain("00:00:00,500 --> 00:00:01,500");
  });
  it("S185 자막의 빈 줄로 인한 분할 방지", () => {
    const t = updateSpan(blankGrid(5), 0, { a: 1, b: 2, label: "A\r\n\r\nB" });
    expect(captions(t, 0)).toContain("A\r\nB");
  });
});
