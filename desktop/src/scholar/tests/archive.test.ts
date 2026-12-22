import { expect, it } from "vitest";
import { copies, appendProjects, readArchive, volume } from "../archive";
import { capture, empty, exportProject, workspaceText } from "../model";
import { tableProject, provenance } from "../bridge";
import { limit } from "../io";

const workspace = () => {
  const w = empty(),
    a = w.projects[0];
  a.memo = "원본";
  const b = tableProject(
    a,
    "linguistics",
    "overview",
    "문장 수",
    ["문서", "수"],
    [
      ["가", 2],
      ["나", 7],
    ],
  );
  b.notes.push(capture(b, "statistics", "data", "원자료", "기술통계"));
  return appendProjects(w, { projects: [b], current: b.id });
};
it("round-trips a group into a nonempty workspace with remapped provenance", () => {
  const w = workspace();
  const archive = readArchive("\ufeff" + workspaceText(w));
  const all = copies(archive, new Set(w.projects.map((p) => p.id)));
  const result = appendProjects(w, all);
  expect(result.projects).toHaveLength(4);
  expect(result.current).toBe(result.projects[3].id);
  expect(result.projects[1].id).not.toBe(result.projects[3].id);
  expect(provenance(result.projects[3].data)?.id).toBe(result.projects[2].id);
  expect(provenance(result.projects[3].notes[0].input)?.id).toBe(
    result.projects[2].id,
  );
  expect(provenance(w.projects[1].data)?.id).toBe(w.projects[0].id);
  expect(w.projects[0].memo).toBe("원본");
});
it("keeps references to omitted sources detached even on matching ids", () => {
  const w = workspace(),
    b = w.projects[1];
  for (const text of [workspaceText(w), exportProject(b)]) {
    const archive = readArchive(text);
    const single = copies(archive, new Set([archive.current]));
    expect(single.projects).toHaveLength(1);
    const link = provenance(single.projects[0].data)!;
    expect(link.title).toBe(w.projects[0].title);
    expect(link.id).not.toBe(w.projects[0].id);
    expect(provenance(single.projects[0].notes[0].input)?.id).toBe(link.id);
  }
});
it("refuses invalid selections, unsafe values, collisions and quota overflow before mutation", () => {
  const w = workspace();
  expect(() => appendProjects(w, w)).toThrow();
  expect(() => copies({ ...w, single: false }, new Set())).toThrow();
  expect(() => readArchive("}]")).toThrow(/JSON/);
  expect(() =>
    readArchive(
      workspaceText(w).replace('{"format"', '{"__proto__":{},"format"'),
    ),
  ).toThrow();
  const a = empty();
  a.projects[0].memo = "한".repeat(limit / 3);
  expect(volume(a).danger).toBe(true);
  expect(() => appendProjects(w, a)).toThrow(/24 MiB/);
  expect(w.projects).toHaveLength(2);
});
