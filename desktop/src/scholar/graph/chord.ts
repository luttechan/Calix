import { parse } from "../math/expressions";
import { attempt } from "../math/numeric";
import { asReal, decimal, exactScalar, type RealForm } from "../math/realForm";
import { lineAtPoint, segment } from "./analysis";
import type { Equation, PairPoint } from "./exactMeetings";

export function segmentForms(a: PairPoint, b: PairPoint, u: number, v: number, deg: boolean) {
  const exact = [a.x, a.y, b.x, b.y].every((t) => t.exact);
  const numbers = segment(a, b);
  function read(text: string, fallback: number): RealForm {
    if (exact) {
      const out = attempt(() => asReal(exactScalar(parse(text, []), deg)));
      if (out.ok && Math.abs(out.value.value - fallback) < 1e-9 * Math.max(1, Math.abs(fallback)))
        return out.value;
    }
    return decimal(fallback);
  }
  const delta = (key: "x" | "y") => "((" + b[key].text + ")-(" + a[key].text + "))";
  const dx = delta("x"),
    dy = delta("y");
  const dxMath = "x_{" + (v + 1) + "}-x_{" + (u + 1) + "}",
    dyMath = "y_{" + (v + 1) + "}-y_{" + (u + 1) + "}";
  const distance = "sqrt(" + dx + "^2+" + dy + "^2)",
    rate = dy + "/" + dx;
  const x = read("((" + a.x.text + ")+(" + b.x.text + "))/2", numbers.midpoint[0]);
  const y = read("((" + a.y.text + ")+(" + b.y.text + "))/2", numbers.midpoint[1]);
  const slope = read(rate, numbers.slope);
  const length = read(distance, numbers.length);
  function expression(text: string, math: string, out: RealForm): Equation {
    return { text, math: math + (out.exact ? "=" : "\\approx ") + out.math };
  }
  return {
    distance: expression(distance, "\\sqrt{(" + dxMath + ")^2+(" + dyMath + ")^2}", length),
    rate: expression(rate, "\\frac{" + dyMath + "}{" + dxMath + "}", slope),
    midpoint: { x, y },
    chord: lineAtPoint(a, slope, deg).line,
  };
}
