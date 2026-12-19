import { columns, missing, type Data } from "./stats";
export type Factor = {
  name: string;
  reference: string;
  coding: "reference" | "sum";
};
export type Pair = [string, string];
export type Spec = { continuous: string[]; factors: Factor[]; pairs: Pair[] };
export type Outcome = {
  column: string;
  event?: string;
  cluster?: string;
  cluster2?: string;
  offset?: string;
};
export function levels(d: Data, name: string) {
  const j = d.names.indexOf(name);
  return j < 0
    ? []
    : [
        ...new Set(d.src.map((r) => r[j].trim()).filter((t) => !missing(t))),
      ].sort();
}
export function design(d: Data, spec: Spec, out: Outcome) {
  const { continuous, factors, pairs } = spec;
  const y = out.column;
  const factorNames = factors.map((t) => t.name);
  const names = [...continuous, ...factorNames],
    fields = [
      y,
      ...names,
      ...(out.cluster ? [out.cluster] : []),
      ...(out.cluster2 ? [out.cluster2] : []),
      ...(out.offset ? [out.offset] : []),
    ];
  const text = [
    ...factorNames,
    ...(out.event !== undefined ? [y] : []),
    ...(out.cluster ? [out.cluster] : []),
    ...(out.cluster2 ? [out.cluster2] : []),
  ];
  const rows = columns(d, fields, text);
  if (!y || !rows.n) throw Error("반응변수를 선택하세요.");
  const terms = new Map<string, { label: string; values: number[] }[]>();
  for (const v of continuous)
    terms.set(v, [{ label: v, values: rows.series(fields.indexOf(v)) }]);
  for (const t of factors) {
    const a = rows.str(fields.indexOf(t.name));
    const all = levels(d, t.name);
    const observed = new Set(a);
    if (all.length < 2 || all.length > 16 || !all.includes(t.reference))
      throw Error(t.name + "의 기준 수준과 범주 수를 확인하세요.");
    if (!observed.has(t.reference))
      throw Error(t.name + "에서 결측을 제외하면 기준 수준이 남지 않습니다.");
    if (observed.size !== all.length)
      throw Error(
        t.name +
          "에서 결측을 제외하면 빈 범주가 생깁니다. 자료와 변수를 확인하세요.",
      );
    const isSum = t.coding === "sum";
    terms.set(
      t.name,
      all
        .filter((u) => u !== t.reference)
        .map((u) => ({
          label: t.name + (isSum ? "[Σ " : "[") + u + "]",
          values: a.map((v) =>
            v === u ? 1 : v === t.reference && isSum ? -1 : 0,
          ),
        })),
    );
  }
  const result = [...terms.values()].flat();
  if (result.length > 24)
    throw Error("주효과가 24열을 넘습니다. 변수 수를 줄이세요.");
  for (const [l, r] of pairs) {
    const a = terms.get(l),
      b = terms.get(r);
    if (!a || !b || l === r)
      throw Error("상호작용에는 서로 다른 두 설명변수가 필요합니다.");
    if (result.length + a.length * b.length > 24)
      throw Error("상호작용을 포함한 열 수를 24개 이하로 줄이세요.");
    for (const x of a)
      for (const z of b)
        result.push({
          label: x.label + " × " + z.label,
          values: x.values.map((v, i) => v * z.values[i]),
        });
  }
  const labels = result.map((t) => t.label);
  if (new Set(labels).size !== labels.length || labels.includes("절편"))
    throw Error(
      "모형에 같은 이름의 항이 있습니다. 데이터의 열 이름과 상호작용을 확인하세요.",
    );
  const matrix = rows.ids.map((_, i) => result.map((t) => t.values[i]));
  const note = factors
    .map(
      (t) =>
        t.name +
        " " +
        (t.coding === "sum" ? "합대비 생략 수준" : "기준 수준") +
        " " +
        t.reference,
    )
    .join(" / ");
  return {
    rows,
    labels,
    matrix,
    note,
    terms: spec,
    response: out,
    y:
      out.event !== undefined
        ? rows.str(0).map((v) => Number(v === out.event))
        : rows.series(0),
    g: out.cluster ? rows.str(fields.indexOf(out.cluster)) : [],
    g2: out.cluster2 ? rows.str(fields.indexOf(out.cluster2)) : [],
    exposure: out.offset ? rows.series(fields.indexOf(out.offset)) : undefined,
  };
}
export type Design = ReturnType<typeof design>;
