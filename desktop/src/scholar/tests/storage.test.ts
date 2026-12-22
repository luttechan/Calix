import { expect, it } from "vitest";
import {
  empty,
  exportProject,
  decode,
  readProject,
  capture,
  restore,
  printable,
  updateData,
  type Project,
} from "../model";
import { serialise, readCSV, asCSV } from "../io";
it("retains different versions of research data and shares identical ones", () => {
  const w = empty();
  const docs = [{ body: "원문1".repeat(100000), name: "참여자1" }];
  let p: Project = updateData(w.projects[0], {
    "linguistics.docs": docs,
    "linguistics.ids": ["a"],
    "calculator.test": 12,
  });
  const pin = () => {
    const a = capture(p, "linguistics", "corpus", "빈도", "예시");
    p = { ...p, notes: [a, ...p.notes] };
  };
  pin();
  const first = p.notes[0];
  for (let i = 0; i < 32; i++) {
    p = updateData(p, { "linguistics.page": i });
    pin();
  }
  p = updateData(p, {
    "linguistics.docs": [{ body: "다른 자료", name: "화자 B" }],
  });
  pin();
  pin();
  w.projects = [p];
  const compact = serialise(w);
  expect(compact.length).toBeLessThan(400000);
  const fromDisk = decode(compact);
  const saved = fromDisk.projects[0];
  expect(saved).toEqual(p);
  expect(saved.notes[0].input["linguistics.docs"]).toBe(
    saved.data["linguistics.docs"],
  );
  expect(saved.notes[2].input["linguistics.docs"]).toBe(
    saved.notes[3].input["linguistics.docs"],
  );
  const back = restore(saved, first);
  expect(back.data["linguistics.docs"]).toEqual(docs);
  expect(back.data["calculator.test"]).toBe(12);
  expect(back.id).not.toBe(p.id);
  const imported = readProject(exportProject(saved));
  expect(imported.id).not.toEqual(p.id);
  expect(imported.notes).toEqual(p.notes);
  expect(printable(p)).not.toContain("참여자1");
});
it("refuses forged or cyclic input links and unsafe fields", () => {
  const w = empty(),
    p = w.projects[0];
  p.notes.push(capture(p, "graph", "functions", "test", "0"));
  const obj = JSON.parse(exportProject(p));
  for (const refs of [
    { "graph.data": 1 },
    { "graph.data": -1 },
    { "graph.data": 0 },
    { "calculator.raw": 0 },
  ]) {
    obj.project.notes[0].inputRefs = refs;
    expect(() => readProject(JSON.stringify(obj))).toThrow();
  }
  expect(() => decode('{"__proto__":1}')).toThrow();
  expect(() => decode(JSON.stringify({ ...w, theme: ["system"] }))).toThrow();
  p.data = { bad: Infinity };
  expect(() => serialise(w)).toThrow();
});
it("supports previous unpooled projects and preserves raw unicode and precision", () => {
  const w = empty();
  w.projects[0].data = {
    "statistics.raw": "화자,토큰\r\n1,가\n",
    "graph.x": Math.PI,
  };
  expect(decode(JSON.stringify(w))).toEqual(w);
  const buf = asCSV([
    ["값", "메모"],
    [Math.PI, '문자, "α"\n행'],
    ["-0.2", " +1+2"],
    [null, "=1+1"],
  ]);
  expect(readCSV(buf, ",").slice(1)).toEqual([
    [String(Math.PI), '문자, "α"\n행'],
    ["-0.2", "' +1+2"],
    ["", "'=1+1"],
  ]);
});
