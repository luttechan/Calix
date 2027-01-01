import { type Node } from "./expressions";
import { coefficients, polynomialTeX, type Poly } from "./primitive";
import { asReal, exactScalar, fraction, qValue, type RealForm } from "./realForm";

export function polynomialExpression(p: Poly, variable = "x") {
  const text =
    p
      .map((c, i) => {
        if (!c[0]) return "";
        const k = fraction(c).text;
        return (
          (c[0] > 0n ? "+" : "") +
          (i && k === "1" ? "" : i && k === "-1" ? "-" : k + (i ? "*" : "")) +
          (i ? variable : "") +
          (i > 1 ? "^" + i : "")
        );
      })
      .reverse()
      .join("")
      .replace(/^\+/, "") || "0";
  return { text, math: polynomialTeX(p, variable) };
}

export function substituted(tree: Node, x: Node): Node {
  if (tree.op === "call") return { ...tree, args: tree.args.map((n) => substituted(n, x)) };
  return tree.op === "name" && tree.key === "x" ? x : tree;
}

// Treat π or e as a formal variable, so the coefficients stay rational.
export function closedForm(t: Node, deg = false): RealForm {
  try {
    return asReal(exactScalar(t, deg));
  } catch {
    /* try a symbolic constant */
  }
  let symbol = "";
  const v: Node = { op: "name", key: "x" };
  function variable(k: string): Node {
    if ((k !== "e" && k !== "pi") || (symbol && symbol !== k)) throw Error();
    symbol = k;
    return v;
  }
  function convert(t: Node): Node {
    if (t.op === "value") return t;
    if (t.op === "name")
      return t.key === "tau"
        ? { op: "call", key: "*", args: [{ op: "value", x: 2 }, variable("pi")] }
        : variable(t.key);
    if (t.key === "exp") return { op: "call", key: "^", args: [variable("e"), convert(t.args[0])] };
    return { ...t, args: t.args.map(convert) };
  }
  const poly = coefficients(convert(t));
  if (poly.length === 1) return fraction(poly[0]);
  const base = symbol === "e" ? Math.E : Math.PI;
  const value = poly.reduceRight((s, c) => s * base + qValue(c), 0);
  if (!Number.isFinite(value)) throw Error();
  return {
    text: polynomialExpression(poly, symbol).text,
    math: polynomialTeX(poly, symbol === "e" ? "e" : "\\pi"),
    value,
    exact: true,
  };
}
