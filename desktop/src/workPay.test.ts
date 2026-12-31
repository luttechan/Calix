import { describe, expect, it } from "vitest";
import {
  annualRate,
  changeBasis,
  courseConflict,
  defaultTerms,
  estimate,
  forecast,
  hourly,
  minimumOn,
  newShift,
  overlap,
  payMonth,
  payPeriod,
  repeatDays,
  shiftError,
  shiftParts,
  withTerms,
  type Job,
  type Shift,
  type Terms,
  type WorkData,
} from "./workPay";
import { weekday } from "./plannerData";

const job = (terms: Partial<Terms> = {}): Job => ({
  id: "a".repeat(32),
  name: "카페",
  kind: "job",
  archived: false,
  terms: [{ ...defaultTerms(), ...terms }],
});
const dated = (day: string, patch: Partial<Shift> = {}, site = job()): Shift => ({
  ...newShift(site, day),
  ...patch,
});
const records = (shifts: Shift[], site = job()): WorkData => ({ jobs: [site], shifts, rates: {}, rev: "" });
const extra = { start: "21:30", end: "22:50", pause: 0, pauseAt: 0, rate: 0, factor: 150 };

describe("annual rates", () => {
  it("does not introduce paid rest on unit changes for grants and excluded contracts", () => {
    const grant: Terms = { ...defaultTerms(), scale: "offsite", holiday: "none" };
    const weekly = changeBasis(grant, "week", 12790);
    expect(weekly).toMatchObject({ amount: 191850, holiday: "none", minimum: false });
    const monthly = changeBasis(weekly, "month", hourly(weekly, "2026-12-14", {})!);
    expect(monthly.amount).toBe(Math.round((191850 * 365) / 7 / 12));
    expect(changeBasis(monthly, "day", 12790)).toMatchObject({ amount: 63950, holiday: "none" });
    expect(changeBasis(monthly, "hour", 12790)).toMatchObject({ amount: 12790, holiday: "none" });
  });
  it("converts an ordinary 40-hour full week without double-counting paid rest", () => {
    const contract = { ...defaultTerms(), start: "09:00", end: "18:00", pause: 60, days: 5 };
    const monthly = changeBasis(contract, "month", 10320);
    expect(monthly).toMatchObject({ amount: 209 * 10320, holiday: "included" });
    expect(estimate(monthly, "2026-12-14", {})?.net).toBe(209 * 10320);
    expect(changeBasis(monthly, "week", 10320)).toMatchObject({ amount: 48 * 10320, holiday: "included" });
    expect(changeBasis(monthly, "day", 10320)).toMatchObject({ amount: 8 * 10320, holiday: "auto" });
  });
  it.each([
    ["1994-08-31", 1085],
    ["1994-09-01", 1170],
    ["2004-09-01", 2840],
    ["2005-09-01", 3100],
    ["2025-12-31", 10030],
    ["2026-01-01", 10320],
    ["2027-01-01", 10700],
    ["2028-01-01", undefined],
  ] as const)("%s", (d, value) => expect(minimumOn(d)).toBe(value));
  it("keeps grant rates independent of a manually entered minimum", () => {
    const rates = { "2026": 12000, "2027:offsite": 13000 };
    expect(annualRate("2026-02-01", rates, "campus")).toBe(10320);
    expect(annualRate("2026-02-01", rates, "offsite")).toBe(12790);
    expect(annualRate("2027-01-02", rates, "offsite")).toBe(13000);
    expect(annualRate("2028-01-02", rates, "campus")).toBeUndefined();
  });
  it("changes the manual rate only from its effective date", () => {
    const site = withTerms(job(), { ...defaultTerms(), from: "2026-12-20", minimum: false, amount: 13000 });
    const data = records([dated("2026-12-19"), dated("2026-12-20")], site);
    expect(payPeriod(data).total.net).toBe(51600 + 65000);
  });
  it("splits time and the unpaid break at New Year", () => {
    const row = dated("2026-12-31", { start: "22:00", end: "02:00", pause: 30, pauseAt: 105, done: true });
    const data = records([row]);
    expect(shiftParts(job(), row, {}).map((p) => [p.minutes, p.rate])).toEqual([
      [105, 10320],
      [105, 10700],
    ]);
    expect(payMonth(data, "2026-12").total.net).toBe(18060);
    expect(payMonth(data, "2027-01").total.net).toBe(18725);
    expect(payPeriod(data).earned).toBe(36785);
  });
  it("keeps known years and identifies unknown rates instead of carrying a previous rate", () => {
    const data = records([dated("2027-12-31"), dated("2028-01-01")]);
    const annual = payPeriod(data);
    expect(annual.missing).toEqual(["2028"]);
    expect(annual.years.map((y) => y.missing)).toEqual([[], ["2028"]]);
    data.rates["2028"] = 11500;
    expect(payPeriod(data).total.net).toBe(111000);
  });
});

