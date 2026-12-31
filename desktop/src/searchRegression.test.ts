import { afterEach, expect, it, vi } from "vitest";
import { agendaQuery } from "./agendaSearch";
import { findDated } from "./quickFind";
import { setLanguage } from "./i18n";
import type { EventItem } from "./types";

const today = "2026-12-25";
function report(title = "보고서", due_at: string | null = today, completed = false) {
  return { kind: "assignment", title, due_at, completed } as EventItem;
}

afterEach(() => {
  vi.restoreAllMocks();
  setLanguage("ko");
});

it("RC45 finds deadlines that already expired today, without expiring date-only items", () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse(today + "T12:00:00+09:00"));
  const { select } = agendaQuery("기한 지남 과제", today);
  expect(select(report("기한", today + "T00:00:00Z"))).toBe(true);
  expect(select(report("기한", today + "T03:00:00Z"))).toBe(true);
  expect(select(report("기한", today + "T03:00:01Z"))).toBe(false);
  expect(select(report())).toBe(false);
  expect(select(report("끝", today + "T00:00:00Z", true))).toBe(false);
  expect(select(report("미정", null))).toBe(false);
});

it("RC46 keeps a quoted title out of calendar interpretation", () => {
  const { select } = agendaQuery('"12/25"', today);
  expect(select(report())).toBe(false);
  expect(select(report("12/25 자료", null))).toBe(true);
});

it("RC47 does not let a title bypass the completion filter", () => {
  const { select } = agendaQuery("완료", today);
  expect(select(report("미완료 보고서"))).toBe(false);
  expect(select(report("보고서", today, true))).toBe(true);
  expect(select({ ...report(), manually_completed: true })).toBe(true);
  expect(agendaQuery("미완료", today).select(report("미완료", today, true))).toBe(false);
  expect(agendaQuery('"완료"', today).select(report("미완료 보고서"))).toBe(true);
});

it("RC48 matches month and day boundaries rather than a fragment of the year and month", () => {
  const matches = findDated("06/12 ㅂㄱ");
  expect(matches("2006-12-31", "보고서")).toBe(false);
  expect(matches("2026-06-12", "보고서")).toBe(true);
  expect(matches("2026-06-12", "발표")).toBe(false);
  expect(matches("2006-12-31", "06/12 보고서")).toBe(true);
  setLanguage("fr");
  expect(findDated("12/06")("2006-12-31")).toBe(false);
  expect(findDated("12/06")("2026-06-12")).toBe(true);
});
