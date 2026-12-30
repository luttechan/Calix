import { tx } from "../labels";
import {
  Check,
  Panel,
  DataTable,
  Result,
  InfoBox,
  Pick,
  Seg,
  Metrics,
  Split,
  Method,
  useCell,
  useFields,
} from "../kit";
import { Plot, type Line } from "../plot";
import { type Pt } from "../math/numeric";
import { columns, correlation, type Data } from "./stats";
import { useDesign, DesignSummary } from "./DesignControls";
import { Validation } from "./Validation";
import { design, interceptHeader } from "./design";
import { ols, pca } from "./regression";
import {
  firstCol,
  Source,
  Included,
  pval,
  pCell,
  useConfidence,
  useCols,
} from "./shared";

function thin<T>(arr: T[], cap = 4500) {
  // Limit SVG size, leaving the original order and all exported table rows intact.
  if (arr.length <= cap) return arr;
  return Array.from(
    { length: cap },
    (_, i) => arr[Math.round(((arr.length - 1) * i) / (cap - 1))],
  );
}
const plotLimit = (n: number) =>
  n <= 4500 ? null : (
    <InfoBox>
      {tx("그래프에는 행 간격을 맞춰 4,500점을 그립니다. 통계량과 아래 표에는 전체 분석 행을 사용합니다.")}
    </InfoBox>
  );