describe("pay periods and shifts", () => {
  it("shows the published 209-hour reference for a 40-hour schedule with paid weekly rest", () => {
    const t = { ...defaultTerms(), start: "09:00", end: "18:00", pause: 60, days: 5 };
    expect(estimate(t, "2026-05-01", {})?.gross).toBe(2156880);
    expect(estimate(t, "2027-05-01", {})?.gross).toBe(2236300);
    expect(
      hourly(
        { ...t, basis: "month", amount: 2156880, minimum: false, holiday: "included" },
        "2026-01-01",
        {},
      ),
    ).toBe(10320);
  });
  it("limits holiday pay to eligible contract weeks without counting substitute days", () => {
    const list = ["14", "15", "16"].map((d) => dated("2026-12-" + d, { done: true }));
    const data = records(list);
    expect(payPeriod(data).total.holiday).toBe(30960);
    for (const reason of ["cancelled", "sick", "deleted"] as const) {
      list[0].reason = reason;
      expect(payPeriod(data).total.gross).toBe(103200);
    }
    list[0].reason = "";
    list[0].cover = true;
    expect(payPeriod(data).total.holiday).toBe(0);
    list[0].cover = false;
    for (const terms of [{ days: 2 }, { holiday: "included" }, { holiday: "none" }] as const)
      expect(payPeriod(records(list, job(terms))).total.holiday).toBe(0);
  });
  it("pays the weekly rest in the Sunday month, not twice", () => {
    const data = records(["28", "29", "30"].map((d) => dated("2026-12-" + d)));
    expect(payMonth(data, "2026-12").total.holiday).toBe(0);
    expect(payMonth(data, "2027-01").total.holiday).toBe(32100);
    expect(payPeriod(data).total.holiday).toBe(32100);
  });
  it("computes the overtime for 21:30–22:50 and partial completion", () => {
    const data = records([dated("2026-12-17", { done: true, overtime: extra }), dated("2026-12-19")]);
    const { total, earned, extraMinutes } = payPeriod(data);
    expect(extraMinutes).toBe(80);
    expect(total.overtime).toBe(20640);
    expect(earned).toBe(72240);
    expect(total.net - earned).toBe(51600);
  });
  it("handles overnight overtime and an hourly override", () => {
    const s = dated("2026-12-31", {
      overtime: { ...extra, start: "23:00", end: "01:00", pause: 30, pauseAt: 45 },
    });
    expect(shiftError(s)).toBe("");
    expect(payPeriod(records([s])).total.overtime).toBe(11610 + 12038);
    s.overtime!.rate = 14000;
    expect(payPeriod(records([s])).total.overtime).toBe(31500);
  });
  it("sums monthly statements without rounding drift, includes deductions and adjustments", () => {
    const data = records(
      ["2026-11-30", "2026-12-01", "2027-01-01"].map((d) => dated(d, { adjustment: 318, done: true })),
      job({ deduction: 337 }),
    );
    const summary = payPeriod(data);
    expect(summary.earned).toBe(
      ["2026-11", "2026-12", "2027-01"].reduce((sum, m) => sum + payMonth(data, m).total.net, 0),
    );
    const slice = payPeriod(data, { from: "2026-12-01", to: "2026-12-16" });
    expect(slice.count).toBe(1);
    expect(slice.total.deduction).toBe(Math.round(51918 * 0.0337));
  });
  it.each([
    ["day", 200000],
    ["week", 100000],
    ["month", 100000],
  ] as const)("only one payment per %s", (basis, expected) => {
    const site = job({ minimum: false, basis, holiday: "none", amount: 100000 });
    const list = [
      dated("2026-12-15"),
      dated("2026-12-15", { start: "09:00", end: "12:00", pauseAt: 0 }),
      dated("2026-12-16"),
    ];
    expect(payPeriod(records(list, site)).total.net).toBe(expected);
  });
  it("forecasts arbitrary weekdays without saving shifts and supports multiple jobs", () => {
    const days = repeatDays("2026-12-28", "2027-01-04", [0, 2, 4]);
    expect(days).toEqual(["2026-12-28", "2026-12-30", "2027-01-01", "2027-01-04"]);
    const simulated = forecast(job(), days, {});
    expect(simulated.total.net).toBe(2 * 51600 + 2 * 53500 + 32100);
    const second = { ...job({ minimum: false, amount: 12000 }), id: "b".repeat(32) };
    const data = records([dated(days[0]), dated(days[1], {}, second)]);
    data.jobs.push(second);
    expect(payPeriod(data, undefined, second.id).total.net).toBe(60000);
    expect(payPeriod(data).total.net).toBe(111600);
  });
  it("rejects overlap with overtime or a later shift and permits adjacent shifts", () => {
    const s = dated("2026-12-31", { overtime: { ...extra, end: "01:00" } });
    expect(shiftError({ ...s, overtime: { ...extra, start: "20:00" } })).toContain("겹");
    expect(overlap([s], [dated("2027-01-01", { start: "00:59" })])).toBe(s);
    expect(overlap([s], [dated("2027-01-01", { start: "01:00" })])).toBeUndefined();
    expect(overlap([s], [{ ...s, done: true }])).toBeUndefined();
  });
  it("reports in-person classes and respects privacy, holidays and off-days", () => {
    const s = dated("2026-12-17");
    const course = {
      day: weekday(s.day),
      semester: "2026-2",
      is_online: false,
      start_time: "15:00",
      end_time: "17:00",
      title: "일본어",
    };
    const app = {
      security: { policy: { timetable: false } },
      offDays: [],
      holidays: {},
      mainTerm: course.semester,
      sessions: [course],
    };
    const conflict = () => courseConflict(app as unknown as Parameters<typeof courseConflict>[0], s);
    expect(conflict()).toBe(course);
    course.is_online = true;
    expect(conflict()).toBeUndefined();
    course.is_online = false;
    app.security.policy.timetable = true;
    expect(conflict()).toBeUndefined();
    app.security.policy.timetable = false;
    app.holidays = { [s.day]: "휴강" };
    expect(conflict()).toBeUndefined();
  });
});
