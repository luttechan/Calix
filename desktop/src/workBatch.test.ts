import { describe, expect, it } from "vitest";
import {
  applyChanges,
  baseTimes,
  defaultWorkQuery,
  different,
  filterWork,
  grossPreview,
  matchWork,
  moveExtra,
  onDay,
  selectKeys,
  selectRows,
  totalTime,
  workDays,
  workIssues,
  workScope,
  datedShifts,
  workIndex,
  resetCandidates,
} from "./workBatch";
import { addDays, weekday } from "./plannerData";
import {
  newShift,
  courseConflicts,
  shiftsByTag,
  shiftTags,
  defaultTerms,
  shiftError,
  shiftParts,
  validWorkDay,
  withTerms,
  type WorkData,
  type Shift,
  type Job,
  type Overtime,
} from "./workPay";
import { entryRows, selectionStats, clearFilter } from "./entrySelection";
import { newEntry, type LedgerData, type Entry } from "./ledgerData";
import { brushTimes } from "./TimeBrush";

const site: Job = {
  id: "a".repeat(32),
  name: "캠퍼스 카페",
  kind: "job",
  archived: false,
  terms: [
    {
      ...defaultTerms(),
      minimum: false,
      amount: 12000,
      basis: "hour",
      start: "09:00",
      end: "18:00",
      pause: 60,
    },
  ],
};
const other: Job = { ...site, id: "b".repeat(32), name: "도서관" };
function entry(day: string, changes: Partial<Shift> = {}, job = site) {
  return { ...newShift(job, day), ...changes };
}
const work = (shifts: Shift[], jobs: Job[] = [site, other]): WorkData => ({
  rev: "local",
  jobs,
  rates: {},
  shifts,
});
const date = "2027-01-05";
const extra: Overtime = { start: "18:30", end: "20:30", factor: 150, rate: 0, pause: 30, pauseAt: 40 };
const regular = entry(date, { note: "저녁", done: true, cover: true, adjustment: 2000, overtime: extra });
const early = entry(date, { start: "07:00", end: "08:00", pause: 0, pauseAt: 0 });
const late = entry(addDays(date, 1), { start: "21:00", end: "05:00", pause: 30, pauseAt: 120 }, other);
const cancelled = entry(date, { reason: "sick" });
const stored = work([regular, early, late, cancelled]);
const owners = new Map(stored.jobs.map((j) => [j.id, j]));

