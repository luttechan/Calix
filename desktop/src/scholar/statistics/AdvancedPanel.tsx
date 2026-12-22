import { useEffect, useMemo, useState } from "react";
import {
  Source,
  Included,
  pval,
  pCell,
  firstCol,
  useConfidence,
} from "./shared";
import { missing, type Data } from "./stats";
import { useDesign, DesignSummary } from "./DesignControls";
import { Validation } from "./Validation";
import { design } from "./design";
import { type glm } from "./advanced";
import type { MixedFit } from "./crossed";
import {
  Seg,
  DataTable,
  Panel,
  Row,
  Pick,
  InfoBox,
  Method,
  Metrics,
  Split,
  Empty,
  useCell,
} from "../kit";
import { Plot } from "../plot";
import { attempt, fmt, type Pt } from "../math/numeric";
import { Regression } from "./Models";
type Model = "binomial" | "poisson" | "mixed";
type Job = {
  x: number[][];
  y: number[];
  model: Model;
  level: number;
  g: string[];
  g2: string[];
  primary: string;
  secondary: string;
  exposure?: number[];
  reml: boolean;
};
type Fit =
  | { type: "glm"; value: ReturnType<typeof glm> }
  | { type: "mixed"; value: MixedFit };
const models = [
  ["ols", "선형"],
  ["binomial", "로지스틱"],
  ["poisson", "포아송"],
  ["mixed", "혼합효과"],
] as const;
const safeExp = (v: number) => (Math.abs(v) > 700 ? null : Math.exp(v));

