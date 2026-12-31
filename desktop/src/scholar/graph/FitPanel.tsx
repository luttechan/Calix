import { tx, txSuffix, primeWorker } from "../labels";
import { useEffect, useMemo, useRef, useState } from "react";
import { Replace } from "lucide-react";
import {
  Pick,
  Panel,
  Row,
  Split,
  Btn,
  Field,
  Fields,
  Seg,
  Check,
  DataTable,
  FileBtn,
  Dialog,
  Metrics,
  Empty,
  InfoBox,
  Method,
  TeX,
  useCell,
  useFields,
  useLab,
} from "../kit";
import { Plot, type Line } from "../plot";
import { readText } from "../io";
import { attempt, fmt } from "../math/numeric";
import { fitSpec, observations, type curveFit } from "./fit";

const sample = () => tx("시간 (s),전압 (V),표준편차") +
  "\n0,4.94,0.08\n0.5,3.84,0.05\n1,2.78,0.06\n1.5,2.21,0.05\n2,1.67,0.05\n2.5,1.28,0.04\n3,1.05,0.05\n3.5,0.83,0.05\n4,0.66,0.04\n4.5,0.56,0.04\n5,0.45,0.04\n5.5,0.47,0.06\n6,0.35,0.05";
const presets = [
  ["선형", "a*x+b", "1", "0"],
  ["이차", "a*x^2+b*x+c", "1", "0", "0"],
  ["지수 감쇠", "a*exp(-b*x)+c", "5", ".6", ".1"],
  ["포화", "a*(1-exp(-b*x))", "1", "1"],
  ["가우스", "a*exp(-((x-b)/c)^2/2)+d", "1", "0", "1", "0"],
  ["로지스틱", "a/(1+exp(-b*(x-c)))+d", "1", "1", "0", "0"],
];
export const fitDefaults = {
  formula: presets[2][1],
  a: "5",
  b: ".6",
  c: ".1",
  d: "0",
  h: "1",
  k: "1",
  absolute: "yes",
  get raw() { return sample(); },
};
type Result = ReturnType<typeof curveFit>;
export default function FitPanel() {
  const formulaInput = useRef<HTMLInputElement>(null);
  const [f, set, change] = useFields("fit", fitDefaults);
  const [band, toggle] = useCell("ciBand", true);
  const [errors, bars] = useCell("fitBars", true);
  const [which, choose] = useCell("fitDisplay", "model");
  const [next, ask] = useState<{ text: string; label: string } | null>(null);
  const { project } = useLab();
  const source =
    typeof project.data["graph.observed"] === "string"
      ? project.data["graph.observed"]
      : "";
  const [answer, reply] = useState<{
    settings: typeof f;
    error?: string;
    result?: Result;
  } | null>(null);
  const spec = useMemo(() => attempt(() => fitSpec(f.formula)), [f.formula]);
  const weighted = useMemo(
    () => attempt(() => observations(f.raw).weighted),
    [f.raw],
  );
  useEffect(() => {
    if (!spec.ok || !weighted.ok) return;
    let worker: Worker | undefined,
      active = true;
    const t = setTimeout(() => {
      try {
        worker = new Worker(new URL("./fit.worker.ts", import.meta.url), {
          type: "module",
        });
        primeWorker(worker);
        worker.onmessage = (e) => {
          if (active) reply({ ...e.data, settings: f });
          worker?.terminate();
        };
        worker.onerror = () => {
          if (active)
            reply({
              settings: f,
              error: tx("추정을 완료할 수 없습니다. 식과 관측 수를 확인하세요."),
            });
          worker?.terminate();
        };
        worker.postMessage(f);
      } catch {
        reply({ settings: f, error: tx("곡선 맞춤을 시작할 수 없습니다.") });
      }
    }, 220);
    return () => {
      active = false;
      clearTimeout(t);
      worker?.terminate();
    };
  }, [f, spec, weighted]);
  const r = answer?.settings === f ? answer : undefined,
    fit = r?.result;
  const error = !spec.ok
    ? spec.error
    : !weighted.ok
      ? weighted.error
      : r?.error;
  return (
    <Split
      controls={
        <>
          <Panel title={tx("모형")}>
            <Pick
              label={tx("기본식")}
              items={[["", tx("직접 입력")], ...presets.map(([v]) => [v, tx(v)] as const)]}
              value={presets.find((v) => v[1] === f.formula)?.[0] ?? ""}
              set={(name) => {
                const p = presets.find((v) => v[0] === name);
                if (p)
                  change({
                    formula: p[1],
                    a: p[2],
                    b: p[3],
                    c: p[4] ?? "0",
                    d: p[5] ?? "0",
                  });
                else formulaInput.current?.focus();
              }}
            />
            <Field
              label={tx("모형 f(x)")}
              inputRef={formulaInput}
              mono
              value={f.formula}
              set={(s) => set("formula", s)}
              help={tx("x와 매개변수 a, b, c, d, h, k를 사용합니다.")}
            />
            {spec.ok && (
              <>
                <b>{tx("초깃값")}</b>
                <Fields
                  items={spec.value.params.map((v) => [v as keyof typeof f, v])}
                  fields={f}
                  set={set}
                />
              </>
            )}
          </Panel>
          <Panel
            title={tx("관측값")}
            actions={
              <FileBtn
                accept=".csv,.tsv,.txt"
                onFiles={async ([file]) => {
                  const text = await readText(file, 4);
                  observations(text);
                  ask({ text, label: file.name });
                }}
              >
                {tx("표 열기")}
              </FileBtn>
            }
          >
            <Field
              label={tx("x, y, σ (선택)")}
              area={8}
              mono
              value={f.raw}
              set={(v) => set("raw", v)}
              help={tx("세 번째 열은 y의 양의 표준편차입니다. 가중치는 1/σ²입니다.")}
            />
            <Row>
              {source && (
                <Btn
                  onClick={() =>
                    ask({ text: source, label: tx("함수 비교의 관측값") })
                  }
                >
                  {tx("함수 비교에서 가져오기")}
                </Btn>
              )}
              <Btn
                onClick={() =>
                  ask({ text: sample(), label: tx("전압 감쇠 연습 자료") })
                }
              >
                {tx("예제")}
              </Btn>
            </Row>
            {weighted.ok && weighted.value && (
              <Seg
                label={tx("오차 척도")}
                items={[
                  ["yes", tx("알려진 σ")],
                  ["no", tx("상대 가중치")],
                ]}
                value={f.absolute}
                set={(s) => set("absolute", s)}
              />
            )}
          </Panel>
        </>
      }
    >
      {error ? (
        <InfoBox error>{error}</InfoBox>
      ) : !fit ? (
        <div aria-busy="true">
          <Empty>{tx("모형을 적합하는 중입니다.")}</Empty>
        </div>
      ) : (
        <>
          <Panel
            title={fit.weighted ? tx("가중 비선형 최소제곱") : tx("비선형 최소제곱")}
            actions={
              <Btn
                icon={<Replace />}
                onClick={() =>
                  change(
                    Object.fromEntries(
                      fit.estimates.map((e) => [e.name, String(e.value)]),
                    ),
                  )
                }
              >
                {tx("추정값을 초깃값으로")}
              </Btn>
            }
          >
            <TeX math={"y = " + fit.math} />
            <small data-record="fit">
              <bdi dir="ltr">{fit.estimates
                .map((e) => e.name + " = " + fmt(e.value, 10))
                .join(" / ")}</bdi>
              {" / "}
              {fit.n}{txSuffix("행, 자유도")} {fit.df}
            </small>
          </Panel>
          <Metrics
            rows={[
              [
                fit.absoluteSigma
                  ? "χ²"
                  : fit.weighted
                    ? tx("가중 잔차제곱합")
                    : tx("잔차제곱합"),
                fit.sse,
              ],
              ["RMSE", fit.rmse],
              [tx("R² (비가중)"), fit.r2 ?? "—"],
              [tx("반복 횟수"), fit.log.length - 1],
              ...(fit.goodness !== null
                ? [[tx("적합도 p"), fit.goodness] as [string, number]]
                : []),
            ]}
          />
          {fit.condition > 1e5 && (
            <InfoBox>
              {tx("감도행렬의 조건수가 큽니다. 변수를 분리하기 어려워 표준오차가 커질 수 있습니다.")}
            </InfoBox>
          )}
          <Row className="between">
            <Seg
              label={tx("적합 결과")}
              items={[
                ["model", tx("관측과 적합")],
                ["residual", tx("잔차")],
                ["cost", tx("수렴 과정")],
              ]}
              value={which}
              set={choose}
            />
            {which === "model" && (
              <Check label={tx("점별 95% 신뢰구간")} checked={band} set={toggle} />
            )}
            {which === "model" && fit.absoluteSigma && (
              <Check label={tx("측정 오차 ±1σ")} checked={errors} set={bars} />
            )}
          </Row>
          {which === "model" ? (
            <Plot
              title={tx("곡선 맞춤")}
              h={372}
              labelX={fit.labels[0]}
              labelY={fit.labels[1]}
              filename="fit"
              series={[
                {
                  name: tx("적합"),
                  data: fit.curve.map((t) => [t.x, t.y]),
                  weight: 2.5,
                },
                {
                  name: errors && fit.absoluteSigma ? tx("관측 ±1σ") : tx("관측"),
                  dots: true,
                  errorY:
                    errors && fit.absoluteSigma
                      ? fit.obs.map((t) => t.sigma)
                      : undefined,
                  data: fit.obs.map((t) => [t.x, t.y]),
                },
                ...(band
                  ? ["low", "high"].map((k, i): Line => ({
                      name: i ? tx("신뢰 상한") : tx("신뢰 하한"),
                      data: fit.curve.map((t) => [t.x, t[k as "low" | "high"]]),
                      dash: true,
                      color: "#709ba0",
                    }))
                  : []),
              ]}
            />
          ) : which === "residual" ? (
            <Plot
              title={tx("잔차")}
              labelX={fit.labels[0]}
              labelY={fit.weighted ? tx("잔차 / σ") : tx("잔차")}
              series={[
                {
                  name: tx("잔차"),
                  dots: true,
                  data: fit.obs.map((t) => [t.x, t.weighted]),
                },
                {
                  name: "0",
                  dash: true,
                  data: [
                    [fit.curve[0].x, 0],
                    [fit.curve.at(-1)!.x, 0],
                  ],
                },
              ]}
            />
          ) : (
            <Plot
              title={tx("최적화 과정")}
              labelX={tx("반복")}
              labelY={tx("잔차제곱합")}
              series={[
                {
                  name: tx("목적함수"),
                  points: true,
                  data: fit.log.map((t) => [t.i, t.sse]),
                },
              ]}
            />
          )}
          <DataTable
            expand
            name="fit-parameters"
            title={tx("추정값과 95% 신뢰구간")}
            head={[tx("모수"), tx("추정"), "SE", tx("하한"), tx("상한")]}
            rows={fit.estimates.map((t) => [
              t.name,
              t.value,
              t.se,
              t.low,
              t.high,
            ])}
          />
          <DataTable
            name="fit-data"
            title={tx("관측과 잔차")}
            head={[
              fit.labels[0],
              fit.labels[1],
              tx("적합값"),
              tx("잔차"),
              "σ",
              tx("잔차 / σ"),
            ]}
            rows={fit.obs.map((o) => [
              o.x,
              o.y,
              o.expected,
              o.residual,
              fit.weighted ? o.sigma : null,
              fit.weighted ? o.weighted : null,
            ])}
          />
          <DataTable
            name="fit-curve"
            title={tx("적합 곡선과 점별 구간")}
            head={["x", "y", tx("하한"), tx("상한")]}
            rows={fit.curve.map((t) => [t.x, t.y, t.low, t.high])}
          />
          <DataTable
            name="fit-covariance"
            title={tx("모수 공분산행렬")}
            head={[tx("모수"), ...fit.params]}
            rows={fit.cov.map((t, i) => [fit.params[i], ...t])}
          />
          <DataTable
            name="fit-log"
            title={tx("반복 이력")}
            head={[tx("반복"), tx("목적함수"), tx("감쇠계수"), ...fit.params]}
            rows={fit.log.map((t) => [t.i, t.sse, t.lambda, ...t.b])}
          />
        </>
      )}
      <Method>
        <p>
          {tx("레벤버그–마쿼트 방법으로 잔차제곱합을 줄입니다. 초기 추정치에 따라 다른 극솟값에 도달할 수 있습니다. x의 오차는 무시하고 관측 오차는 서로 독립이라고 가정합니다.")}
        </p>
        <p>
          {tx("알려진 σ는 측정 표준편차를 그대로 사용합니다. 상대 가중치와 비가중 모형은 잔차로 분산을 추정해 t 임계값을 적용합니다. 계수와 평균 반응의 구간은 야코비안에 의한 선형 근사입니다. 새 관측값에 대한 예측구간은 포함하지 않습니다.")}
        </p>
        <p>
          {tx("RMSE와 R²는 모든 점을 같은 비중으로 계산합니다. 알려진 σ와 정규 오차를 가정할 때 적합도 p는 χ² 상측 확률입니다.")}
        </p>
      </Method>
      {next && (
        <Dialog
          title={tx("관측 자료 교체")}
          close={() => ask(null)}
          actions={
            <>
              <Btn onClick={() => ask(null)}>{tx("취소")}</Btn>
              <Btn
                look="primary"
                onClick={() => {
                  if (next.text === sample()) change(fitDefaults);
                  else set("raw", next.text);
                  ask(null);
                }}
              >
                {tx("교체")}
              </Btn>
            </>
          }
        >
          <b>{next.label}</b>
          <pre>{next.text.split(/\r?\n/).slice(0, 5).join("\n")}</pre>
          <p>
            {next.text === sample() ? tx("곡선 맞춤의 관측값과 모형을 바꿉니다.") : tx("곡선 맞춤의 관측값을 바꿉니다.")}
          </p>
        </Dialog>
      )}
    </Split>
  );
}
