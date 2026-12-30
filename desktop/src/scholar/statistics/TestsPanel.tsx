import { tx } from "../labels";
import { useMemo } from "react";
import {
  Panel,
  DataTable,
  Result,
  InfoBox,
  Field,
  Fields,
  Pick,
  Seg,
  Metrics,
  Split,
  Method,
  useFields,
} from "../kit";
import { Plot } from "../plot";
import { attempt, integer } from "../math/numeric";
import { scalar } from "../math/input";
import {
  describe,
  columns,
  groupsOf,
  histogram,
  compare,
  anova,
  resample,
  contingency,
  type Data,
} from "./stats";
import {
  firstCol,
  Source,
  Included,
  pval,
  pCell,
  range,
  useConfidence,
} from "./shared";

function SummaryTable({
  groups,
  level = 0.95,
}: {
  groups: { name: string; values: number[] }[];
  level: number;
}) {
  return (
    <DataTable
      title={tx("기술통계")}
      name="descriptive"
      expand
      head={[
        tx("변수 / 집단"),
        "n",
        tx("평균"),
        tx("표본 SD"),
        "SE",
        tx("평균 CI 하한"),
        tx("상한"),
        tx("중앙값"),
        "MAD",
        tx("최소"),
        "Q1",
        "Q3",
        tx("최대"),
        tx("왜도"),
      ]}
      rows={groups.map((g) => {
        const r = describe(g.values, level);
        return [
          g.name,
          r.n,
          r.mean,
          r.sd,
          r.se,
          r.low,
          r.high,
          r.median,
          r.mad,
          r.min,
          r.q1,
          r.q3,
          r.max,
          r.skew,
        ];
      })}
    />
  );
}
function Distribution({
  x,
  label,
  count = 0,
}: {
  x: number[];
  label: string;
  count?: number;
}) {
  const h = histogram(x, count);
  return (
    <>
      <Plot
        title={tx("{0} 분포", label)}
        labelX={label}
        labelY={tx("빈도")}
        series={[
          {
            name: tx("빈도"),
            bars: true,
            data: h.map((v) => [v[2], v[3]]),
            area: 0,
          },
        ]}
        h={270}
      />
      <DataTable
        name="histogram"
        title={tx("구간별 빈도")}
        head={[tx("왼쪽"), tx("오른쪽"), tx("중심"), tx("빈도"), tx("밀도")]}
        rows={h}
      />
    </>
  );
}
export function Summary({ d }: { d: Data }) {
  const [f, set] = useFields("desc", { v: "post", group: "", bins: "0" });
  const { field, label, level } = useConfidence(),
    v = firstCol(f.v, d.num),
    others = d.names.filter((s) => s !== v);
  const g = others.includes(f.group) ? f.group : "";
  return (
    <Split
      controls={
        <>
          <Source d={d} />
          <Panel title={tx("분포 설정")}>
            <Pick
              label={tx("수치 변수")}
              items={d.num}
              value={v}
              set={(t) => set("v", t)}
            />
            <Pick
              label={tx("집단별 집계")}
              value={g}
              items={[["", tx("전체")], ...others]}
              set={(t) => set("group", t)}
            />
            <Field
              label={tx("구간 수")}
              value={f.bins}
              set={(t) => set("bins", t)}
              help={tx("자동 구간은 0, 수동 지정은 1~120")}
            />
            {field}
          </Panel>
        </>
      }
    >
      <Result
        calc={() => {
          const rows = columns(d, g ? [v, g] : [v], [g]),
            x = rows.series(0),
            r = describe(x, level);
          const bins = integer(scalar(f.bins), 0, 120);
          const groups = g
            ? groupsOf(rows.str(1), x)
            : [{ name: v, values: x }];
          if (groups.length > 200)
            throw Error(tx("집단 수는 최대 200개입니다."));
          return { rows, x, r, bins, groups };
        }}
      >
        {({ rows, x, r, bins, groups }) => (
          <>
            <Included rows={rows} />
            <Metrics
              rows={[
                [tx("평균"), r.mean],
                [tx("표본 표준편차"), r.sd ?? "—"],
                [tx("중앙값"), r.median],
                [tx("{0} 평균 신뢰구간", label), range(r.low, r.high)],
              ]}
            />
            <SummaryTable groups={groups} level={level} />
            <Distribution x={x} label={v} count={bins} />
            <Method>
              {tx("전체 히스토그램은 사분위 범위를 이용한 Freedman–Diaconis 규칙으로 구간을 정합니다. 마지막 구간만 오른쪽 경계를 포함합니다. 표준편차는 표본 기준, 사분위수는 선형 보간, MAD는 척도 보정 전의 중앙값 절대편차입니다. 평균 신뢰구간은 t 분포를 사용합니다.")}
            </Method>
          </>
        )}
      </Result>
    </Split>
  );
}