export function Cor({ d }: { d: Data }) {
  const [f, set] = useFields("cor", { x: "hours", y: "post", mode: "pearson" });
  const x = firstCol(f.x, d.num),
    others = d.num.filter((t) => t !== x),
    y = firstCol(f.y, others);
  const ranks = f.mode === "spearman";
  return (
    <Split
      controls={
        <>
          <Source d={d} />
          <Panel title={tx("상관 분석")}>
            <Pick
              label={tx("가로축")}
              value={x}
              items={d.num}
              set={(s) => set("x", s)}
            />
            <Pick
              label={tx("세로축")}
              value={y}
              items={others}
              set={(s) => set("y", s)}
            />
            <Seg
              label={tx("방식")}
              items={[
                ["pearson", "Pearson"],
                ["spearman", "Spearman"],
              ]}
              value={f.mode}
              set={(s) => set("mode", s)}
            />
          </Panel>
        </>
      }
    >
      <Result
        calc={() => {
          const rows = columns(d, [x, y]),
            xs = rows.series(0),
            ys = rows.series(1),
            r = correlation(xs, ys, ranks);
          const data = thin(rows.rows).map(([u, v]): Pt => [u, v]);
          const series: Line[] = [{ name: tx("관측값"), data, dots: true }];
          if (!ranks) {
            const [a, b] = ols(
              xs.map((v) => [v]),
              ys,
            ).coef;
            series.push({
              name: tx("최소제곱 직선"),
              data: [Math.min(...xs), Math.max(...xs)].map((u) => [
                u,
                a + b * u,
              ]),
            });
          }
          return { rows, r, series };
        }}
      >
        {({ rows, r, series }) => (
          <>
            <Included rows={rows} />
            <Metrics
              rows={[
                [ranks ? tx("순위 상관 ρ") : tx("표본 상관 r"), r.r],
                ["t", r.t],
                [tx("자유도"), r.df],
                [tx("양측 p"), pval(r.p)],
              ]}
            />
            <Plot title={tx("산점도")} series={series} labelX={x} labelY={y} />
            {plotLimit(rows.n)}
            <DataTable
              name="correlation"
              title={tx("계수")}
              head={["x", "y", tx("방법"), "n", tx("계수"), "df", "t", tx("양측 p")]}
              rows={[[x, y, f.mode, rows.n, r.r, r.df, r.t, pCell(r.p)]]}
            />
            <DataTable
              name="pairs"
              title={tx("관측 쌍")}
              head={[tx("행"), x, y]}
              rows={rows.rows.map((t, i) => [rows.ids[i], ...t])}
            />
            <Method>
              {ranks
                ? tx("동점에는 평균 순위를 적용합니다. p는 큰 표본에서 쓰는 t 근사값입니다. 산점도는 원자료를 보여 줍니다.")
                : tx("독립적인 쌍과 이변량 정규성을 가정한 양측 검정입니다. 산점도 직선은 절편을 포함한 단순 선형회귀선입니다.")}
            </Method>
          </>
        )}
      </Result>
    </Split>
  );
}
export function Regression({ d }: { d: Data }) {
  const [yv, setY] = useCell("response", "post"),
    y = firstCol(yv, d.num);
  const names = d.num.filter((t) => t !== y);
  const { spec, controls } = useDesign(d, "predictors", [y], names.slice(0, 2));
  const [hc3, setH] = useCell("hc3", true);
  const { level, label, field } = useConfidence();
  const [chart, setChart] = useCell("resid", "fit");
  return (
    <Split
      controls={
        <>
          <Source d={d} />
          <Panel title={tx("다중 선형회귀")}>
            <Pick label={tx("반응변수")} value={y} items={d.num} set={setY} />
            {controls}
            <Check
              label={tx("이분산 강건 표준오차 (HC3)")}
              checked={hc3}
              set={setH}
            />
            {field}
          </Panel>
        </>
      }
    >
      <Result
        calc={() => {
          const model = design(d, spec, { column: y });
          if (!model.labels.length) throw Error(tx("설명변수를 선택하세요."));
          const { rows } = model,
            r = ols(model.matrix, model.y, hc3, level),
            coefNames = [interceptHeader(model.labels), ...model.labels];
          const ids = rows.ids;
          const observations = r.obs.map((z, i) => ({
            id: ids[i],
            y: rows.rows[i][0],
            ...z,
          }));
          const most = observations
            .filter((z) => z.cook !== null)
            .sort((a, b) => b.cook! - a.cook!)
            .slice(0, Math.min(5, rows.n));
          return { rows, r, observations, most, model, coefNames };
        }}
      >
        {({ rows, r, observations, most, model, coefNames }) => (
          <>
            <DesignSummary
              design={model}
              result={{ type: "ols", value: r, hc3 }}
              level={level}
            />
            <Included rows={rows} />
            <Metrics
              rows={[
                ["R²", r.r2],
                [tx("수정 R²"), r.adj],
                [tx("잔차 표준오차"), r.sigma],
                [tx("잔차 자유도"), r.df],
                [tx("조건수 (표준화)"), r.condition],
              ]}
            />
            {r.condition > 1e6 && (
              <InfoBox error>
                {tx("설명변수 사이에 강한 선형관계가 있습니다. 척도와 변수 구성을 살펴보세요.")}
              </InfoBox>
            )}
            {r.saturated && (
              <InfoBox>
                {tx("잔차가 수치 오차 수준입니다. 표준오차와 검정 통계량을 생략합니다.")}
              </InfoBox>
            )}
            <DataTable
              title={
                tx("회귀계수  {0}  {1} 신뢰구간", hc3 ? "HC3" : "OLS", label)
              }
              name="coefficients"
              head={[
                tx("변수"),
                tx("추정"),
                "SE",
                "t",
                tx("양측 p"),
                tx("하한"),
                tx("상한"),
                "VIF",
              ]}
              rows={r.coefficients.map((c, j) => [
                coefNames[j],
                c.estimate,
                c.se,
                c.t,
                pCell(c.p),
                c.low,
                c.high,
                c.vif,
              ])}
              expand
            />
            <Seg
              label={tx("진단 그래프")}
              value={chart}
              set={setChart}
              items={[
                ["fit", tx("적합값과 잔차")],
                ["cook", tx("Cook 거리")],
                ["actual", tx("관측과 예측")],
              ]}
            />
            {chart === "cook" ? (
              <Plot
                title={tx("관측치의 영향")}
                labelX={tx("레코드")}
                labelY="Cook D"
                series={[
                  {
                    name: tx("거리"),
                    dots: true,
                    data: thin(observations).map((t) => [t.id, t.cook ?? NaN]),
                  },
                  {
                    name: tx("상위 관측치"),
                    dots: true,
                    data: most.map((t) => [t.id, t.cook!]),
                  },
                ]}
                h={272}
              />
            ) : chart === "actual" ? (
              <Plot
                title={tx("관측값과 모형 예측")}
                labelX={tx("관측값")}
                labelY={tx("적합값")}
                series={[
                  {
                    name: y,
                    data: thin(observations).map((t) => [t.y, t.fitted]),
                    dots: true,
                  },
                  {
                    name: "y = x",
                    data: [
                      Math.min(...rows.series(0)),
                      Math.max(...rows.series(0)),
                    ].map((t) => [t, t]),
                    dash: true,
                  },
                ]}
                h={272}
              />
            ) : (
              <Plot
                title={tx("잔차 진단")}
                labelX={tx("적합값")}
                labelY={tx("잔차")}
                series={[
                  {
                    name: y,
                    data: thin(observations).map((t) => [t.fitted, t.resid]),
                    dots: true,
                  },
                  {
                    name: "0",
                    data: [
                      Math.min(...observations.map((t) => t.fitted)),
                      Math.max(...observations.map((t) => t.fitted)),
                    ].map((t) => [t, 0]),
                    dash: true,
                  },
                ]}
                h={272}
              />
            )}
            {plotLimit(rows.n)}
            {!!most.length && (
              <DataTable
                title={tx("Cook 거리 상위 행")}
                name="influence"
                head={[
                  tx("레코드"),
                  tx("실측"),
                  tx("적합값"),
                  tx("표준화 잔차"),
                  tx("레버리지"),
                  "Cook D",
                ]}
                rows={most.map((r) => [
                  r.id,
                  r.y,
                  r.fitted,
                  r.std,
                  r.leverage,
                  r.cook,
                ])}
                expand
              />
            )}
            <DataTable
              title={tx("관측별 진단")}
              name="diagnostics"
              head={[
                tx("레코드"),
                y,
                tx("적합값"),
                tx("잔차"),
                tx("표준화 잔차"),
                tx("레버리지"),
                "Cook D",
              ]}
              rows={observations.map((o) => [
                o.id,
                o.y,
                o.fitted,
                o.resid,
                o.std,
                o.leverage,
                o.cook,
              ])}
            />
            <DataTable
              title={tx("모형 적합도")}
              name="fit"
              head={[
                "n",
                tx("설명변수 수"),
                tx("자유도"),
                "R2",
                tx("수정 R2"),
                "SSE",
                "SST",
                "AIC",
                "BIC",
                tx("F (등분산)"),
                tx("p (등분산)"),
              ]}
              rows={[
                [
                  r.n,
                  r.k,
                  r.df,
                  r.r2,
                  r.adj,
                  r.sse,
                  r.sst,
                  r.aic,
                  r.bic,
                  hc3 ? null : r.F,
                  hc3 ? null : pCell(r.Fp),
                ],
              ]}
            />
            {!r.saturated && (
              <DataTable
                title={tx("계수 공분산 행렬")}
                name="covariance"
                head={[tx("변수"), ...coefNames]}
                rows={r.cov.map((row, i) => [coefNames[i], ...row])}
              />
            )}
            <Validation
              d={d}
              design={model}
              model="ols"
              stamp={JSON.stringify([y, spec])}
            />
            <Method>
              {tx("수치형 열을 표준화한 뒤 특잇값 분해로 최소제곱해를 구하고 원래 단위로 환산합니다. 절편을 포함합니다. VIF는 설명변수별 분산팽창계수입니다. HC3는 레버리지에 따라 잔차를 보정하고 계수의 신뢰구간과 검정에 잔차 자유도의 t 근사를 씁니다. 표준화 잔차와 Cook 거리는 일반 최소제곱 기준입니다. AIC와 BIC는 정규 오차를 가정하고 분산 모수도 셉니다.")}
            </Method>
          </>
        )}
      </Result>
    </Split>
  );
}

