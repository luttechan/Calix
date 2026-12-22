import type { Snapshot } from "./types";

export type Program = "undergraduate" | "graduate";
export const programOf = (name: string): Program =>
  name.startsWith("대학원 ") ? "graduate" : "undergraduate";
export const inProgram = (main: string, name: string) => programOf(main) === programOf(name);
// New records may be entered years after a semester ended. Sort a copy only.
export function termOrder(name: string) {
  const m = /^(?:대학원 )?(\d{4})학년도 (1학기|여름 계절학기|2학기|겨울 계절학기)$/.exec(name);
  return m ? Number(m[1])*4+["1학기","여름 계절학기","2학기","겨울 계절학기"].indexOf(m[2]) : 0;
}
export const sortedTerms = (data: Snapshot) =>
  programTerms(data).sort((a,b) => termOrder(b.name)-termOrder(a.name) || a.name.localeCompare(b.name));

export const programTerms = (data: Snapshot) =>
  data.timetableTerms.filter((item) => inProgram(data.mainTerm, item.name));
