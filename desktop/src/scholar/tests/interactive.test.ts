import { animateValue } from "../graph/editGraph";
import { describe, test, expect } from "vitest";
import { relations, horizontalValue, verticalValue } from "../graph/relation";
import {
  cellsOf,
  fitAxes,
  homeBounds,
  isSheet,
  newRow,
  newSheet,
  withExample,
  stepped,
  zoomAt,
} from "../graph/sheetData";
const row = (text: string) => newRow("expression", text);
describe("interactive graph sheet", () => {
  test("one incomplete line doesn't erase other functions", () => {
    const [ok, bad, point, unk] = relations(
      ["y = 2x^2 - 1", "sqrt(", "A=(2,-3)", "y=ax^2+b"].map(row),
    );
    expect(verticalValue(ok.paths[0], 3)).toEqual(17);
    expect(bad.error).toBeTruthy();
    expect(point.paths[0].dots).toEqual([[2, -3]]);
    expect(unk.missing).toEqual(["a", "b"]);
  });
  test("coefficient changes, dependencies, composition and derivatives", () => {
    const f = relations(
      ["g(x)=a f(x-1)+1", "f(x)=x²", "a=2", "f'(x)", "g(3)", "a=1+"].slice(0, -1).map(row),
    );
    expect(f.filter((x) => x.error)).toHaveLength(0);
    expect(verticalValue(f[0].paths[0], 2)).toEqual(3);
    expect(verticalValue(f[3].paths[0], 2)).toBeCloseTo(4);
    expect(f[2].knob?.value).toEqual(2);
    expect(f[4].value).toEqual("9");
  });
  test("rejects cycles, duplicates and non-arithmetic code", () => {
    const v = relations(
      [
        "f(x)=f(x)+1",
        "a=b+1",
        "b=a+1",
        "m=1",
        "m=2",
        "document.cookie",
        "x=constructor()",
        "x=3",
      ].map(row),
    );
    expect(v.slice(0, 7).every((l) => !!l.error)).toBe(true);
    expect(horizontalValue(v[7].paths[0], 100)).toBe(3);
  });
  test("explicit, chained, implicit and bounded inequalities", () => {
    const v = relations(
      ["x<y²", "-1<y<=2x", "x^2+y^2≤4", "y>sin(x){-2<x<2}", "x=2 {-1≤y≤3}", "{x<0:-x,x}"].map(
        row,
      ),
    );
    expect(v.filter((q) => q.error).map((q) => q.error)).toEqual([]);
    const [a, b, c, d, e, f] = v.map((q) => q.paths[0]);
    expect(a.fill).toBe(-1);
    expect(horizontalValue(a, 2)).toBe(4);
    expect(b.at(1, 1, 0)).toBeGreaterThan(0);
    expect(b.at(1, 3, 0)).toBeLessThan(0);
    expect(c.at(1, 1, 0)).toBe(2);
    expect(d.strict).toBe(true);
    expect(verticalValue(d, 2)).toBeNaN();
    expect(horizontalValue(e, 3)).toBe(2);
    expect(horizontalValue(e, 4)).toBeNaN();
    expect(verticalValue(f, -8)).toBe(8);
  });
  test("polar and parametric curves in degree mode", () => {
    const [r, p] = relations(["r=4sin(3θ)", "(cos(t),sin(t)){0≤t≤180}"].map(row), true).map(
      (x) => x.paths[0],
    );
    expect(r.kind).toBe("polar");
    expect(r.second?.(0, 0, 30)).toBeCloseTo(2);
    expect(p.kind).toBe("param");
    expect(p.hi).toBe(180);
    expect(p.second?.(0, 0, 90)).toBeCloseTo(1);
  });
  test("spreadsheet paste keeps the first blank column and missing rows", () => {
    expect(cellsOf("\t42\r\n3\t4\r\n\r\n6\t\r\n")).toEqual([
      ["", "42"],
      ["3", "4"],
      ["", ""],
      ["6", ""],
    ]);
    expect(cellsOf("1,2\r3,4")).toEqual([
      ["1", "2"],
      ["3", "4"],
    ]);
  });
  test("table cells and regression variables", () => {
    const table = newRow("table");
    table.points = cellsOf("0\t1\n2\t5\n3\t7\n4\tbad@\n5\t");
    const [pts, fit, m] = relations([table, row("y_1~m x_1+b"), row("m+b")]);
    expect(pts.badCells).toEqual(["3y"]);
    expect(fit.fit?.m).toBeCloseTo(2);
    expect(fit.fit?.b).toBeCloseTo(1);
    expect(fit.fit?.r2).toBeCloseTo(1);
    expect(m.value).toBe("3");
  });
  test("absolute values, fractions and keypad notation", () => {
    const f = relations(
      ["y=|x-1|", "y=\\frac{2}{x}", "y=3sin x", "y=sin(x) + cos²(x)"].map(row),
    );
    expect(verticalValue(f[0].paths[0], -1)).toBeCloseTo(2);
    expect(verticalValue(f[1].paths[0], 4)).toBeCloseTo(0.5);
    expect(verticalValue(f[2].paths[0], Math.PI / 2)).toBeCloseTo(3);
    expect(verticalValue(f[3].paths[0], 0)).toBeCloseTo(1);
  });
  test("validated sheet, bounds and slider step", () => {
    expect(isSheet(newSheet())).toBe(true);
    expect(isSheet({ ...newSheet(), items: [null] })).toBe(false);
    expect(fitAxes(homeBounds, 200, 200)).toEqual({ ...homeBounds, bottom: -10, top: 10 });
    expect(zoomAt(homeBounds, [0, 0], 0.5)).toEqual({ left: -5, right: 5, top: 3, bottom: -3 });
    expect(stepped({ min: -1, max: 1, step: 0.1 }, 0.301)).toBe(0.3);
  });
  test.each(["tangent", "region", "parts", "polar", "fit", "sin"])("example %s", (key) => {
    const v = withExample(key);
    expect(isSheet(v)).toBe(true);
    expect(
      relations(v.items)
        .map((x) => x.error)
        .filter(Boolean),
    ).toEqual([]);
  });
});

