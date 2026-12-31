import { describe, it, expect } from "vitest";
import {
  empty,
  make,
  capture,
  restore,
  workspaceText,
  decode,
  exportProject,
  readProject,
  printable,
} from "../../model";
import { copies, readArchive, appendProjects } from "../../archive";
import { readCSV, asCSV, serialise } from "../../io";

describe("연구 기록, 프로젝트와 파일 호환", () => {
  it("S186 탭 구분 파일의 여러 줄 셀", () => {
    expect(readCSV('A\tB\r\n1\t"가\t나\r\n다"')).toEqual([
      ["A", "B"],
      ["1", "가\t나\r\n다"],
    ]);
  });
  it("S187 숫자 문자열과 수식 구분", () => {
    expect(
      readCSV(
        asCSV([
          ["n", "s"],
          ["-1.2e-3", "=2+2"],
        ]),
      )[1],
    ).toEqual(["-1.2e-3", "'=2+2"]);
  });
  it("S188 머리글이 중간에 끊긴 파일", () => {
    expect(() => readCSV('a,b\nx,"삼')).toThrow();
  });
  it("S189 CSV 행 수 제한", () => {
    expect(() => readCSV("a,b\n1,2\n3,4", ",", 2)).toThrow();
  });
  it("S190 파일 시작 표시가 있는 저장본", () => {
    const w = empty();
    expect(decode("\ufeff" + workspaceText(w)).current).toEqual(w.current);
  });
  it("S191 현재 프로젝트 참조 무결성", () => {
    expect(() => serialise({ ...empty(), current: "absent" })).toThrow();
  });
  it("S192 한 저장본 안의 중복 프로젝트", () => {
    const w = empty();
    expect(() => workspaceText({ ...w, projects: [w.projects[0], w.projects[0]] })).toThrow();
  });
  it("S193 프로젝트에 기록 ID가 겹치는 경우", () => {
    const p = make();
    const n = capture(p, "graph", "cartesian", "선", "1");
    expect(() => exportProject({ ...p, notes: [n, n] })).toThrow();
  });
  it("S194 메모와 주석의 한글 보존", () => {
    const p = { ...make(), memo: "열역학\nΔQ = 0 🌡️" };
    const r = readProject(exportProject(p));
    expect(r.memo).toBe(p.memo);
    expect(r.id).not.toBe(p.id);
  });
  it("S195 기록 복원 시 다른 도구의 설정 보존", () => {
    const p = make();
    p.data = { "physics.mass": 1, "statistics.y": [5] };
    const n = capture(p, "physics", "flight", "발사", "");
    const q = restore({ ...p, data: { "physics.mass": 3, "statistics.y": [9] } }, n);
    expect(q.data).toEqual({ "physics.mass": 1, "statistics.y": [9] });
    expect(q.id).not.toBe(p.id);
  });
  it("S196 공학계산기 기록 속 함수 고정", () => {
    const p = make();
    p.data = {
      "calculator.raw": "int(f(x)-g(x),0,1)",
      "mathematics.calcRaw": "x^2",
      "mathematics.operator": { g: "x", expr: "f(x)" },
    };
    const n = capture(p, "calculator", "standard", "함수", "");
    const q = restore({ ...p, data: { ...p.data, "mathematics.calcRaw": "0" } }, n);
    expect(q.data["calculator.functionSnapshot"]).toMatchObject({ f: "x^2", g: "x" });
  });
  it("S197 분석 자료 중복 저장 방지", () => {
    const p = make();
    p.data = { "linguistics.raw": "글".repeat(4000) };
    p.notes = [1, 2].map((i) => capture(p, "linguistics", "corpus", String(i), ""));
    const s = exportProject(p);
    expect(s.split("글".repeat(4000))).toHaveLength(2);
    expect(readProject(s).notes[1].input).toEqual(p.data);
  });
  it("S198 백업 일부만 복구", () => {
    const w = empty(),
      p = w.projects[0];
    p.data = { "statistics.source": { id: "old" } };
    const a = copies(readArchive(workspaceText(w)), new Set([p.id]));
    expect(a.projects[0].data["statistics.source"]).not.toEqual({ id: "old" });
    expect(appendProjects(w, a).projects).toHaveLength(2);
  });
  it("S199 해제된 도구가 있는 백업 병합", () => {
    const w = empty(),
      p = make("말뭉치", "linguistics");
    const q = appendProjects({ ...w, enabled: ["graph"] }, { projects: [p], current: p.id });
    expect(q.enabled).toContain("linguistics");
    expect(q.projects[0]).toBe(w.projects[0]);
  });
  it("S200 기록을 마크다운으로 내보내기", () => {
    const md = printable({ ...make(), memo: "<x> [원본]" });
    expect(md).toContain("\\<x\\> \\[원본\\]");
  });
});