export function RegressionDesk({ d }: { d: Data }) {
  const [model, select] = useCell("model", "ols");
  return (
    <div className="stack">
      <Seg label="회귀모형" items={models} value={model} set={select} />
      {model === "ols" ? (
        <Regression d={d} />
      ) : (
        <Advanced d={d} key={model} model={model as Model} />
      )}
    </div>
  );
}
function Advanced({ d, model }: { d: Data; model: Model }) {
  const { level, label, field } = useConfidence();
  const k = "model." + model + ".",
    mixed = model === "mixed",
    bin = model === "binomial",
    count = model === "poisson";
  const [yv, setY] = useCell(
    k + "outcome",
    bin ? "result" : count ? "post" : "post",
  );
  const yChoices = bin
    ? d.fields.filter((r) => r.levels === 2).map((r) => r.name)
    : d.num;
  const y = firstCol(yv, yChoices);
  const [ev, setEvent] = useCell(k + "positive", "yes");
  const events = useMemo(() => {
    if (!bin) return [];
    const idx = d.names.indexOf(y);
    return idx < 0
      ? []
      : [
          ...new Set(
            d.src.map((r) => r[idx].trim()).filter((t) => !missing(t)),
          ),
        ].sort();
  }, [d, y, bin]);
  const positive = firstCol(ev, events, 1);
  const [offset, setOffset] = useCell(k + "offset", "");
  const ex = count && d.num.includes(offset) && offset !== y ? offset : "";
  const [g, setGroup] = useCell(k + "cluster", "group");
  const groups = d.fields
    .filter(
      (t) =>
        t.name !== y && t.levels > 1 && t.levels < d.src.length - t.missing,
    )
    .map((t) => t.name);
  const group = mixed ? firstCol(g, groups) : "";
  const [other, setOther] = useCell(k + "crossing", "");
  const second =
    mixed && other !== group && groups.includes(other) ? other : "";
  const [reml, estimate] = useCell(k + "restricted", true);
  const names = d.num.filter(
    (x) => x !== second && x !== group && x !== y && x !== ex,
  );
  const { spec, controls } = useDesign(
    d,
    k + "predictors",
    [y, group, second, ex],
    bin ? names.filter((x) => x !== "post").slice(0, 1) : names.slice(0, 2),
  );
  const deps = JSON.stringify({
    model,
    spec,
    y,
    positive,
    group,
    second,
    ex,
    reml,
    level,
  });
  const setup = useMemo(
    () =>
      attempt(() => {
        if (!y)
          throw Error(
            bin
              ? "값이 두 종류인 반응변수가 필요합니다. 예를 들어 정답과 오답을 한 열에 입력하세요."
              : "수치 반응변수를 선택하세요.",
          );
        if (mixed && !group)
          throw Error(
            "여러 번 관측한 개체를 구분할 열이 필요합니다. 화자 번호나 실험 단위를 지정하세요.",
          );
        const fit = design(d, spec, {
          column: y,
          event: bin ? positive : undefined,
          cluster: group,
          cluster2: second || undefined,
          offset: ex,
        });
        const job: Job = {
          x: fit.matrix,
          y: fit.y,
          g: fit.g,
          g2: fit.g2,
          primary: group,
          secondary: second,
          exposure: fit.exposure,
          model,
          level,
          reml,
        };
        return { rows: fit.rows, job, fit };
      }),
    [d, deps],
  );
  const [answer, reply] = useState<{
    setup: typeof setup;
    result?: Fit;
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (!setup.ok) return;
    let worker: Worker | undefined;
    const timer = window.setTimeout(() => {
      try {
        worker = new Worker(new URL("./advanced.worker.ts", import.meta.url), {
          type: "module",
        });
        worker.onmessage = (e) => {
          reply({ ...e.data, setup });
          worker?.terminate();
        };
        worker.onerror = () => {
          reply({
            setup,
            error: "계산을 완료하지 못했습니다. 모형과 표 크기를 확인하세요.",
          });
          worker?.terminate();
        };
        worker.postMessage(setup.value.job);
      } catch (e) {
        reply({ setup, error: "분석 작업을 열 수 없습니다." });
      }
    }, 160);
    return () => {
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [setup]);
  const current = answer?.setup === setup ? answer : null;
  const [observed, sample] = useCell(k + "diagnostic", "resid");
  const error = setup.ok ? current?.error : setup.error;
  const fit = current?.result;
  const coef = ["절편", ...(setup.ok ? setup.value.fit.labels : [])];
  return (
    <Split
      controls={
        <>
          <Source d={d} />
          <Panel
            title={
              bin
                ? "이항 로지스틱 회귀"
                : mixed
                  ? "선형 혼합모형"
                  : "포아송 회귀"
            }
          >
            {yChoices.length > 0 && (
              <Pick label="반응변수" items={yChoices} value={y} set={setY} />
            )}
            {bin && events.length === 2 && (
              <Pick
                label="사건으로 볼 값 (1)"
                value={positive}
                items={events}
                set={setEvent}
              />
            )}
            {mixed && groups.length > 0 && (
              <Pick
                label="개체 식별자"
                items={groups}
                value={group}
                set={(v) => {
                  setGroup(v);
                  if (v === other) setOther("");
                }}
              />
            )}
            {mixed && groups.length > 1 && (
              <Pick
                label="교차 식별자 (선택)"
                value={second}
                set={setOther}
                items={[
                  ["", "사용 안 함"],
                  ...groups.filter((t) => t !== group),
                ]}
              />
            )}

            {count && (
              <Pick
                label="노출량 (양수)"
                items={[["", "동일한 노출량"], ...d.num.filter((v) => v !== y)]}
                value={ex}
                set={setOffset}
              />
            )}
            {controls}
            {mixed && (
              <Seg
                label="분산 추정"
                items={[
                  ["reml", "REML"],
                  ["ml", "ML"],
                ]}
                value={reml ? "reml" : "ml"}
                set={(s) => estimate(s === "reml")}
              />
            )}
            {field}
          </Panel>
          <Method title="모형 선택과 해석" open>
            {bin ? (
              <p>
                한 행에 한 시행을 입력합니다. 선택한 사건의 로그 오즈를
                모형화합니다. 계수를 지수화한 값은 다른 변수가 같을 때 설명변수
                1단위당 오즈비입니다.
              </p>
            ) : count ? (
              <p>
                행마다 사건 횟수를 입력합니다. 관측 시간이나 총 토큰 수가 다르면
                노출량 열을 선택하세요. 그 자연로그가 계수 1인 오프셋이 됩니다.
                계수를 지수화하면 발생률비입니다.
              </p>
            ) : (
              <>
                <p>
                  한 행에 한 번의 관측을 넣습니다. 개체마다 절편이 다르다고
                  가정하며, 기울기는 공통입니다. 조건부 예측은 개체별 절편의
                  예측값(BLUP)을 포함합니다. 여러 화자가 같은 문항에 답했다면
                  개체는 화자, 교차 식별자는 문항으로 지정하세요.
                </p>
                <p>
                  REML은 분산 성분의 제한최대우도 추정입니다. 고정효과 구성이
                  다른 모형의 우도를 비교할 때는 같은 관측 행으로 ML을
                  선택하세요.
                </p>
              </>
            )}
            <p>
              ‘범주형 설명변수’에서 열과 대비 방식을 고릅니다. 설명변수를 모두
              해제하면 절편만 추정합니다.
            </p>
          </Method>
        </>
      }
    >
      {error ? (
        <InfoBox error>{error}</InfoBox>
      ) : !setup.ok || !fit ? (
        <div aria-busy="true">
          <Empty>모형을 추정하는 중입니다.</Empty>
        </div>
      ) : (
        <>
          <DesignSummary design={setup.value.fit} result={fit} level={level} />
          <Validation
            d={d}
            design={setup.value.fit}
            model={model}
            reml={reml}
            stamp={deps}
          />
          <Included rows={setup.value.rows} />
          {fit.type === "glm" ? (
            <GLMView
              {...{
                job: setup.value.job,
                ids: setup.value.rows.ids,
                label,
                positive,
                coef,
                observed,
                sample,
              }}
              fit={fit.value}
            />
          ) : (
            <MixedView
              {...{
                job: setup.value.job,
                ids: setup.value.rows.ids,
                label,
                coef,
                observed,
                sample,
              }}
              fit={fit.value}
            />
          )}
        </>
      )}
    </Split>
  );
}
type Common = {
  job: Job;
  ids: number[];
  label: string;
  coef: string[];
  observed: string;
  sample: (s: string) => void;
};
function GLMView({
  fit: r,
  job,
  ids,
  label,
  coef,
  positive,
  observed,
  sample,
}: Common & { fit: ReturnType<typeof glm>; positive: string }) {
  const bin = r.family === "binomial",
    means = r.mu,
    events = job.y.reduce((a, b) => a + b, 0);
  return (
    <>
      <Metrics
        rows={[
          [bin ? "사건 (" + positive + ")" : "사건 합계", events],
          ["로그우도", r.ll],
          ["AIC", r.aic],
          ["BIC", r.bic],
          ["이탈도", r.deviance],
          ["Pearson χ² / df", r.dispersion],
        ]}
      />
      <Panel title="절편 모형과 비교">
        <Row>
          <span>우도비 χ² = {fmt(r.lr)}</span>
          <span>df = {coef.length - 1}</span>
          <b>
            p {r.p === 0 ? "" : "= "}
            {pval(r.p)}
          </b>
          <small>반복 {r.iter}회</small>
        </Row>
      </Panel>
      {!bin && r.dispersion > 1.5 && (
        <InfoBox>
          관측 산포가 포아송 가정보다 큽니다. 표준오차가 작게 추정될 수 있으므로
          개체별 반복이나 누락한 변수를 확인하세요.
        </InfoBox>
      )}
      {bin && Math.min(events, r.n - events) < coef.length * 5 && (
        <InfoBox>
          한쪽 범주의 관측이 모수 수에 비해 적습니다. 추정치와 신뢰구간이
          불안정할 수 있습니다.
        </InfoBox>
      )}
      <DataTable
        title={"모형 계수 / Wald " + label + " 신뢰구간"}
        name="glm-coefficients"
        head={["변수", "계수", "SE", "z", "양측 p", "하한", "상한"]}
        rows={r.coef.map((c, i) => [
          coef[i],
          c.value,
          c.se,
          c.z,
          pCell(c.prob),
          c.low,
          c.high,
        ])}
        expand
      />
      {coef.length > 1 && (
        <DataTable
          title={bin ? "오즈비" : "발생률비"}
          name="effect-ratios"
          head={["변수", bin ? "OR" : "IRR", label + " 하한", label + " 상한"]}
          rows={r.coef
            .slice(1)
            .map((c, i) => [
              coef[i + 1],
              safeExp(c.value),
              safeExp(c.low),
              safeExp(c.high),
            ])}
          expand
        />
      )}
      <Diagnostics
        {...{ job, observed, sample }}
        labelY={bin ? "사건 확률" : "기대 건수"}
        residual="Pearson 잔차"
        fit={means}
        resid={r.pearson}
      />
      <DataTable
        name="glm-prediction"
        title="레코드별 예측"
        head={[
          "레코드",
          "관측",
          bin ? "사건 확률" : "기대 건수",
          "Pearson 잔차",
          ...(job.exposure ? ["노출량", "단위당 기대 건수"] : []),
        ]}
        rows={ids.map((id, i) => [
          id,
          job.y[i],
          means[i],
          r.pearson[i],
          ...(job.exposure
            ? [job.exposure[i], means[i] / job.exposure[i]]
            : []),
        ])}
      />
      <Method>
        <p>
          로그우도를 최대화합니다. 모형 기반 표준오차, 양측 Wald z 검정, 점근
          신뢰구간을 사용합니다. 반복 관측 사이의 의존성은 반영하지 않습니다.
          사건이 완전히 분리되거나 추정이 수렴하지 않으면 결과를 숨깁니다.
        </p>
      </Method>
    </>
  );
}
function MixedView({
  fit: r,
  job,
  ids,
  label,
  coef,
  observed,
  sample,
}: Common & { fit: MixedFit }) {
  return (
    <>
      {r.second ? (
        <>
          <Metrics
            rows={[
              ["개체 수", r.effects.length],
              ["교차 수준 수", r.second.effects.length],
              ["관측한 조합", r.second.pairs],
              ["잔차분산", r.sigma2],
              [r.reml ? "제한 로그우도" : "로그우도", r.ll],
              ["AIC", r.aic ?? "ML 전용"],
            ]}
          />
          <DataTable
            expand
            name="crossed-variance"
            title="교차 임의 절편의 분산"
            head={["항", "수준 수", "분산", "전체 분산 비율"]}
            rows={[
              [job.primary, r.effects.length, r.variance, r.icc],
              [
                job.secondary,
                r.second.effects.length,
                r.second.variance,
                r.second.icc,
              ],
              [
                "잔차",
                null,
                r.sigma2,
                r.sigma2 / (r.sigma2 + r.variance + r.second.variance),
              ],
            ]}
          />
          <small>
            한 식별자만 같은 두 관측의 상관은 해당 분산 비율입니다. 두 식별자가
            모두 같으면 두 비율을 더합니다.
          </small>
        </>
      ) : (
        <Metrics
          rows={[
            ["개체 수", r.effects.length],
            ["개체 간 분산", r.variance],
            ["잔차분산", r.sigma2],
            ["급내상관 (ICC)", r.icc],
            [r.reml ? "제한 로그우도" : "로그우도", r.ll],
            ["AIC", r.aic ?? "ML 전용"],
          ]}
        />
      )}
      {(!r.variance || r.second?.variance === 0) && (
        <InfoBox>
          분산이 0으로 추정된 임의 절편이 있습니다. 해당 항을 뺀 모형과
          비교하세요.
        </InfoBox>
      )}
      {Math.min(r.effects.length, r.second?.effects.length ?? Infinity) <
        10 && (
        <InfoBox>
          식별자의 수준 수가 적습니다. 분산 성분과 점근 z 검정에 불확실성이
          큽니다.
        </InfoBox>
      )}
      <DataTable
        name="fixed-effects"
        title={"고정효과 / Wald " + label + " 신뢰구간"}
        description="추정한 분산 성분을 고정한 모형 기반 SE입니다."
        head={["변수", "계수", "SE", "z", "양측 p", "하한", "상한"]}
        rows={r.coef.map((c, i) => [
          coef[i],
          c.value,
          c.se,
          c.z,
          pCell(c.prob),
          c.low,
          c.high,
        ])}
        expand
      />
      <DataTable
        name="random-intercepts"
        title={r.second ? job.primary + " / 임의 절편" : "개체별 임의 절편"}
        head={["개체", "관측 수", "절편 편차 (BLUP)", "조건부 SD"]}
        rows={r.effects.map((q) => [q.name, q.n, q.value, q.conditionalSD])}
        expand={!r.second}
      />
      {r.second && (
        <DataTable
          name="crossed-intercepts"
          title={job.secondary + " / 임의 절편"}
          head={["식별자", "관측 수", "절편 편차 (BLUP)", "조건부 SD"]}
          rows={r.second.effects.map((q) => [
            q.name,
            q.n,
            q.value,
            q.conditionalSD,
          ])}
        />
      )}
      <Diagnostics
        {...{ job, observed, sample }}
        labelY="조건부 예측"
        residual="조건부 잔차"
        fit={r.fitted}
        resid={r.resid}
      />
      <DataTable
        name="mixed-predictions"
        title="레코드별 예측"
        head={[
          "레코드",
          ...(r.second ? [job.primary, job.secondary] : ["개체"]),
          "관측",
          "고정효과 예측",
          "조건부 예측",
          "조건부 잔차",
        ]}
        rows={ids.map((id, i) => [
          id,
          job.g[i],
          ...(r.second ? [job.g2[i]] : []),
          job.y[i],
          r.fixed[i],
          r.fitted[i],
          r.resid[i],
        ])}
      />
      <Method>
        <p>
          선형 임의 절편 모형의 분산비를 프로파일 우도로 추정합니다. 고정효과의
          표준오차는 (XᵀV⁻¹X)⁻¹의 대각성분에서 구합니다. 소표본 자유도 보정은
          적용하지 않습니다.
        </p>
        <p>
          임의 절편과 오차는 독립 정규분포, 잔차분산은 동일하다고 가정합니다. 두
          식별자를 지정하면 서로 독립인 두 임의 절편을 추정합니다. 임의 기울기,
          중첩 구조나 시계열 상관이 필요한 자료에는 별도 모형을 사용하세요.
        </p>
      </Method>
    </>
  );
}
function Diagnostics({
  job,
  fit,
  resid,
  observed,
  sample,
  labelY,
  residual,
}: Pick<Common, "job" | "observed" | "sample"> & {
  fit: number[];
  resid: number[];
  labelY: string;
  residual: string;
}) {
  const obs = observed === "observed";
  const step = Math.ceil(fit.length / 1800);
  const points: Pt[] = [];
  for (let i = 0; i < fit.length; i += step)
    points.push(obs ? [job.y[i], fit[i]] : [fit[i], resid[i]]);
  return (
    <>
      <Seg
        label="적합 진단"
        items={[
          ["resid", "잔차 확인"],
          ["observed", "관측과 예측"],
        ]}
        value={observed}
        set={sample}
      />
      <Plot
        title={obs ? "관측과 예측" : "잔차 분포"}
        h={300}
        series={[{ name: obs ? labelY : residual, dots: true, data: points }]}
        labelX={obs ? "관측" : labelY}
        labelY={obs ? labelY : residual}
        filename="residuals"
      />
      {step > 1 && (
        <small>
          그래프는 {step}행마다 한 점씩 표시합니다. 표에 전체 행이 있습니다.
        </small>
      )}
    </>
  );
}