import { geometry, projection, nearest } from "../graph/geometry";
const render = (eq: string[]) => {
  const items = eq.map(row);
  return geometry({
    items,
    active: items[0].id,
    degrees: false,
    low: false,
    poi: true,
    view: { w: 800, h: 480, box: homeBounds },
  });
};
describe("Cartesian interaction", () => {
  test("two roots, a minimum and two crossings", () => {
    const graph = render(["x^2-4", "y=1"]);
    expect(graph.marks.filter((m) => m.kind === "x절편").length).toBe(2);
    const points = graph.marks.filter((m) => m.kind === "교점");
    expect(points.length).toBe(2);
    expect(points[0].p[0]).toBeCloseTo(-Math.sqrt(5));
    expect(render(["(x-1)^2+1"]).marks.find((m) => m.kind === "극소")!.p[0]).toBeCloseTo(1);
  });
  test("curve breaks at poles without phantom roots", () => {
    const g = render(["y=1/(x-1.21)"]);
    expect(g.curves[0].line.split("M").length).toBeGreaterThanOrEqual(3);
    expect(g.marks.filter((m) => m.kind === "x절편")).toEqual([]);
  });
  test("shaded circle and line", () => {
    const g = render(["x²+y²≤9", "x=1"]);
    expect(g.curves[0].area.length).toBeGreaterThan(25);
    expect(g.marks.filter((m) => m.kind === "교점").length).toBe(2);
    const { screen } = projection(g.view),
      point = screen([3, 0]);
    expect(nearest(g.curves[0], point, 4)?.[0]).toBeCloseTo(point[0], 1);
    expect(g.curves[1].line).toContain("M");
  });
  test("no stale geometry on hide or invalid input", () => {
    const v = withExample("tangent");
    v.items[0].visible = false;
    v.items.push(row("cos("));
    const g = geometry({
      items: v.items,
      active: v.items[0].id,
      degrees: false,
      low: false,
      poi: true,
      view: { w: 900, h: 500, box: homeBounds },
    });
    expect(g.curves.map((c) => c.id)).toEqual([v.items[2].id, v.items[3].id]);
    expect(g.marks).toEqual([]);
  });
});

describe("implicit crossings and animation precision", () => {
  test("two circles, scale-independent coordinates, even after a pan", () => {
    const a = "x^2+y^2=25",
      b = "(x-4)^2+y^2=25";
    for (const eq of [
      [a, b],
      [b, a],
      [a, "10^5*((x-4)^2+y^2)=2500000"],
    ]) {
      const points = render(eq)
        .marks.filter((m) => m.kind === "교점")
        .sort((u, v) => u.p[1] - v.p[1]);
      expect(points).toHaveLength(2);
      expect(points[0].p[0]).toBeCloseTo(2, 6);
      expect(points[0].p[1]).toBeCloseTo(-Math.sqrt(21), 6);
      expect(points[1].p[1]).toBeCloseTo(Math.sqrt(21), 6);
    }
    const items = [row(a), row(b)];
    const region = geometry({
      items,
      active: items[1].id,
      degrees: false,
      low: true,
      poi: true,
      view: { w: 605, h: 390, box: { left: -1, right: 7, bottom: 0, top: 8 } },
    });
    expect(region.marks.filter((m) => m.kind === "교점")).toHaveLength(1);
  });
  test("coincident, distinct and restricted circles", () => {
    const a = "x^2+y^2=9";
    const overlap = (b: string) => render([a, b]).marks.filter((m) => m.kind === "교점");
    expect(overlap(a)).toEqual([]);
    expect(overlap("2x^2+2y^2=18")).toEqual([]);
    expect(overlap("(x-6.1)^2+y^2=9")).toEqual([]);
    expect(overlap("(x-2)^2+y^2=9 {y>0}")).toHaveLength(1);
    expect(overlap("(x-2)^2+y^2<9")).toEqual([]);
    expect(overlap("(x-6)^2+y^2=9")).toHaveLength(1);
  });
  test("automatic sliders have legible precision without rounding a configured step", () => {
    const knob = relations([row("a=0")])[0].knob!;
    expect(animateValue(knob, 1.292500000019, 1, true)).toEqual(5.17);
    expect(
      animateValue({ ...knob, scale: { min: -1, max: 1, step: 0.00001 } }, 0.000025, 1, true),
    ).toBeCloseTo(0.00001, 9);
    expect(
      animateValue({ ...knob, scale: { min: 0, max: 0.000001, step: 0 } }, 1.25, 1, true),
    ).toBeCloseTo(0.00000025, 12);
  });
});
