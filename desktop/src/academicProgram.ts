import type { Snapshot } from "./types";

export type Program = "undergraduate" | "graduate";
export const programOf = (name: string): Program =>
  name.startsWith("대학원 ") ? "graduate" : "undergraduate";
export const inProgram = (main: string, name: string) => programOf(main) === programOf(name);
export const programTerms = (data: Snapshot) =>
  data.timetableTerms.filter((item) => inProgram(data.mainTerm, item.name));