describe("근무일 선택", () => {
  it("양방향 드래그는 해가 달라도 첫날과 끝날을 모두 담는다", () => {
    const dates = ["2026-12-31", "2027-01-01", "2027-01-02"];
    expect(workDays(dates[0], dates[2])).toEqual(dates);
    expect(workDays(dates[2], dates[0])).toEqual(dates);
  });
  it("윤일과 월말에 빈 날짜가 끼지 않는다", () => {
    expect(workDays("2028-02-28", "2028-03-01")).toEqual(["2028-02-28", "2028-02-29", "2028-03-01"]);
  });
  it("지원하는 날짜의 양 끝을 포함하고 3660일 상한을 지킨다", () => {
    for (const day of ["1900-01-01", "2200-12-31", "2000-02-29"]) expect(workDays(day, day)).toEqual([day]);
    expect(workDays(date, addDays(date, 3659))).toHaveLength(3660);
    expect(workDays(date, addDays(date, 3660))).toHaveLength(0);
  });
  it.each([
    "",
    "1900-02-29",
    "2200-02-29",
    "2026-13-01",
    "2026-01-00",
    "1899-12-31",
    "2201-01-01",
    "2026-2-8",
  ])("잘못된 날짜 %s", (input) => {
    expect(validWorkDay(input)).toBe(false);
    expect(shiftError({ ...regular, day: input })).not.toBe("");
    expect(workDays(input, date)).toEqual([]);
  });
  it("추가한 기간만 빼고 다른 선택과 원본을 건드리지 않는다", () => {
    const old = new Set(["a", "b"]);
    const add = selectKeys(old, ["b", "c"]);
    expect([...add]).toEqual(["a", "b", "c"]);
    expect([...selectKeys(add, ["b", "c"])]).toEqual(["a"]);
    expect([...old]).toEqual(["a", "b"]);
  });
  it("Shift로 거꾸로 체크하고 반대로 구간을 해제한다", () => {
    const ids = ["a", "b", "c", "d"];
    expect([...selectRows(new Set(["c"]), ids, "a", "c")].sort()).toEqual(["a", "b", "c"]);
    expect([...selectRows(new Set(["b", "c", "d"]), ids, "c", "a")]).toEqual(["d"]);
    expect([...selectRows(new Set(["d"]), ids, "b", "unknown")]).toEqual(["d", "b"]);
  });
  it("같은 날짜의 여러 근무를 시간순으로 보인다", () => {
    expect(onDay([regular, late, early]).get(date)).toEqual([early, regular]);
  });
  it("전날의 심야 근무가 포함된 기간과 출근일을 구별한다", () => {
    const range = { from: "2027-01-07", to: "2027-01-09" };
    expect(workScope(stored, "", range)).toEqual([late]);
    expect(workScope(stored, site.id, range)).toEqual([]);
  });
});
describe("근무 필터와 실제 근무 시간", () => {
  it("두 단어를 근무지와 메모에서 함께 찾고 전각 시각도 찾는다", () => {
    for (const search of ["카페 저녁", "카페 ０９:００", "대타 완료", "1/05 18:30"])
      expect(filterWork(stored.shifts, owners, date, { ...defaultWorkQuery, search })).toEqual([regular]);
  });
  it("제외 내역을 일반 합계에서 빼고 사유별로 다시 찾는다", () => {
    expect(filterWork(stored.shifts, owners, date, defaultWorkQuery)).not.toContain(cancelled);
    expect(
      filterWork(stored.shifts, owners, date, { ...defaultWorkQuery, mode: "removed", filter: "sick" }),
    ).toEqual([cancelled]);
  });
  it("연장 시간에서 휴게를 뺀 시수로 정렬한다", () => {
    expect(totalTime([regular, early])).toBe(630);
    expect(filterWork(stored.shifts, owners, date, { ...defaultWorkQuery, sort: "longest" })).toEqual([
      regular,
      late,
      early,
    ]);
  });
  it("종료 시각이 자정을 넘는 근무를 찾고 이미 완료한 근무는 미완료에서 뺀다", () => {
    expect(matchWork(late, "overnight", date)).toBe(true);
    expect(matchWork(regular, "late", addDays(date, 1))).toBe(false);
    expect(matchWork(early, "late", addDays(date, 1))).toBe(true);
    expect(matchWork(cancelled, "late", addDays(date, 1))).toBe(false);
  });
  it("연말 야간 근무는 새해 단가로 나눠 합산한다", () => {
    const changed = withTerms(site, { ...site.terms[0], from: "2027-01-01", amount: 15000 });
    const row = entry("2026-12-31", { start: "22:00", end: "03:00", pause: 60, pauseAt: 90 });
    expect(shiftParts(changed, row, {}).map((p) => p.minutes)).toEqual([90, 150]);
    expect(grossPreview(work([], [changed]), [row])).toMatchObject({ gross: 55500, minutes: 240, extra: 0 });
  });
  it("시급에 연장 배율과 건별 조정액을 적용하고 삭제된 건은 빼고 합산한다", () => {
    expect(grossPreview(stored, stored.shifts)).toMatchObject({ minutes: 1080, extra: 90, gross: 227000 });
  });
  it("미정인 단가와 고정급을 0원으로 표시하지 않는다", () => {
    const future = entry("2199-01-05");
    const minimum = { ...site, terms: [{ ...site.terms[0], minimum: true }] };
    expect(grossPreview(work([], [minimum]), [future])).toMatchObject({
      gross: undefined,
      unknown: ["2199"],
    });
    expect(
      grossPreview(work([], [{ ...site, terms: [{ ...site.terms[0], basis: "month" }] }]), [regular]),
    ).toMatchObject({ gross: undefined, fixed: true });
  });
});

