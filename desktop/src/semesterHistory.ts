import { dateKey } from "./dates";
import { findDated, quickFind } from "./quickFind";
import type { Snapshot } from "./types";

export type ArchiveKey = NonNullable<Snapshot["semesterArchives"]>[number];
export type Work = {
  title: string; kind: "assignment" | "movie" | "manual";
  week: string; due: string | null; done: boolean; verified: boolean; removed: boolean; note: string;
};
export type SavedCourse = {
  id: number; name: string; items: Work[];
  attendance: { date: string | null; title: string; status: string }[];
};
export type SemesterRecord = ArchiveKey & {
  courses: SavedCourse[]; subjects: string[]; tasks: string[];
  study: { day: string; title: string; courseId: number; seconds: number }[];
};

export function filterSemester(record: SemesterRecord, query: string, untitled: string) {
  if (!query.trim()) return record;
  const match = quickFind(query);
  const dated = findDated(query);
  const names = new Map(record.courses.map(course => [course.id, course.name]));
  const courses: SavedCourse[] = [];
  for (const course of record.courses) {
    if (match(course.name)) {
      courses.push(course);
      continue;
    }
    const items = course.items.filter(item => dated(
      item.due && Number.isFinite(Date.parse(item.due)) ? dateKey(item.due) : "",
      course.name, item.title, item.week || "", item.note,
    ));
    const attendance = course.attendance.filter(row => dated(row.date?.slice(0, 10) ?? "", course.name, row.title));
    if (items.length || attendance.length) courses.push({ ...course, items, attendance });
  }
  return {
    ...record,
    courses,
    subjects: record.subjects.filter(name => match(name)),
    tasks: record.tasks.filter(name => match(name)),
    study: record.study.filter(row => dated(row.day, row.title || untitled, names.get(row.courseId) ?? "")),
  };
}
