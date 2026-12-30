import { scholarLocale, tx } from "./labels";
import {
  bag,
  decode,
  human,
  readProject,
  stamp,
  uid,
  workspaceText,
  type Bag,
  type Project,
  type Workspace,
} from "./model";
import { limit, serialise } from "./io";

export type Archive = { projects: Project[]; current: string; single: boolean };
export function readArchive(text: string): Archive {
  const clean = text.replace(/^\ufeff/, "");
  let x: unknown;
  try {
    x = JSON.parse(clean);
  } catch {
    throw Error(tx("JSON 파일이 손상되었거나 끝까지 저장되지 않았습니다."));
  }
  if (!bag(x) || x.format !== "calix.scholar.v1") {
    const project = readProject(clean);
    return { projects: [project], current: project.id, single: true };
  }
  const { projects, current } = decode(clean);
  return { projects, current, single: false };
}

// A backup never overwrites an existing project. Only keep references
// between projects actually imported together. Never silently redirect
// a source link to a local project with a matching ID.
export function copies(source: Archive, chosen: Set<string>) {
  const incoming = source.projects.filter((p) => chosen.has(p.id));
  if (!incoming.length) throw Error(tx("추가할 프로젝트를 선택하세요."));
  const ids = new Map(incoming.map((p) => [p.id, uid()]));
  const external = new Map<string, string>();
  const remap = (data: Bag) => {
    const link = data["statistics.source"];
    if (!bag(link) || typeof link.id !== "string") return data;
    const id = ids.get(link.id) ?? external.get(link.id) ?? uid();
    if (!ids.has(link.id)) external.set(link.id, id);
    return { ...data, "statistics.source": { ...link, id } };
  };
  const projects = incoming.map((p) => ({
    ...p,
    id: ids.get(p.id)!,
    data: remap(p.data),
    notes: p.notes.map((n) => ({ ...n, input: remap(n.input) })),
  }));
  return { projects, current: ids.get(source.current) ?? projects[0].id };
}
export function appendProjects(
  w: Workspace,
  next: Pick<Archive, "current" | "projects">,
) {
  const all = new Set(w.projects.map((p) => p.id));
  for (const p of next.projects) {
    if (all.has(p.id)) throw Error(tx("같은 프로젝트가 이미 열려 있습니다."));
    all.add(p.id);
  }
  const active = next.projects.find((p) => p.id === next.current);
  if (!active) throw Error(tx("열 프로젝트를 찾을 수 없습니다."));
  const updated = {
    ...w,
    current: next.current,
    projects: [...w.projects, ...next.projects],
    enabled: w.enabled.includes(active.tool)
      ? w.enabled
      : [...w.enabled, active.tool],
  };
  // Check the entire result before insertion, including Unicode bytes.
  serialise(updated);
  return updated;
}
export function volume(w: Workspace) {
  try {
    const bytes = new Blob([workspaceText(w)]).size;
    return {
      ratio: bytes / limit,
      label:
        bytes < 1048576
          ? Math.ceil(bytes / 1024).toLocaleString(scholarLocale()) + " KiB"
          : (bytes / 1048576).toFixed(2) + " MiB",
      danger: bytes > limit * 0.8,
    };
  } catch (e) {
    return { label: human(e), danger: true, ratio: 1 };
  }
}
export const datedName = () => `Scholar-${stamp().slice(0, 10)}`;