describe("겹침 검사와 일괄 변경", () => {
  it.each(["9:00", "24:00", "22:60", "12:3", "ab:12", ""])("시각 %s 저장 방지", (start) => {
    expect(shiftError({ ...regular, start })).toContain("시각");
  });
  it("메모는 코드 포인트 수를 기준으로 확인한다", () => {
    expect(shiftError({ ...early, note: "🌙".repeat(240) })).toBe("");
    expect(shiftError({ ...early, note: "🌙".repeat(241) })).toContain("메모");
  });
  it("확인한 ID가 이미 없어졌거나 중복되면 전체 작업을 막는다", () => {
    expect(workIssues(stored, [early, early], false).ok).toBe(false);
    expect(workIssues(stored, [{ ...early, id: "not-found" }], false).ok).toBe(false);
    expect(workIssues(stored, [early], true).ok).toBe(false);
    expect(workIssues(stored, [], false).ok).toBe(false);
    expect(workIssues(stored, [early], false).ok).toBe(true);
  });
  it("동시에 움직이는 두 건을 각자의 이전 시각과 대조하지 않는다", () => {
    const next = [
      { ...early, start: "11:00", end: "12:00" },
      { ...regular, start: "13:00", end: "18:00", pauseAt: 100 },
    ];
    expect(workIssues(stored, next, false).ok).toBe(true);
    expect(workIssues(stored, next.slice(0, 1), false).conflicts.get(early.id)).toEqual(regular);
  });
  it("여러 날의 충돌을 빠짐없이 찾아내고 연장 중간의 공백은 허용한다", () => {
    const a = entry(date, { start: "17:40", end: "18:10", pause: 0, pauseAt: 10 });
    const b = entry(date, { start: "18:00", end: "18:30", pause: 0, pauseAt: 10 });
    const c = entry(addDays(date, 2), { start: "04:45", end: "06:00", pause: 0, pauseAt: 5 });
    const issues = workIssues(stored, [a, c], true);
    expect([...issues.conflicts.keys()]).toEqual([a.id, c.id]);
    expect(workIssues(stored, [b], true).ok).toBe(true);
  });
  it("중첩된 기간에서 먼저 들어온 긴 근무의 충돌도 놓치지 않는다", () => {
    const nested = [11, 12, 13].map((h) =>
      entry(date, { start: h + ":00", end: h + ":30", pause: 0, pauseAt: 0 }),
    );
    expect(workIssues(work([]), [regular, ...nested], true).conflicts.size).toBe(4);
    expect(workIssues(stored, nested, true).conflicts.size).toBe(3);
  });
  it("같은 근무는 유지할 수 있지만 종료한 근무지에 신규 할당할 수 없다", () => {
    const data = work([regular], [{ ...site, archived: true }]);
    expect(workIssues(data, [regular], false).ok).toBe(true);
    expect(workIssues(data, [entry(addDays(date, 2))], true).ok).toBe(false);
    expect(workIssues(stored, [{ ...early, job: "missing" }], false).ok).toBe(false);
  });
  it("원본은 그대로 두고 복사본의 날짜, 메모, 완료 여부만 바꾼다", () => {
    const copy = applyChanges(regular, { offset: 1, adjustment: 0, note: "" }, "new");
    expect(copy).toEqual({ ...regular, day: "2027-01-06", done: false, id: "new", adjustment: 0, note: "" });
    expect(regular.adjustment).toBe(2000);
    expect(applyChanges(regular, { offset: -6 }).day).toBe("2026-12-30");
    expect(shiftError(applyChanges(regular, { offset: Infinity }))).not.toBe("");
  });
  it("출퇴근 변경 시 연장근무 공백과 휴게 위치를 보존해 자정을 넘긴다", () => {
    const moved = applyChanges(regular, { time: { start: "14:00", end: "23:00", pause: 30 } });
    expect(moved.overtime).toEqual({ ...extra, start: "23:30", end: "01:30" });
    expect(shiftError(moved)).toBe("");
    expect(moveExtra(moved.overtime!, -300)).toEqual(extra);
    expect(moved.pauseAt).toBe(255);
  });
  it("수정하지 않은 항목은 일괄 변경에서 제외한다", () => {
    expect(different(regular, applyChanges(regular, { cover: true, overtime: { ...extra } }))).toBe(false);
    expect(different(regular, applyChanges(regular, { overtime: null }))).toBe(true);
    expect(applyChanges(regular, { append: " 확인 " }).note).toBe("저녁\n확인");
    expect(baseTimes(site, date)).toEqual({ start: "09:00", end: "18:00", pause: 60 });
  });
  it("선택한 날짜의 변경을 지원 범위 안에서만 허용한다", () => {
    expect(shiftError(applyChanges({ ...regular, day: "2200-12-31" }, { offset: 1 }))).not.toBe("");
    expect(shiftError(applyChanges({ ...regular, day: "1900-01-01" }, { offset: -1 }))).not.toBe("");
  });
});
describe("시간 막대", () => {
  it("거꾸로 그어도 앞 시각부터 기록한다", () => {
    expect(brushTimes(960, 480, 0, 15)).toEqual({ start: "08:00", end: "16:00" });
  });
  it("정오 기준으로 야간 근무를 입력할 수 있다", () => {
    expect(brushTimes(600, 900, 720, 15)).toEqual({ start: "22:00", end: "03:00" });
  });
  it("한 지점을 누르면 지정 간격으로 기록한다", () => {
    expect(brushTimes(1440, 1440, 0, 5)).toEqual({ start: "23:55", end: "00:00" });
    expect(brushTimes(0, 0, 0, 30)).toEqual({ start: "00:00", end: "00:30" });
  });
});
describe("거래 선택", () => {
  const first: Entry = { ...newEntry(date), title: "점심", amount: 5000, note: "도서관 카페", account: "a" };
  const second: Entry = {
    ...newEntry("2027-01-06", "transfer"),
    title: "현금",
    amount: 36000,
    account: "a",
    to: "b",
  };
  const last: Entry = { ...newEntry("2027-02-01", "in"), title: "1월 생활비", origin: "job", amount: 70000 };
  const deleted: Entry = { ...first, id: "trash", removed: true };
  const data = {
    entries: [first, second, last, deleted],
    accounts: [
      { id: "a", name: "주거래" },
      { id: "b", name: "예비" },
    ],
  } as LedgerData;
  const find = (q: Partial<typeof clearFilter>) => entryRows(data, undefined, { ...clearFilter, ...q });
  it("금액과 계좌, 날짜, 메모를 동시에 검색한다", () => {
    expect(find({ query: "5,000원 주거래 2027/01 도서관" })).toEqual([first]);
    expect(find({ query: "예비" })).toEqual([second]);
  });
  it("받는 계좌와 금액의 경곗값을 포함한다", () => {
    expect(find({ account: "b", min: 36000, max: 36000 })).toEqual([second]);
    expect(find({ min: 100000, max: 5000 })).toEqual([]);
  });
  it("출처와 분류, 정렬 방향을 구분한다", () => {
    expect(find({ origin: "job" })).toEqual([last]);
    expect(find({ category: "식비" })).toEqual([first]);
    expect(find({ order: "smallest" })).toEqual([first, second, last]);
    expect(find({ order: "largest" })).toEqual([last, second, first]);
    expect(find({ filter: "removed" })).toEqual([deleted]);
    expect(data.entries).toEqual([first, second, last, deleted]);
  });
  it("선택한 수입과 지출을 구분하며 이체를 중복 계산하지 않는다", () => {
    expect(selectionStats([deleted, second, last])).toMatchObject({
      received: 70000,
      spent: 5000,
      transfer: 36000,
      origins: ["job"],
    });
  });
});

