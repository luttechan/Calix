import { additional, namedCall } from "./named";

export const defaultF = "a sin(x)exp(-x/b)";
export const defaultG = "0";
export const defaultBounds = { x: "1", l: "0", r: "2pi", tol: "1e-8" };
export const defaultFormula = { g: defaultG, expr: "f(x)", points: "" };

const keyword =
  /(?:^|[^a-z0-9])(?:int2|doubleint|diff|derivative|limit|lim|sum|prod|product|integral|integrate|int)\s*\(|^\s*(?:integral|integrate|int|적분|정적분)(?:\s|_|\[)|[∫∑∏]|\\int(?:\b|_)/i;
export function isScientific(raw: string) {
  return keyword.test(raw) || namedCall(raw);
}

export function notebook(data: Record<string, unknown>) {
  const op = data["mathematics.operator"] as Partial<typeof defaultFormula> | undefined;
  const params = data["mathematics.calcParams"] as { a?: string; b?: string } | undefined;
  const f = data["mathematics.calcRaw"];
  const expr = typeof op?.expr === "string" ? op.expr : "f(x)";
  return {
    f: typeof f === "string" ? f : defaultF,
    g: typeof op?.g === "string" ? op.g : "0",
    ...additional(data["mathematics.functions"]),
    a: typeof params?.a === "string" ? params.a : "1",
    b: typeof params?.b === "string" ? params.b : "2",
    expr,
  };
}
