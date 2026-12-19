import { expect, it } from "vitest";
import { defaultVoice, analyse } from "../linguistics/acoustics";
import {
  prepareSegments,
  measureIntervals,
  intervalRows,
  intervalHead,
} from "../linguistics/intervals";
import { parseConllu, example } from "../linguistics/conllu";
import { queryEdges, allRelations } from "../linguistics/query";
import { parseQuantities, evaluateQuantity } from "../calculator/dimensions";
import { type Tier } from "../linguistics/textgrid";
const top: Tier = {
  name: "word",
  point: false,
  items: [
    { a: 5, b: 5.4, label: "A" },
    { a: 5.4, b: 6, label: "B" },
  ],
};
const phones: Tier = {
  name: "phone",
  point: false,
  items: [
    { a: 5, b: 5.2, label: "ɑ" },
    { a: 5.2, b: 5.3, label: "" },
    { a: 5.3, b: 5.5, label: "ɑ" },
    { a: 5.6, b: 5.9, label: "s" },
    { a: 5.9, b: 5.918, label: "t" },
  ],
};
const wav = Float32Array.from({ length: 16000 }, (_, i) =>
  i >= 9600 && i < 14400 ? 0 : 0.6 * Math.sin((2 * Math.PI * i * 216) / 16000),
);
it("aligns non-zero TextGrid origin, midpoint boundary and silent intervals", () => {
  const intervals = prepareSegments(phones, top, 16000, 5, 16000, "", 1, 1000);
  expect(intervals.map((r) => r.context)).toEqual(["A", "B", "B", "B"]);
  const v = measureIntervals(intervals, wav, 16000, defaultVoice);
  expect(v[1].first).toBe(4800);
  expect(v[1].last).toBe(8000);
  expect(v[0].f0).toBeCloseTo(216, 1);
  expect(v[2].rms).toBeNull();
  expect(v[2].f0).toBeNull();
  expect(v[3].status).toContain("짧습니다");
  expect(v[3].rms).not.toBeNull();
  expect(
    intervalRows(v).every((row) => row.length === intervalHead.length),
  ).toBe(true);
  expect(prepareSegments(phones, top, 16000, 5, 16000, "ɑ", 2, 1)[0].i).toBe(2);
});
it("matches single interval analysis and fails invalid batch settings", () => {
  const trial = prepareSegments(phones, top, 16000, 5, 16000, "ɑ", 1, 1);
  const sub = wav.slice(0, 3200);
  const a = analyse(sub, 16000, defaultVoice),
    b = analyse(sub, 16000, defaultVoice, 0, false);
  expect(a.points).toEqual(b.points);
  expect(a.image.length).toBeGreaterThan(0);
  expect(b.image.length).toBe(0);
  expect(measureIntervals(trial, wav, 16000, defaultVoice)[0].rms).toEqual(
    a.rms,
  );
  expect(() =>
    measureIntervals(trial, wav, 16000, {
      ...defaultVoice,
      max: 80,
      floor: 135,
    }),
  ).toThrow("F0");
  expect(() =>
    prepareSegments(phones, top, 16000, 5, 16000, "", 21, 1),
  ).toThrow();
  expect(() =>
    prepareSegments({ ...phones, point: true }, top, 16000, 5, 16000, "", 1, 1),
  ).toThrow();
});
it("keeps relation counts separate from token order and skips invalid graphs", () => {
  const corpus = parseConllu(example);
  const search = (r: Partial<typeof allRelations>, skip = true) =>
    queryEdges(corpus, { ...allRelations, ...r }, skip);
  expect(search({ rel: "obj|nsubj" }).table.length).toBe(4);
  expect(
    search({ head: "read", word: "BOOK", feature: "Number=Plur", dir: "right" })
      .table[0][2],
  ).toBe("books");
  expect(search({ dir: "left", headpos: "VERB", min: "2" }).table[0][2]).toBe(
    "새가",
  );
  expect(search({ feature: "Number=Plur|Case=Nom" }).count).toBe(0);
  expect(search({}, false).table.length - search({}).table.length).toBe(2);
  expect(() => search({ min: "3", max: "2" })).toThrow();
  corpus[0].errors.push("invalid graph");
  expect(search({}).count).toBe(1);
});
it("converts a given standard uncertainty with the variable's own unit", () => {
  const vars = parseQuantities("m=350±1.2 g\nv=36+/-0.1 km/h");
  expect(vars[0].u).toBeCloseTo(0.0012, 12);
  expect(vars[1].u).toBeCloseTo(1 / 36, 12);
  expect(evaluateQuantity("m*v^2/2", vars, "J").value).toBeCloseTo(17.5, 10);
  expect(() => parseQuantities("z = 100 ± -3 s")).toThrow();
});
