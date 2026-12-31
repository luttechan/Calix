import { t } from "./i18n";
import { quickFind } from "./quickFind";
import { dayDiff, formatDate, type StudyLink } from "./plannerData";

export const researchTabs = [
  "library-papers",
  "manuscripts",
  "projects",
  "research-notes",
  "linked-notes",
  "graduate",
  "research-calendar",
] as const;
export type ResearchTab = (typeof researchTabs)[number];
export type ResearchVisit = { tab: ResearchTab; id?: string; visit: number; noteAction?: "new" | "daily" };
export const kinds = {
  paper: "논문",
  project: "연구 과제",
  task: "할 일",
  meeting: "미팅",
  note: "연구 노트",
  chapter: "논문 목차",
  requirement: "학위 요건",
  degree: "학위 정보",
} as const;
export const noteTypes = {
  idea: "아이디어",
  experiment: "실험",
  reading: "문헌 노트",
  analysis: "분석",
  writing: "집필",
};
export const meetingTypes = {
  advisor: "지도 면담",
  seminar: "세미나",
  lab: "랩 미팅",
  conference: "학회",
  other: "기타",
};
export const degrees = { master: "석사", doctoral: "박사", integrated: "석박사 통합" };
export const phases = ["todo", "doing", "done"] as const;
export type Phase = (typeof phases)[number];
export type Kind = keyof typeof kinds;
export type RefGroup = {id:string; name:string; role:"cite"|"read"; papers:string[]};
export type Manuscript = {source:string; groups:RefGroup[]};
export type Entry = {
  manuscript?: Manuscript;
  arxiv?: string;
  id: string;
  kind: Kind;
  rev: string;
  updated: string;
  status: Phase;
  title: string;
  pinned: boolean;
  archived: boolean;
  author: string;
  venue: string;
  doi: string;
  year: string;
  location: string;
  people: string;
  note: string;
  action: string;
  method: string;
  finding: string;
  question: string;
  limits: string;
  quote: string;
  topic: string;
  day: string;
  at: string;
  project: string;
  tags: string[];
  links: string[];
  current: number;
  target: number;
  type?: string;
};
export type Draft = Partial<Entry> & Pick<Entry, "kind">;
export type FileLocation = { direct?: string; directRoot?: string; root: string; name: string; size: number };
export type FileInfo = {
  id: string;
  locations: FileLocation[];
  pages: number;
  hits: number;
  last: string;
  recentHits: number;
  title: string;
  author: string;
  keywords: string;
  yearHint: string;
};
export type Folder = { id: string; path: string; name: string; count: number; scanned: string };
export type Stacks = {
  entries: Entry[];
  files: FileInfo[];
  catalog?: FileInfo[];
  folders: Folder[];
  job: string;
  graduate: boolean;
  credits?: number;
};
export type Paper = Entry & { kind: "paper"; file?: FileInfo; history?: FileInfo };
export type ReadBrief = Pick<Entry, "id" | "title" | "kind" | "day" | "at">;
export type Brief = {
  upcoming: ReadBrief[];
  recent: ReadBrief | null;
  pinned: ReadBrief[];
  graduate: boolean;
};
export type Shelf =
  "all" | "pinned" | "frequent" | "recent" | "todo" | "doing" | "done" | "missing" | "duplicates" | "archive";
export type Sort = "default" | "last" | "hits" | "title" | "year" | "modified";
export type Criteria = {
  shelf: Shelf;
  tag: string;
  folder: string;
  project: string;
  q: string;
  sort: Sort;
  year: string;
};
export const cleanFilters: Criteria = {
  shelf: "all",
  tag: "",
  folder: "",
  project: "",
  q: "",
  sort: "default",
  year: "",
};
export const statusName = (kind: Kind, value: Phase) =>
  t(
    (kind === "paper"
      ? { todo: "읽을 논문", doing: "읽는 중", done: "읽음" }
      : kind === "meeting"
        ? { todo: "예정", doing: "후속 작업", done: "완료" }
        : { todo: "예정", doing: "진행 중", done: "완료" })[value],
  );
