import { tx } from "./labels";
import { isScientific, notebook } from "./math/notebook";
export const names = [
  "graph",
  "calculator",
  "mathematics",
  "statistics",
  "physics",
  "engineering",
  "linguistics",
] as const;
export type Id = (typeof names)[number];
export type Bag = Record<string, unknown>;
export interface Note {
  id: string;
  at: string;
  tool: Id;
  tab: string;
  title: string;
  summary: string;
  input: Bag;
  memo: string;
}
export interface Project {
  id: string;
  title: string;
  created: string;
  updated: string;
  tool: Id;
  tabs: Record<string, string>;
  data: Bag;
  notes: Note[];
  memo: string;
}
export type Theme = "light" | "dark" | "system";
export interface Workspace {
  format: "calix.scholar.v1";
  enabled: Id[];
  theme: Theme;
  current: string;
  projects: Project[];
}
export const uid = () => crypto.randomUUID();
export const stamp = () => new Date().toISOString();
export function make(title = tx("첫 연구 노트"), tool: Id = "graph"): Project {
  return {
    id: uid(),
    title,
    tool,
    created: stamp(),
    updated: stamp(),
    tabs: {},
    data: {},
    notes: [],
    memo: "",
  };
}
export function empty(): Workspace {
  const first = make();
  return {
    format: "calix.scholar.v1",
    enabled: [...names],
    theme: "light",
    current: first.id,
    projects: [first],
  };
}
export function human(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}
export function bag(v: unknown): v is Bag {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
export const isID = (s: unknown): s is Id =>
  typeof s === "string" && names.some((n) => n === s);
function safeGraph(x: unknown, depth = 0): boolean {
  if (depth > 14) return false;
  if (
    x === null ||
    typeof x === "string" ||
    typeof x === "boolean" ||
    (typeof x === "number" && Number.isFinite(x))
  )
    return true;
  if (Array.isArray(x))
    return x.length <= 100000 && x.every((v) => safeGraph(v, depth + 1));
  return (
    bag(x) &&
    Object.entries(x).every(
      ([k, v]) =>
        !["constructor", "prototype", "__proto__"].includes(k) &&
        k.length <= 160 &&
        safeGraph(v, depth + 1),
    )
  );
}
const key = (v: unknown) =>
  typeof v === "string" && /^[a-zA-Z0-9._-]{1,100}$/.test(v);
const date = (v: unknown) =>
  typeof v === "string" && Number.isFinite(Date.parse(v));
function project(x: unknown): x is Project {
  return (
    bag(x) &&
    key(x.id) &&
    typeof x.title === "string" &&
    !!x.title.trim() &&
    x.title.length <= 120 &&
    isID(x.tool) &&
    date(x.updated) &&
    date(x.created) &&
    typeof x.memo === "string" &&
    bag(x.tabs) &&
    Object.values(x.tabs).every(key) &&
    bag(x.data) &&
    Array.isArray(x.notes) &&
    x.notes.length <= 1000 &&
    x.notes.every(
      (n) =>
        bag(n) &&
        key(n.id) &&
        date(n.at) &&
        key(n.tab) &&
        isID(n.tool) &&
        typeof n.title === "string" &&
        typeof n.memo === "string" &&
        typeof n.summary === "string" &&
        bag(n.input),
    )
  );
}
function validWorkspace(x: unknown): x is Workspace {
  return !(
    !safeGraph(x) ||
    !bag(x) ||
    x.format !== "calix.scholar.v1" ||
    !Array.isArray(x.enabled) ||
    !x.enabled.length ||
    !x.enabled.every(isID) ||
    new Set(x.enabled).size !== x.enabled.length ||
    typeof x.theme !== "string" ||
    !["dark", "light", "system"].includes(x.theme) ||
    !Array.isArray(x.projects) ||
    !x.projects.every(project) ||
    new Set(x.projects.map((p) => p.id)).size !== x.projects.length ||
    !x.projects.some((p) => p.id === x.current)
  );
}
export function decode(s: string): Workspace {
  const x: unknown = JSON.parse(s.replace(/^\ufeff/, ""));
  if (!validWorkspace(x)) throw Error(tx("저장 형식이나 버전이 다릅니다."));
  return { ...x, projects: x.projects.map(unpack) };
}
export function readProject(s: string): Project {
  const x: unknown = JSON.parse(s.replace(/^\ufeff/, ""));
  if (
    !bag(x) ||
    x.kind !== "calix.scholar.project/1" ||
    !safeGraph(x) ||
    !project(x.project)
  )
    throw Error(tx("Scholar 프로젝트 파일을 선택하세요."));
  return { ...unpack(x.project), id: uid(), updated: stamp() };
}
// Each captured input is immutable. Reuse unchanged datasets within the same
// project. References can only point to the same field in an earlier entry.
export function pack(p: Project) {
  checkNoteIds(p);
  const seen = new Map<string, Map<unknown, number>>();
  const encode = (data: Bag, i: number) => {
    const own: Bag = {},
      refs: Record<string, number> = {};
    for (const [k, v] of Object.entries(data)) {
      if (
        !v ||
        (typeof v !== "object" && (typeof v !== "string" || v.length < 512))
      ) {
        own[k] = v;
        continue;
      }
      let fields = seen.get(k);
      if (!fields) {
        fields = new Map();
        seen.set(k, fields);
      }
      const source = fields.get(v);
      if (source === undefined) {
        fields.set(v, i);
        own[k] = v;
      } else refs[k] = source;
    }
    return { own, refs };
  };
  encode(p.data, 0);
  return {
    ...p,
    notes: p.notes.map((n, i) => {
      const { own, refs } = encode(n.input, i + 1);
      return {
        ...n,
        input: own,
        ...(Object.keys(refs).length ? { inputRefs: refs } : {}),
      };
    }),
  };
}
function checkNoteIds(p: Project) {
  if (new Set(p.notes.map((n) => n.id)).size !== p.notes.length)
    throw Error(tx("기록 식별자가 중복되었습니다."));
}
function unpack(p: Project) {
  checkNoteIds(p);
  const inputs = [p.data];
  const notes = p.notes.map((n) => {
    const { inputRefs, ...note } = n as Note & { inputRefs?: unknown };
    if (inputRefs !== undefined) {
      if (!bag(inputRefs)) throw Error(tx("기록의 입력 자료가 올바르지 않습니다."));
      for (const [field, i] of Object.entries(inputRefs)) {
        if (
          !field.startsWith(note.tool + ".") ||
          typeof i !== "number" ||
          !Number.isSafeInteger(i) ||
          i < 0 ||
          i >= inputs.length ||
          Object.hasOwn(note.input, field) ||
          !Object.hasOwn(inputs[i], field)
        )
          throw Error(tx("기록의 원본 자료를 찾을 수 없습니다."));
        note.input[field] = inputs[i][field];
      }
    }
    inputs.push(note.input);
    return note;
  });
  return { ...p, notes };
}
export function exportProject(p: Project) {
  const data = pack(p);
  if (!safeGraph(data) || !project(data)) throw Error(tx("저장 형식이나 버전이 다릅니다."));
  return JSON.stringify({ kind: "calix.scholar.project/1", project: data });
}
export function compatible(shape: unknown, input: unknown): boolean {
  if (Array.isArray(shape))
    return (
      Array.isArray(input) &&
      (!shape.length || input.every((p) => compatible(shape[0], p)))
    );
  if (bag(shape))
    return (
      bag(input) &&
      Object.keys(shape).every((k) => compatible(shape[k], input[k]))
    );
  return shape !== null ? typeof shape === typeof input : input === null;
}
export function updateData(p: Project, changes: Bag) {
  return { ...p, data: { ...p.data, ...changes }, updated: stamp() };
}
export function capture(
  p: Project,
  tool: Id,
  tab: string,
  title: string,
  summary: string,
): Note {
  const input = Object.fromEntries(
    Object.entries(p.data).filter(([k]) => k.startsWith(tool + ".")),
  );
  const raw = input["calculator.raw"];
  if (tool === "calculator" && tab === "standard" && typeof raw === "string" &&
      isScientific(raw) && !input["calculator.functionSnapshot"]) {
    input["calculator.functionSnapshot"] = notebook(p.data);
  }
  return {
    id: uid(),
    at: stamp(),
    tool,
    tab,
    title,
    summary: summary.slice(0, 8000),
    input,
    memo: "",
  };
}
export function restore(p: Project, note: Note): Project {
  const data = Object.fromEntries(
    Object.entries(p.data).filter(([k]) => !k.startsWith(note.tool + ".")),
  );
  const input = Object.fromEntries(
    Object.entries(note.input).filter(([k]) => k.startsWith(note.tool + ".")),
  );
  return {
    ...p,
    id: uid(),
    created: stamp(),
    updated: stamp(),
    title: tx("{0} 복원본", p.title.slice(0, 85)),
    tool: note.tool,
    tabs: { ...p.tabs, [note.tool]: note.tab },
    data: { ...data, ...input },
  };
}
export function printable(p: Project) {
  const plain = (s: string) =>
    s.replace(/([\\`*()[\]<>_!#~|&])/g, "\\$1").replace(/\n/g, "  \n");
  return [
    "# " + plain(p.title),
    "Calix Scholar 1.0.0   /   " + p.updated,
    plain(p.memo),
    ...p.notes.map((n, i) =>
      [
        "## " + (p.notes.length - i) + ". " + plain(n.title),
        n.at,
        plain(n.summary),
        plain(n.memo),
      ]
        .filter(Boolean)
        .join("\n\n"),
    ),
  ].join("\n\n");
}
export function workspaceText(w: Workspace) {
  const packed = { ...w, projects: w.projects.map(pack) };
  if (!validWorkspace(packed))
    throw Error(
      tx("입력 자료가 저장 범위를 벗어났습니다. 프로젝트를 내보낸 뒤 크기와 형식을 확인하세요."),
    );
  return JSON.stringify(packed);
}