describe("근무 유형과 일괄 입력", () => {
  const library: Job = { ...other, kind: "scholarship" };
  const duty = entry(date, {}, library);
  const cafe = entry(date, {});
  const lookup = new Map([
    [site.id, site],
    [other.id, library],
  ]);
  it("근로장학과 아르바이트가 섞인 날에는 각각 세고 대타가 우선한다", () => {
    const same = entry(date, { cover: true }, library);
    expect(shiftsByTag([regular, duty, cafe, same], lookup)).toEqual([
      { tag: "work", rows: [duty] },
      { tag: "part", rows: [cafe] },
      { tag: "cover", rows: [regular, same] },
    ]);
    for (const [filter, row] of [
      ["work", duty],
      ["part", cafe],
      ["cover", regular],
    ] as const) {
      expect(filterWork([regular, duty, cafe], lookup, date, { ...defaultWorkQuery, filter })).toEqual([row]);
      expect(
        filterWork([regular, duty, cafe], lookup, date, { ...defaultWorkQuery, search: shiftTags[filter] }),
      ).toEqual([row]);
    }
  });
  it("달력 초기화는 검색 결과와 기간, 출근일의 교집합만 고른다", () => {
    const end = entry("2026-12-31", { start: "22:00", end: "04:00" });
    const start = entry("2027-01-01");
    const otherDay = entry("2027-01-12");
    const after = entry("2027-02-01");
    const all = [end, start, regular, otherDay, cancelled, after];
    const range = { from: "2027-01-04", to: "2027-01-15" };
    expect(resetCandidates(all, "2027-01", new Set(), range)).toEqual([regular, otherDay]);
    expect(resetCandidates(all, "2027-01", new Set([date, start.day]), range)).toEqual([regular]);
    expect(resetCandidates([end, after, cancelled], "2027-01", new Set())).toEqual([]);
  });
  it("계약 변경일부터 시각을 바꾸고 휴게와 연장 전 공백을 보존한다", () => {
    const second = addDays(date, 1);
    const revised = withTerms(site, {
      ...site.terms[0],
      from: second,
      start: "11:30",
      end: "17:30",
      pause: 30,
    });
    const dated = datedShifts(regular, [date, second], revised, true, date);
    expect(dated[0]).toEqual(regular);
    expect(dated[1]).toMatchObject({
      day: second,
      start: "11:30",
      end: "17:30",
      pause: 30,
      pauseAt: 165,
      done: false,
      overtime: { start: "18:00", end: "20:00", pauseAt: 40 },
    });
    expect(grossPreview(work([], [revised]), dated).minutes).toBe(990);
    expect(datedShifts(regular, [second], revised, false)[0]).toEqual({ ...regular, day: second });
  });
  it("퇴근 뒤 시작한 다음 날 수업과 연장 근무가 겹치는 경우도 모두 표시한다", () => {
    const day = weekday(late.day);
    const first = {
      title: "야간",
      day,
      semester: "가",
      is_online: false,
      start_time: "20:30",
      end_time: "21:45",
    };
    const later = { ...first, title: "새벽", day: (day + 1) % 7, start_time: "02:00", end_time: "04:00" };
    const ext = { ...later, title: "연장", start_time: "05:35", end_time: "06:00" };
    const s = { ...late, overtime: { ...extra, start: "05:30", end: "07:00" } };
    const app = {
      security: { policy: { timetable: false } },
      offDays: [],
      holidays: {},
      mainTerm: "가",
      sessions: [
        ext,
        later,
        { ...later, is_online: true },
        first,
        { ...ext, start_time: "05:00", end_time: "05:30" },
      ],
    };
    const hits = () =>
      courseConflicts(app as unknown as Parameters<typeof courseConflicts>[0], s).map((m) => m.course.title);
    expect(hits()).toEqual(["야간", "새벽", "연장"]);
    app.holidays = { [addDays(late.day, 1)]: "휴일" };
    expect(hits()).toEqual(["야간"]);
    app.security.policy.timetable = true;
    expect(hits()).toEqual([]);
  });
  it("한 번 만든 근무 색인은 전날 야간 근무와 다음 날 오전 근무를 모두 찾는다", () => {
    const dataset = work([
      late,
      entry(addDays(date, 2), { start: "07:00", end: "08:00", pause: 0, pauseAt: 0 }),
    ]);
    const idx = workIndex(dataset);
    const first = entry(addDays(date, 2), { start: "04:00", end: "05:30", pause: 0, pauseAt: 0 });
    const midnight = entry(addDays(date, 1), { start: "20:00", end: "00:00", pause: 0, pauseAt: 0 });
    const safe = entry(addDays(date, 2), { start: "05:00", end: "07:00", pause: 0, pauseAt: 0 });
    expect(workIssues(dataset, [first], true, idx).conflicts.get(first.id)).toBe(late);
    expect(workIssues(dataset, [midnight], true, idx).conflicts.get(midnight.id)).toBe(late);
    expect(workIssues(dataset, [safe], true, idx).ok).toBe(true);
    expect(workIssues(dataset, [{ ...safe, end: "07:01" }], true, idx).ok).toBe(false);
  });
});