export const kindName = (item: Draft) => {
  const labels: Record<string, string> =
    item.kind === "meeting"
      ? meetingTypes
      : item.kind === "note"
        ? noteTypes
        : item.kind === "degree"
          ? degrees
          : {};
  return t(item.type && Object.hasOwn(labels, item.type) ? labels[item.type] : kinds[item.kind]);
};
export function tabOf(kind: Kind): ResearchTab {
  return kind === "paper"
    ? "library-papers"
    : kind === "project" || kind === "task"
      ? "projects"
      : kind === "note" || kind === "meeting"
        ? "research-notes"
        : "graduate";
}
export const dueText = (day: string, today: string, withDate = true) => {
  if (!day) return "";
  const delta = dayDiff(today, day);
  if (delta === 0) return t("오늘");
  if (delta === 1) return t("내일");
  const d = delta < 0 ? t("{0}일 지남", [-delta]) : "D−" + delta;
  return withDate ? formatDate(day, "small") + "  " + d : d;
};
export const fields = {
  title: 300,
  author: 300,
  venue: 180,
  doi: 200,
  location: 160,
  people: 180,
  note: 12000,
  action: 1500,
  method: 2400,
  finding: 3000,
  question: 1500,
  limits: 2000,
  quote: 2500,
  topic: 160,
} as const;
export type TextField = keyof typeof fields;
export const empty = (kind: Kind): Entry => ({
  kind,
  id: "",
  rev: "",
  updated: "",
  title: "",
  status: "todo",
  pinned: false,
  archived: false,
  author: "",
  venue: "",
  doi: "",
  year: "",
  location: "",
  people: "",
  note: "",
  action: "",
  method: "",
  finding: "",
  question: "",
  limits: "",
  quote: "",
  topic: "",
  day: "",
  at: "",
  project: "",
  tags: [],
  links: [],
  current: 0,
  target: 0,
});
export function record(item: Draft): Entry {
  const { file, history, ...row } = item as Draft & { file?: FileInfo; history?: FileInfo };
  return { ...empty(item.kind), ...row };
}
export function papers(data: Stacks) {
  const rows = new Map<string, Paper>();
  for (const item of data.entries) if (item.kind === "paper") rows.set(item.id, { ...item, kind: "paper" });
  for (const file of [...(data.catalog || []), ...data.files]) {
    const attachment = file.locations.length ? {file} : {history:file};
    const item = rows.get(file.id);
    rows.set(
      file.id,
      item
        ? { ...item, ...attachment }
        : {
            ...empty("paper"),
            kind: "paper",
            id: file.id,
            ...attachment,
            title: file.title,
            year: file.yearHint,
            author: file.author,
            target: file.pages,
          },
    );
  }
  return Array.from(rows.values());
}
export const percent = (now: number, goal: number) =>
  goal > 0 ? Math.min(100, Math.max(0, Math.round((now * 100) / goal))) : 0;
export const pageProgress = (row: Entry) => (row.status === "done" ? 100 : percent(row.current, row.target));
export const byDue = (a: Entry, b: Entry) =>
  Number(a.status === "done") - Number(b.status === "done") ||
  (a.day || "9999").localeCompare(b.day || "9999") ||
  (a.at || "24:00").localeCompare(b.at || "24:00") ||
  b.updated.localeCompare(a.updated);
const byLast = (a: Paper, b: Paper) => ((b.file ?? b.history)?.last || "").localeCompare((a.file ?? a.history)?.last || "");
const byHits = (a: Paper, b: Paper) => ((b.file ?? b.history)?.hits || 0) - ((a.file ?? a.history)?.hits || 0);
const byRecent = (a: Paper, b: Paper) => ((b.file ?? b.history)?.recentHits || 0) - ((a.file ?? a.history)?.recentHits || 0);
const byPin = (a: Paper, b: Paper) => Number(b.pinned) - Number(a.pinned);
// The calendar is ordered by ISO date, time and title. Skip past rows
// without filtering the entire history on every day change.
export function nextResearchDates(sorted: readonly Entry[], day: string) {
  let low = 0, high = sorted.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (sorted[mid].day <= day) low = mid + 1;
    else high = mid;
  }
  const result: Entry[] = [];
  for (let i = low; i < sorted.length && result.length < 4; i++) {
    if (sorted[i].status !== "done") result.push(sorted[i]);
  }
  return result;
}

export function shortlist(all: Paper[], shelf: "frequent" | "recent" | "pinned") {
  const list = all.filter((p) => !p.archived && (shelf === "pinned" ? p.pinned : !!(p.file ?? p.history)?.hits));
  if (shelf === "frequent") return list.sort((a, b) => byRecent(a, b) || byHits(a, b) || byLast(a, b));
  return list.sort((a, b) => byLast(a, b) || b.updated.localeCompare(a.updated));
}
const comparePaperTitles = new Intl.Collator(undefined, { numeric: true }).compare;
const titleKey = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// Rank just once when the library or the title changes. Searches only narrow
// this ordering. File paths still come from the verified local scan.
export function attachmentCandidates(all: Paper[], title: string) {
  const key = titleKey(title);
  return all.filter(p => p.file && !p.rev).map(p => {
    const candidate = titleKey(p.title);
    const score = key && key === candidate ? 2 :
      Number(key.length > 4 && candidate.length > 4 && (key.includes(candidate) || candidate.includes(key)));
    return {p,score};
  }).sort((a,b) => b.score - a.score || comparePaperTitles(a.p.title, b.p.title)).map(row => row.p);
}

