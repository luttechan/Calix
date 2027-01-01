import { parse, type Node } from "../math/expressions";
import { integralOf } from "../math/factors";
import { coefficients, minus, one, zero } from "../math/primitive";
import {
  add,
  asReal,
  evaluateSurd,
  exactScalar,
  rational,
  scale,
  signOf,
  type RealForm,
} from "../math/realForm";
import { polynomialExpression, type Equation, type Solution } from "./exactMeetings";

export type Piece = { lower: RealForm; upper: RealForm; signed: RealForm; size: RealForm };
export type AreaProof = { signed: RealForm; size?: RealForm; primitive: Equation; pieces: Piece[] };

export function polynomialArea(node: Node, lower: string, upper: string, split: Solution | null): AreaProof {
  const poly = integralOf(coefficients(node)),
    primitive = polynomialExpression(poly);
  const a = exactScalar(parse(lower, [])),
    b = exactScalar(parse(upper, []));
  const start = evaluateSurd(poly, a),
    end = evaluateSurd(poly, b);
  const signed = asReal(add(end, scale(start, minus(one))));
  const proof: AreaProof = { signed, primitive, pieces: [] };
  if (!split || split.approximate || split.overflow || split.overlap) return proof;
  const [low, high] = [asReal(a), asReal(b)].sort((a, b) => a.value - b.value);
  const limits = [
    low,
    ...split.points.map((p) => p.x).filter((p) => p.value > low.value && p.value < high.value),
    high,
  ];
  let total = rational(zero);
  // Consecutive exact roots bound a polynomial of constant sign. Splitting
  // here retains cancellation for the signed integral only.
  for (let i = 0; i < limits.length - 1; i++) {
    const lower = limits[i],
      upper = limits[i + 1];
    if (!lower.exact || !upper.exact) throw Error();
    const x = exactScalar(parse(lower.text, [])),
      y = exactScalar(parse(upper.text, []));
    const delta = add(evaluateSurd(poly, y), scale(evaluateSurd(poly, x), minus(one)));
    const size = signOf(delta) < 0 ? scale(delta, minus(one)) : delta;
    total = add(total, size);
    proof.pieces.push({ lower, upper, signed: asReal(delta), size: asReal(size) });
  }
  return { ...proof, size: asReal(total) };
}

export function agreesWithIntegral(form: RealForm | undefined, result: { value: number; error: number }) {
  return form &&
    Math.abs(form.value - result.value) <=
      Math.max(2 * result.error, 64 * Number.EPSILON * Math.max(1, Math.abs(result.value)))
    ? form
    : undefined;
}

export function pieceEquation(p: Piece): Equation {
  return {
    math:
      "\\left|F\\left(" +
      p.upper.math +
      "\\right)-F\\left(" +
      p.lower.math +
      "\\right)\\right|=" +
      p.size.math,
    text: "abs(F(" + p.upper.text + ")-F(" + p.lower.text + ")) = " + p.size.text,
  };
}
