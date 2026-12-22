import { t } from "./i18n";
import type { Manuscript, RefGroup } from "./researchData";

export const roles = ["cite", "read"] as const;
export type Role = (typeof roles)[number];
export const roleName = (role: Role) =>
  t(role === "cite" ? "참고문헌" : "검토 중");
export const newGroup = (role: Role, name: string): RefGroup => ({
  id: crypto.randomUUID().replaceAll("-", ""),
  name,
  role,
  papers: [],
});
export const freshWork = (): Manuscript => ({
  source: "",
  groups: roles.map((role) => newGroup(role, t("기본 분류"))),
});

export const references = (work: Manuscript, role?: Role) =>
  Array.from(
    new Set(
      work.groups
        .filter((g) => !role || g.role === role)
        .flatMap((g) => g.papers),
    ),
  );

export function setPapers(work: Manuscript, group: RefGroup, items: string[]) {
  return {
    ...work,
    groups: work.groups.map((g) =>
      g.id === group.id
        ? {
            ...g,
            papers: Array.from(
              new Set(items.filter((id) => id !== work.source)),
            ),
          }
        : g,
    ),
  };
}

export function movePaper(
  work: Manuscript,
  from: RefGroup,
  to: RefGroup,
  key: string,
) {
  if (from.id === to.id || !from.papers.includes(key) || work.source === key)
    return work;
  return setPapers(
    setPapers(
      work,
      from,
      from.papers.filter((id) => id !== key),
    ),
    to,
    [...to.papers, key],
  );
}