export function MeanTest({ d }: { d: Data }) {
  const [f, set] = useFields("compare", {
    method: "paired",
    v: "post",
    w: "pre",
    g: "group",
    a: "A",
    b: "B",
    mu: "0",
  });
  const v = firstCol(f.v, d.num),
    others = d.num.filter((y) => y !== v),
    w = firstCol(f.w, others),
    cats = d.names.filter((y) => y !== v),
    g = firstCol(f.g, cats);
  const mode =
    f.method === "one" ? "one" : f.method === "welch" ? "welch" : "paired";
  const choices =
    mode === "welch"
      ? [
          ...new Set(
            d.src
              .map((r) => r[d.names.indexOf(g)]?.trim() || "")
              .filter((t) => !!t && !/^(?:na|n\/a|null|nan|\.)$/i.test(t)),
          ),
        ]
      : [];
  const a = firstCol(f.a, choices),
    b = firstCol(
      f.b,
      choices.filter((v) => v !== a),
    );
  const { field, label, level } = useConfidence();
  return (
    <Split
      controls={
        <>
          <Source d={d} />
          <Panel title={tx("평균 비교")}>
            <Seg
              label={tx("검정")}
              items={[
                ["one", tx("단일 표본")],
                ["paired", tx("대응표본")],
                ["welch", tx("독립표본")],
              ]}
              value={mode}
              set={(s) => set("method", s)}
            />
            <Pick
              label={mode === "paired" ? tx("변수 A") : tx("측정값")}
              value={v}
              items={d.num}
              set={(s) => set("v", s)}
            />
            {mode === "paired" && (
              <Pick
                label={tx("변수 B")}
                items={others}
                value={w}
                set={(s) => set("w", s)}
              />
            )}
            {mode === "welch" && (
              <>
                <Pick
                  label={tx("집단 변수")}
                  value={g}
                  items={cats}
                  set={(s) => set("g", s)}
                />
                {choices.length > 500 ? (
                  <InfoBox error>{tx("집단이 500개를 초과합니다.")}</InfoBox>
                ) : (
                  <>
                    <Pick
                      label={tx("집단 A")}
                      items={choices}
                      value={a}
                      set={(s) => set("a", s)}
                    />
                    <Pick
                      label={tx("집단 B")}
                      items={choices.filter((v) => v !== a)}
                      value={b}
                      set={(s) => set("b", s)}
                    />
                  </>
                )}
              </>
            )}
            <Field
              label={
                mode === "one" ? tx("귀무가설의 평균") : tx("귀무가설의 차이 (A − B)")
              }
              value={f.mu}
              set={(s) => set("mu", s)}
            />
            {field}
          </Panel>
        </>
      }
    >
      <Result
        calc={() => {
          let rows,
            x: number[],
            y: number[] = [],
            groups;
          if (mode === "welch") {
            if (!a || !b || a === b || choices.length > 500)
              throw Error(tx("서로 다른 집단 두 개를 선택하세요."));
            const r1 = columns(d, [v], [], [g, a]),
              r2 = columns(d, [v], [], [g, b]);
            rows = {
              n: r1.n + r2.n,
              excluded: r1.excluded.concat(r2.excluded),
            };
            x = r1.series(0);
            y = r2.series(0);
            groups = [
              { name: a, values: x },
              { name: b, values: y },
            ];
          } else {
            rows = columns(d, mode === "paired" ? [v, w] : [v]);
            x = rows.series(0);
            groups = [{ name: v, values: x }];
            if (mode === "paired") {
              y = rows.series(1);
              groups.push({ name: w, values: y });
            }
          }
          const r = compare(x, y, mode, scalar(f.mu), level);
          return { rows, r, groups };
        }}
      >
        {({ rows, r, groups }) => (
          <>
            <Included rows={rows} />
            <Panel
              title={
                mode === "paired"
                  ? tx("대응표본 t 검정")
                  : mode === "one"
                    ? tx("단일 표본 t 검정")
                    : tx("Welch t 검정")
              }
              sub={mode === "one" ? v : groups[0].name + " − " + groups[1].name}
            >
              <Metrics
                rows={[
                  [mode === "one" ? tx("평균") : tx("평균 차이"), r.estimate],
                  [tx("표준오차"), r.se],
                  [tx("{0} 신뢰구간", label), range(r.low, r.high)],
                  ["t", r.t],
                  [tx("자유도"), r.df],
                  [tx("양측 p"), pval(r.p)],
                  [mode === "paired" ? "Cohen’s dz" : "Cohen’s d", r.effect],
                ]}
              />
            </Panel>
            <SummaryTable groups={groups} level={level} />
            <DataTable
              title={tx("검정 결과")}
              name="t_test"
              head={[
                tx("검정"),
                tx("기준값"),
                tx("추정"),
                "SE",
                "df",
                "t",
                "p",
                "CI",
                tx("하한"),
                tx("상한"),
                tx("표준화 차이"),
              ]}
              rows={[
                [
                  mode,
                  scalar(f.mu),
                  r.estimate,
                  r.se,
                  r.df,
                  r.t,
                  pCell(r.p),
                  level,
                  r.low,
                  r.high,
                  r.effect,
                ],
              ]}
            />
            <Method>
              {mode === "welch"
                ? tx("선택한 두 집단의 행만 집계합니다. 분산이 서로 다른 경우를 허용하며 표준화 차이는 합동 표준편차를 분모에 사용합니다.")
                : mode === "paired"
                  ? tx("같은 행끼리 짝을 이룹니다. 효과크기의 분모는 차이의 표준편차입니다.")
                  : tx("표본 표준편차를 사용합니다.")}{" "}
              {tx("효과크기에서는 추정값에서 귀무가설의 값을 뺍니다. 관측 단위의 독립성, 작은 표본에서의 정규성 가정을 확인하세요.")}
            </Method>
          </>
        )}
      </Result>
    </Split>
  );
}

