import { describe, it, expect } from "vitest";
import { checkIn, kstClock, type Planner, type Medicine, type Measurement } from "./plannerData";
import {
  canPair,
  dailyDoses,
  emptyDose,
  pendingSleep,
  scheduleFor,
  updateDose,
  updateMeal,
  readingHistory,
} from "./dayRecord";

const date = "2028-03-01";
const med: Medicine = {
  id: "a",
  name: "One",
  times: ["08:00", "21:00"],
  start: date,
  until: "2028-04-01",
  showName: false,
  paused: false,
};
const fresh = () => ({ day: date, today: date, journal: {} }) as Planner;

describe("independent daily records", () => {
  it("keeps a missed meal separate from no entry and preserves its neighbors", () => {
    const entry = checkIn(fresh());
    const meal = { at: "12:34", menu: "A" };
    const lunch = { ...entry, ...updateMeal(entry, 1, 1, meal) };
    const morning = updateMeal(lunch, 0, 2, meal);
    expect(morning.meals).toEqual([2, 1, 0]);
    expect(morning.foods[0].at).toBe("");
    expect(morning.foods[1]).toEqual(meal);
    expect(entry.meals).toEqual([0, 0, 0]);
  });
  it("records the local minute even when a machine uses a different timezone", () => {
    expect(kstClock(Date.parse("2028-01-01T15:01:55Z"))).toBe("00:01");
  });
  it("pairs a bedtime overnight without replacing a completed sleep record", () => {
    const p = fresh();
    p.journal["2028-02-29"] = { ...checkIn(p, "2028-02-29"), night: "22:35", wake: "07:00", bed: "22:45" };
    expect(canPair(checkIn(p), pendingSleep(p), "07:30")).toBe(true);
    expect(canPair(checkIn(p), pendingSleep(p), "23:00")).toBe(false);
    p.journal[date] = { ...checkIn(p), bed: "22:35", wake: "07:30" };
    expect(pendingSleep(p)).toBeNull();
    p.journal[date].night = "23:50";
    expect(canPair(checkIn(p), pendingSleep(p), "23:55")).toBe(false);
  });
  it("handles a bedtime after midnight", () => {
    const p = fresh();
    p.journal[date] = { ...checkIn(p), night: "01:45" };
    expect(canPair(checkIn(p), pendingSleep(p), "07:30")).toBe(true);
    expect(canPair(checkIn(p), pendingSleep(p), "01:45")).toBe(false);
  });
  it("makes the last day inclusive, and allows ongoing reminders", () => {
    expect(scheduleFor(med, "2028-02-29")).toBe(false);
    expect(scheduleFor(med, date)).toBe(true);
    expect(scheduleFor(med, med.until)).toBe(true);
    expect(scheduleFor(med, "2028-04-02")).toBe(false);
    expect(scheduleFor({ ...med, until: "" }, "2028-04-02")).toBe(true);
    expect(scheduleFor({ ...med, paused: true }, date)).toBe(false);
  });
  it("groups logs by id and time, never by display name", () => {
    const [first] = dailyDoses(date, [med], []);
    const doses = updateDose([emptyDose("18:00")], -1, { ...first.dose, at: "07:50" });
    const rows = dailyDoses(
      date,
      [
        { ...med, name: "Two" },
        { ...med, id: "b" },
      ],
      doses,
    );
    expect(rows).toHaveLength(5);
    expect(rows[0].dose.name).toBe("One");
    expect(rows[0].index).toBe(1);
    expect(dailyDoses(date, [], doses)).toHaveLength(2);
    const skipped = updateDose(doses, 1, { ...doses[1], state: "skipped" });
    expect(skipped[1].at).toBe("");
    expect(doses[1].at).toBe("07:50");
    expect(dailyDoses(date, [med], updateDose(doses, 1, null))[0].index).toBe(-1);
  });
});

describe("measurement history", () => {
  const sugar: Measurement = {
    kind: "glucose",
    unit: "mg/dL",
    value: 97,
    at: "10:00",
    note: "",
    context: "before",
  };
  const pressure: Measurement = {
    kind: "pressure",
    systolic: 111,
    diastolic: 75,
    pulse: null,
    at: "",
    note: "",
  };
  const sample = () => {
    const plan = fresh();
    for (const id of [
      "2024-01-01",
      "2028-01-31",
      "2028-02-01",
      "2028-02-23",
      "2028-02-24",
      "2028-03-01",
      "2028-03-02",
    ]) {
      plan.journal[id] = { ...checkIn(plan, id), readings: [sugar] };
    }
    plan.journal[date].readings = [
      pressure,
      sugar,
      { ...sugar, value: 5.3, unit: "mmol/L" },
      { ...pressure, at: "21:55" },
    ];
    return plan;
  };
  it("uses the selected day, crossing leap days without including later readings", () => {
    const plan = sample();
    plan.today = "2028-03-05";
    expect(readingHistory(plan, 7).map((r) => r.day)).toEqual([date, date, date, date, "2028-02-24"]);
    expect(
      readingHistory(plan, 30)
        .slice(-3)
        .map((r) => r.day),
    ).toEqual(["2028-02-24", "2028-02-23", "2028-02-01"]);
    expect(readingHistory(plan, 1).map((r) => r.index)).toEqual([3, 2, 1, 0]);
  });
  it("keeps original units and indexes when filtering, even if the times are identical", () => {
    const plan = sample();
    const glucose = readingHistory(plan, 1, "glucose");
    expect(glucose.map((r) => r.index)).toEqual([2, 1]);
    expect(glucose.map(({ row }) => row.kind === "glucose" && [row.value, row.unit])).toEqual([
      [5.3, "mmol/L"],
      [97, "mg/dL"],
    ]);
    expect(readingHistory(plan, 7, "pressure").map((r) => r.index)).toEqual([3, 0]);
    expect(plan.journal[date].readings[0]).toBe(pressure);
    expect(readingHistory(fresh(), 30)).toEqual([]);
  });
});