export function matching(all: Paper[], filters: Criteria, projects: Map<string, Entry>) {
  const { shelf, folder, project, tag, year, q } = filters;
  const search = quickFind(q);
  const byStatus = phases.some(k => shelf === k);
  const list = all.filter((p) => {
    if (p.archived !== (shelf === "archive")) return false;
    if ((shelf === "pinned" && !p.pinned) || ((shelf === "frequent" || shelf === "recent") && !(p.file ?? p.history)?.hits))
      return false;
    if ((shelf === "missing" && p.file) || (shelf === "duplicates" && (p.file?.locations.length || 0) < 2))
      return false;
    if (byStatus && p.status !== shelf) return false;
    if (
      (folder && !p.file?.locations.some((loc) => loc.root === folder)) ||
      (project && project !== p.project) ||
      (tag && !p.tags.includes(tag)) ||
      (year && p.year !== year)
    )
      return false;
    return (
      !q ||
      search(
        p.title,
        p.author,
        p.venue,
        p.doi,
        p.arxiv || "",
        p.year,
        p.topic,
        p.question,
        p.note,
        p.method,
        p.finding,
        p.limits,
        p.quote,
        p.action,
        projects.get(p.project)?.title || "",
        (p.file ?? p.history)?.keywords || "",
        ...p.tags,
        ...(p.file?.locations || []).map((l) => l.name),
      )
    );
  });
  return list.sort((a, b) => {
    const alphabetical = () => comparePaperTitles(a.title, b.title);
    switch (filters.sort) {
      case "title":
        return alphabetical();
      case "hits":
        return byHits(a, b) || byLast(a, b) || alphabetical();
      case "last":
        return byLast(a, b) || alphabetical();
      case "year":
        return b.year.localeCompare(a.year) || alphabetical();
      case "modified":
        return b.updated.localeCompare(a.updated) || alphabetical();
    }
    if (shelf === "frequent") return byRecent(a, b) || byHits(a, b) || byLast(a, b);
    if (shelf === "recent") return byLast(a, b);
    return byPin(a, b) || byLast(a, b) || b.updated.localeCompare(a.updated) || alphabetical();
  });
}
export const tagList = (value: string) => [
  ...new Set(
    value
      .split(/[,，\n]/)
      .map((k) => k.trim())
      .filter(Boolean),
  ),
];
export function counts(items: string[]) {
  const map = new Map<string, number>();
  for (const value of items) if (value) map.set(value, (map.get(value) ?? 0) + 1);
  return [...map].sort(([a, k], [b, n]) => n - k || a.localeCompare(b));
}
export function authorNames(s: string) {
  return s
    .split(/\s+(?:and|&)\s+|[;；]|(?<=[가-힣])[,，]\s*(?=[가-힣])/i)
    .map((v) => v.trim())
    .filter(Boolean);
}
function authors(s: string) {
  return authorNames(s).map((v) => v.toLowerCase()).filter((v) => v.length > 1);
}
export function relations(center: Paper, all: Paper[]) {
  const who = new Set(authors(center.author));
  const tags = new Set(center.tags);
  const links = new Set(center.links);
  return all
    .filter((p) => !p.archived && p.id !== center.id)
    .map((item) => {
      const shared = item.tags.filter((k) => tags.has(k));
      const manual = links.has(item.id) || item.links.includes(center.id);
      const author = authors(item.author).some((k) => who.has(k));
      const project = !!item.project && item.project === center.project;
      return {
        item,
        shared,
        manual,
        author,
        project,
        score: (manual ? 100 : 0) + (author ? 4 : 0) + (project ? 1 : 0) + shared.length * 2,
      };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
}
export function relationText(value: ReturnType<typeof relations>[number]) {
  return [
    value.manual ? t("직접 연결") : "",
    value.author ? t("저자") : "",
    ...value.shared.map((k) => "#" + k),
    value.project ? t("같은 연구 과제") : "",
  ]
    .filter(Boolean)
    .join(" / ");
}
export const clip = (s: string, n: number) => Array.from(s).slice(0, n).join("");
export const studyLink = (item: Entry, project?: Entry): StudyLink => ({
  title: clip(item.title, 96),
  subject: clip(project?.title || t(item.kind === "paper" ? "논문 읽기" : "연구실"), 48),
  category: item.kind === "paper" ? "reading" : item.kind === "task" ? "assignment" : "study",
});
export const cite = (item: Entry) =>
  [
    item.author,
    item.year ? "(" + item.year + ")" : "",
    item.title,
    item.venue,
    item.doi ? "https://doi.org/" + item.doi : item.arxiv ? "https://arxiv.org/abs/" + item.arxiv : "",
  ]
    .filter(Boolean)
    .join(". ");

export const canInterpret = (paper: Paper) =>
  !!paper.file?.locations.some(f => /\.(?:pdf|md|markdown|docx|epub|txt)$/i.test(f.name));
