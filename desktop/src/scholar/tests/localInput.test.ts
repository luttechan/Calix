import { afterEach, expect, it } from "vitest";
import { acceptLabels, primeWorker, selectLabels, tx } from "../labels";
import { agreement, importEntries } from "../linguistics/annotation";
import { defaults, tokenize, wordBoundaries } from "../linguistics/corpus";
import { scalar, matrix } from "../math/input";
import { columns, dataset } from "../statistics/stats";
import { number } from "../math/numeric";

afterEach(() => selectLabels("ko", {}));

it("loads a worker dictionary once and isolates localized numeric errors", () => {
  const packets: unknown[] = [];
  const d = { "값": "x", "{0} 범위 {1} ~ {2}": "Rango de {0} entre {1} y {2}", "시작": "Inicio" };
  primeWorker({ postMessage: (data: unknown) => { packets.push(data); } });
  expect(packets).toEqual([]);
  selectLabels("es", d);
  primeWorker({ postMessage: (data: unknown) => { packets.push(data); } });
  selectLabels("ko", {});
  expect(acceptLabels({ row: 10 })).toBe(false);
  expect(acceptLabels(packets[0])).toBe(true);
  expect(tx("시작")).toBe("Inicio");
  expect(() => scalar("7", undefined, 0, 5)).toThrow("Rango de x entre 0 y 5");
});

it("uses Eastern Arabic numerals as measurements while keeping category text and IDs", () => {
  const raw = "id,x,y\n٠٣,١٫٥,−٢\n٠٤,4,۰٫۵\n٠٥,NA,5\n٠٦,7,3E−١";
  const d = dataset(raw, true, ",");
  expect(d.src[0]).toEqual(["٠٣", "١٫٥", "−٢"]);
  expect(d.num).toEqual(["id", "x", "y"]);
  const usable = columns(d, d.names, ["id"]);
  expect(usable.str(0)).toEqual(["٠٣","٠٤","٠٦"]);
  expect(usable.series(1)).toEqual([1.5,4,7]);
  expect(usable.series(2)).toEqual([-2,0.5,0.3]);
  expect(usable.excluded).toEqual([4]);
  expect(() => columns(d, ["x"], [], ["missing", "value"])).toThrow("분석할 열");
  const odd = dataset("id,x\n3,2.1\n4,A\n5, . \n6,A",true,",");
  expect(odd.fields[1]).toMatchObject({ missing: 1, nonNumeric: 2, levels: 2, numeric: false });
});

it("reads Arabic and Persian digits without changing stored expressions", () => {
  expect(matrix("١٫٢٥، ٢؛ ۳، ۴")).toEqual([[1.25,2],[3,4]]);
  expect(number("−١٢٫۳")).toBeCloseTo(-12.3, 10);
  expect(scalar("sqrt(٢) × sin(π/٤)")).toBeCloseTo(1, 10);
  expect(() => scalar("2,5")).toThrow();
});

it("preserves original UTF-16 boundaries in all seven added languages", () => {
  for (const [tokenizer, term] of [["ru","текст"],["vi","ngữ"],["es","niño"],["pt-BR","ação"],
    ["de","größer"],["fr","e\u0301cole"],["ar","الدَّرْسُ"]]) {
    expect(wordBoundaries.map(([code]) => code)).toContain(tokenizer);
    const original = "🚀 «" + term + "»";
    const tokens = tokenize(original, { ...defaults, tokenizer });
    expect(tokens).toHaveLength(1);
    expect(original.slice(tokens[0].from,tokens[0].to)).toBe(term);
  }
});

it("matches imported labels but never translates a researcher's text or ID", () => {
  selectLabels("ar", { "주석 A": "الوسم A", "주석 B": "الوسم B", "항목 ID": "معرّف", "원문": "نص" });
  const rows = importEntries("الوسم B\tمعرّف\tالوسم A\tنص\nص\t값\tص\t시작\nع\t2\tع\tظ");
  expect(rows[0]).toMatchObject({ id:"값", context:"시작", right:"ص", left:"ص" });
  expect(agreement(rows, "linear","ص، ع").kappa).toBe(1);
  expect(importEntries("주석 A\t주석 B\t항목 ID\nX\tY\t3")[0].id).toBe("3");
});