export function Groups({ d }: { d: Data }) {
  const [f, set] = useFields("groups", { v: "post", g: "group" });
  const v = firstCol(f.v, d.num),
    others = d.names.filter((t) => t !== v),
    g = firstCol(f.g, others);
  return (
    <Split
      controls={
        <>
          <Source d={d} />
          <Panel title={tx("일원 분산 분석")}>
            <Pick
              label={tx("반응변수")}
              items={d.num}
              value={v}
              set={(s) => set("v", s)}
            />
            <Pick
              label={tx("집단")}
              items={others}
              value={g}
              set={(s) => set("g", s)}
            />
          </Panel>
        </>
      }
    >
      <Result
        calc={() => {
          const rows = columns(d, [v, g], [g]),
            groups = groupsOf(rows.str(1), rows.series(0));
          return { rows, groups, r: anova(groups) };
        }}
      >
        {({ rows, groups, r }) => (
          <>
            <Included rows={rows} />
            <Metrics
              rows={[
                ["F (" + r.df1 + ", " + r.df2 + ")", r.F],
                ["p", pval(r.p)],
                ["η²", r.eta],
                ["ω²", r.omega],
              ]}
            />
            <SummaryTable groups={groups} level={0.95} />
            <DataTable
              name="anova"
              title={tx("분산 분석표")}
              head={[tx("변동 요인"), tx("제곱합"), tx("자유도"), tx("평균제곱"), "F", "p"]}
              rows={[
                [
                  tx("집단 간"),
                  r.between,
                  r.df1,
                  r.between / r.df1,
                  r.F,
                  pCell(r.p),
                ],
                [tx("집단 내"), r.within, r.df2, r.within / r.df2, null, null],
                [tx("전체"), r.within + r.between, r.n - 1, null, null, null],
              ]}
              expand
            />
            <DataTable
              name="posthoc"
              title={tx("집단 쌍별 Welch 검정")}
              head={["A", "B", tx("평균 차이"), "t", "df", tx("양측 p"), tx("Holm 보정 p")]}
              rows={r.pairs.map((p) => [
                p.a,
                p.b,
                p.estimate,
                p.t,
                p.df,
                pCell(p.p),
                pCell(p.holm),
              ])}
              expand
            />
            <Method>
              {tx("전체 F 검정은 독립 표본, 정규 오차, 등분산을 가정합니다. 집단별 표의 평균 신뢰구간은 95%입니다. 쌍별 검정은 Welch 검정에 Holm 보정을 적용합니다. 두 집단의 표준오차가 모두 0이면 그 쌍은 빈칸으로 표시합니다.")}
            </Method>
          </>
        )}
      </Result>
    </Split>
  );
}

