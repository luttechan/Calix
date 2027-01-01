import { describe, expect, it } from "vitest";
import { bisect } from "../math/numeric";
import { geometry, type Feature } from "../graph/geometry";
import { pinnedFeature } from "../graph/pinned";
import { relations } from "../graph/relation";
import { newRow } from "../graph/sheetData";
import { callKeys, namedCall } from "../math/named";

const board = (sources: string[], degrees = false, idx = 0) => {
  const items = sources.map((s, i) => newRow("expression", s, i));
  const rows = new Map(relations(items, degrees).map((p) => [p.row.id, p]));
  const active = items[idx].id;
  const view = { w: 900, h: 610, box: { left: -5, right: 5, top: 5, bottom: -5 } };
  const out = geometry({ items, active, degrees, view, low: false, poi: true });
  const exact = (m: Feature) => pinnedFeature(m, active, rows, degrees);
  const group = (kind: Feature["kind"]) =>
    out.marks.filter((m) => m.kind === kind).sort((a, b) => a.p[0] - b.p[0]);
  return { items, rows, group, exact };
};
describe("graph calculator feature points", () => {
  it("keeps a root on a grid sample despite roundoff in sin", () => {
    expect(bisect((x) => Math.sin((Math.PI * x) / 6) - 0.5, 1, 1.02)).toBeCloseTo(1, 11);
  });
  it.each([1e-17, 1e-9, 1])("rejects jumps with tiny residual %s", (v) => {
    expect(() => bisect((x) => (x < 1 ? -v : 2), 0, 2)).toThrow();
    expect(() => bisect((x) => (x < 1 ? -v : v), 0, 2)).toThrow();
  });
  it("does not pull off-screen points onto the edge", () => {
    const { group } = board(["y=x^2", "y=5.00001"]);
    expect(group("교점")).toEqual([]);
  });
  it.each([
    ["x^2", "y=2"],
    ["y=x^2", "y=2"],
    ["f(t)=t^2", "g(t)=2"],
    ["f(x)=g(x)+1", "y=3", "g(x)=x^2"],
    ["h(x)=m*x^2", "y=3", "m=3/2"],
    ["q(z)=1+f1(z)", "y=5", "f1(x)=x^2*b", "b=2"],
  ])("keeps the other curve and its exact abscissas for %s", (...sources) => {
    const { items, group, exact } = board(sources);
    const points = group("교점").filter((m) => m.otherId === items[1].id);
    expect(points.map((p) => exact(p)?.x.text)).toEqual(["-sqrt(2)", "sqrt(2)"]);
  });
  it("renders exact intercepts and the extremum of a parabola", () => {
    const { group, exact } = board(["x^2-2"]);
    expect(group("x절편").map((p) => exact(p)?.x.text)).toEqual(["-sqrt(2)", "sqrt(2)"]);
    expect(exact(group("극소")[0])?.y.text).toBe("-2");
  });
  it("derives the y intercept without exporting the fitted decimal", () => {
    const { group, exact } = board(["3x+1/3"]);
    expect(exact(group("y절편")[0])?.y.text).toBe("1/3");
  });
  it("solves an explicit horizontal curve against a vertical line", () => {
    const { group, exact } = board(["y=x^2", "x=1/2"]);
    const v = exact(group("교점")[0]);
    expect([v?.x.text, v?.y.text]).toEqual(["1/2", "1/4"]);
  });
  it("preserves axis order when a vertical line is active", () => {
    const { group, exact } = board(["x=1/2", "y=x^2"]);
    const v = exact(group("교점")[0]);
    expect([v?.x.text, v?.y.text]).toEqual(["1/2", "1/4"]);
  });
  it("uses an exact trig value on a degree graph", () => {
    const { group, exact } = board(["sin(30x)", "y=1/2"], true);
    const v = exact(group("교점").find((m) => Math.abs(m.p[0] - 1) < 1e-7)!);
    expect([v?.x.text, v?.y.text]).toEqual(["1", "1/2"]);
  });
  it("never adds the erased half of a restricted curve", () => {
    const { group, exact } = board(["y=x^2{x>0}", "y=2"]);
    expect(group("교점").map((m) => exact(m)?.x.text)).toEqual(["sqrt(2)"]);
  });
  it("falls back to numeric display for a transcendental root", () => {
    const { group, exact } = board(["y=cos(x)", "y=x"]);
    expect(group("교점")).toHaveLength(1);
    expect(exact(group("교점")[0])).toBeUndefined();
  });
  it("does not symbolize a stale pin when an object or an equation changed", () => {
    const { group, exact } = board(["x^2", "y=2"]);
    const mark = group("교점")[0];
    expect(exact({ ...mark, otherId: "deleted" })).toBeUndefined();
    expect(exact({ ...mark, p: [-1, 1] })).toBeUndefined();
  });
  it("recognizes named functions after a multiplier without matching built-in calls", () => {
    expect(namedCall("2h(x)")).toBe(true);
    expect(callKeys("2h(x)+0.2f12(x)+log(x)+sqrt(x)")).toEqual(["h", "f12"]);
  });
});