export function Components({ d }: { d: Data }) {
  const { values, controls } = useCols(
    "pca.variables",
    d.num,
    d.num.slice(0, 6),
  );
  const [scale, set] = useCell("scale", true);
  const [axis, setAxis] = useFields("axes", { x: "PC1", y: "PC2" });
  return (
    <Split
      controls={
        <>
          <Source d={d} />
          <Panel title={tx("주성분 분석")}>
            <Check label={tx("분산을 1로 표준화")} checked={scale} set={set} />
            <b>{tx("수치 변수")}</b>
            {controls}
          </Panel>
        </>
      }
    >
      <Result
        calc={() => {
          const rows = columns(d, values),
            r = pca(rows.rows, scale);
          const names = r.parts.map((_, i) => "PC" + (i + 1)),
            x = firstCol(axis.x, names),
            others = names.filter((t) => t !== x),
            y = firstCol(axis.y, others);
          return {
            rows,
            r,
            names,
            x,
            y,
            others,
            j: names.indexOf(x),
            k: names.indexOf(y),
          };
        }}
      >
        {({ rows, r, names, x, y, others, j, k }) => (
          <>
            <Included rows={rows} />
            <Metrics
              rows={[
                [tx("행렬 계수"), r.rank],
                [tx("PC1 설명 비율"), 100 * r.parts[0].ratio, "%"],
                ["PC1 + PC2", 100 * r.parts[1].cumulative, "%"],
              ]}
            />
            <Panel title={tx("관측 점수")}>
              <div className="grid-2">
                <Pick
                  label={tx("가로축")}
                  items={names}
                  value={x}
                  set={(s) => setAxis("x", s)}
                />
                <Pick
                  label={tx("세로축")}
                  items={others}
                  value={y}
                  set={(s) => setAxis("y", s)}
                />
              </div>
              <Plot
                title={tx("주성분 점수")}
                labelX={x}
                labelY={y}
                h={286}
                series={[
                  {
                    name: tx("점수"),
                    data: thin(r.scores).map((row) => [row[j], row[k]]),
                    dots: true,
                  },
                ]}
              />
              {plotLimit(rows.n)}
            </Panel>
            <Plot
              title={tx("스크리 도표")}
              labelX={tx("성분")}
              labelY={tx("설명 분산 (%)")}
              series={[
                {
                  name: tx("분산 비율"),
                  bars: true,
                  area: 0,
                  data: r.parts.map((p, i) => [i + 1, p.ratio * 100]),
                },
              ]}
              h={220}
            />
            <DataTable
              title={tx("분산 분해")}
              name="explained"
              head={[tx("주성분"), tx("고유값"), tx("비율"), tx("누적 비율")]}
              rows={r.parts.map((c, i) => [
                names[i],
                c.variance,
                c.ratio,
                c.cumulative,
              ])}
              expand
            />
            <DataTable
              title={tx("주축과 전처리 값")}
              name="components"
              head={[tx("변수"), tx("중심"), tx("나눈 값"), ...names]}
              rows={r.weights.map((w, i) => [
                values[i],
                r.center[i],
                r.units[i],
                ...w,
              ])}
              expand
            />
            <DataTable
              title={tx("변수와 성분의 상관")}
              name="loadings"
              head={[tx("변수"), ...names]}
              rows={r.loadings.map((w, i) => [
                values[i],
                ...w.map((v, j) => (j < r.rank ? v : null)),
              ])}
            />
            <DataTable
              title={tx("관측별 주성분 점수")}
              name="scores"
              head={[tx("레코드"), ...names]}
              rows={r.scores.map((w, i) => [rows.ids[i], ...w])}
            />
            <Method>
              {tx("모든 열의 평균을 빼고 선택에 따라 표본 표준편차로 나눕니다. 특잇값 분해로 얻은 주축에서 절댓값이 가장 큰 가중치를 양수로 맞춥니다. 반복 고유값에서는 주축이 유일하지 않습니다. 분산이 0인 성분의 상관은 비워 둡니다.")}
            </Method>
          </>
        )}
      </Result>
    </Split>
  );
}