export function Frequency({ d }: { d: Data }) {
  const [f, set] = useFields("freq", { a: "group", b: "result" });
  const a = firstCol(f.a, d.names),
    others = d.names.filter((t) => t !== a),
    b = firstCol(f.b, others);
  return (
    <Split
      controls={
        <>
          <Source d={d} />
          <Panel title={tx("교차표")}>
            <Pick
              label={tx("행")}
              items={d.names}
              value={a}
              set={(s) => set("a", s)}
            />
            <Pick
              label={tx("열")}
              items={others}
              value={b}
              set={(s) => set("b", s)}
            />
          </Panel>
        </>
      }
    >
      <Result
        calc={() => {
          const rows = columns(d, [a, b], [a, b]);
          return { rows, r: contingency(rows.str(0), rows.str(1)) };
        }}
      >
        {({ rows, r }) => (
          <>
            <Included rows={rows} />
            <Metrics
              rows={[
                ["Pearson χ²", r.stat],
                [tx("자유도"), r.df],
                ["p", pval(r.p)],
                ["Cramér’s V", r.v],
                [tx("기대빈도 5 미만"), r.small, tx("칸")],
                [tx("Fisher 양측 p"), pval(r.exact)],
              ]}
            />
            {r.small > 0 && (
              <InfoBox>
                {tx("기대빈도가 작은 칸이 있어 χ² 근사가 부정확할 수 있습니다.")}
                {r.exact !== null && (" " + tx("Fisher의 정확 검정 결과도 확인하세요."))}
              </InfoBox>
            )}
            {(
              [
                [tx("관측 빈도"), r.counts],
                [tx("기대 빈도"), r.expected],
                [tx("Pearson 잔차"), r.residual],
              ] as const
            ).map(([title, data]) => (
              <DataTable
                title={title}
                key={title}
                name={title}
                head={[a + " / " + b, ...r.B]}
                rows={data.map((row, i) => [r.A[i], ...row])}
                expand={title === tx("관측 빈도")}
              />
            ))}
            <Method>
              {tx("연속성 보정을 적용하지 않습니다. 2 × 2 표에서만 주변 합을 고정한 Fisher 양측 검정을 제공합니다. 관측 표의 확률 이하인 모든 표의 확률을 합합니다.")}
            </Method>
          </>
        )}
      </Result>
    </Split>
  );
}

export function Boot({ d }: { d: Data }) {
  const [f, set] = useFields("resample", {
    v: "post",
    kind: "mean",
    n: "2000",
    seed: "42",
  });
  const v = firstCol(f.v, d.num);
  const { field, label, level } = useConfidence();
  const out = useMemo(
    () =>
      attempt(() => {
        const rows = columns(d, [v]),
          r = resample(
            rows.series(0),
            integer(scalar(f.seed), 0, 4294967295),
            integer(scalar(f.n), 100, 20000),
            f.kind,
            level,
          );
        return { rows, r };
      }),
    [d, v, level, f.seed, f.n, f.kind],
  );
  return (
    <Split
      controls={
        <>
          <Source d={d} />
          <Panel title={tx("복원 추출")}>
            <Pick
              label={tx("수치 변수")}
              items={d.num}
              value={v}
              set={(s) => set("v", s)}
            />
            <Seg
              label={tx("통계량")}
              items={[
                ["mean", tx("평균")],
                ["median", tx("중앙값")],
              ]}
              value={f.kind}
              set={(v) => set("kind", v)}
            />
            <Fields
              fields={f}
              set={set}
              items={[
                ["n", tx("반복 횟수")],
                ["seed", tx("난수 시드")],
              ]}
            />
            {field}
          </Panel>
        </>
      }
    >
      {out.ok ? (
        <>
          <Included rows={out.value.rows} />
          <Metrics
            rows={[
              [tx("추정값"), out.value.r.estimate],
              [tx("편향"), out.value.r.bias],
              [tx("표준오차"), out.value.r.se],
              [tx("{0} 신뢰구간", label), range(out.value.r.low, out.value.r.high)],
            ]}
          />
          <Distribution x={out.value.r.reps} label={tx("재표집 통계량")} />
          <DataTable
            title={tx("반복별 추정값")}
            name="bootstrap"
            rows={out.value.r.reps.map((r, i) => [i + 1, r])}
            head={[tx("반복"), f.kind]}
          />
          <Method>
            {tx("각 반복에서 원표본과 같은 크기로 복원 추출한 뒤 분위수로 신뢰구간을 계산합니다. 독립이고 동일한 분포를 따르는 표본을 가정합니다. 행 순서, 시드, 반복 횟수가 같으면 결과를 재현할 수 있습니다.")}
          </Method>
        </>
      ) : (
        <InfoBox error>{out.error}</InfoBox>
      )}
    </Split>
  );
}
