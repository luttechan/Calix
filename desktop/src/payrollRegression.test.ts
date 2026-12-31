import { describe, expect, it } from "vitest";
import {
  changeBasis,
  courseConflict,
  findCourseConflict,
  defaultTerms,
  estimate,
  hourly,
  newShift,
  payPeriod,
  type Job,
  type WorkData,
} from "./workPay";
import { weekday } from "./plannerData";
import { emptyLedger, type Product } from "./ledgerData";
import { loanPlan, savingPlan } from "./ledgerMath";
import { scheduleItems, scheduleRecords } from "./ledgerSchedule";

const job: Job = {
  id: "j",
  name: "학교",
  kind: "job",
  archived: false,
  terms: [{ ...defaultTerms(), holiday: "none", start: "22:00", end: "02:00", pause: 0 }],
};
const shift = newShift(job, "2026-12-31");
const data: WorkData = { jobs: [job], shifts: [shift], rev: "", rates: {} };
const product: Product = {
  id: "p",
  name: "대출",
  kind: "loan",
  start: "2026-12-31",
  amount: 3000,
  months: 3,
  rate: 540,
  grace: 0,
  tax: 0,
  support: 0,
  account: "",
  method: "flat",
  note: "",
  archived: false,
};

describe("근무일과 급여", () => {
  it("RC01 associates a post-midnight class conflict with the class date", () => {
    const next = "2027-01-01";
    const course = {
      day: weekday(next),
      semester: "term",
      is_online: 0,
      start_time: "01:00",
      end_time: "03:00",
      title: "강의",
      id: 1,
      course_id: 1,
      professor: "",
      room: "",
      color: "",
    };
    const app = { sessions: [course], mainTerm: "term", offDays: [], holidays: {} };
    expect(findCourseConflict(app, shift)).toEqual({ course, day: next });
    expect(courseConflict(app, shift)).toBe(course);
  });
  it("RC02 includes work carried into the next year in both the count and the date range", () => {
    expect(payPeriod(data, { from: "2027-01-01", to: "2027-01-01" })).toMatchObject({
      count: 1,
      first: "2027-01-01",
      last: "2027-01-01",
      minutes: 120,
    });
    expect(payPeriod(data)).toMatchObject({ count: 1, last: "2027-01-01" });
    const midnight = { ...shift, end: "00:00", pauseAt: 0 };
    expect(payPeriod({ ...data, shifts: [midnight] }).last).toBe(shift.day);
  });
  it("RC03 keeps the full-time monthly reference when switching to a weekly quote", () => {
    const terms = { ...defaultTerms(), start: "09:00", end: "18:00", pause: 60, days: 5 };
    const day = "2026-12-10";
    const weekly = changeBasis(terms, "week", hourly(terms, day, {})!);
    expect(estimate(weekly, day, {})?.gross).toBe(estimate(terms, day, {})?.gross);
    expect(estimate(weekly, day, {}, "week")?.gross).toBe(weekly.amount);
  });
});
describe("가계부 금융 일정", () => {
  it("RC04 rounds exact half-won loan instalments up", () => {
    const plan = loanPlan(product);
    expect(plan.rows[0].interest).toBe(14);
    expect(plan.rows.reduce((s, r) => s + r.principal, 0)).toBe(product.amount);
  });
  it("RC05 retains simple savings interest across all equal deposits", () => {
    const plan = savingPlan({ ...product, kind: "saving", amount: 50000, rate: 155, method: "simple" });
    expect(plan.interest).toBe(388);
    expect(plan.rows.reduce((s, r) => s + r.interest, 0)).toBe(388);
  });
  it("RC06 skips non-payable months of a zero-interest loan in the calendar", () => {
    const data = emptyLedger();
    data.products = [{ ...product, method: "bullet", rate: 0 }];
    const range = { from: product.start, to: "2027-03-31" };
    expect(scheduleItems(scheduleRecords(data), range).map((r) => r.day)).toEqual(["2027-03-31"]);
    data.products = [{ ...product, grace: 1, rate: 0 }];
    expect(scheduleItems(scheduleRecords(data), range).map((r) => r.day)).toEqual([
      "2027-02-28",
      "2027-03-31",
    ]);
  });
});
