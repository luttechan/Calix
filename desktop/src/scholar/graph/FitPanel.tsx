import { useEffect, useMemo, useState } from "react";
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

const sample =
  "시간 (s),전압 (V),표준편차\n0,4.94,0.08\n0.5,3.84,0.05\n1,2.78,0.06\n1.5,2.21,0.05\n2,1.67,0.05\n2.5,1.28,0.04\n3,1.05,0.05\n3.5,0.83,0.05\n4,0.66,0.04\n4.5,0.56,0.04\n5,0.45,0.04\n5.5,0.47,0.06\n6,0.35,0.05";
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
  raw: sample,
};
type Result = ReturnType<typeof curveFit>;
export default function FitPanel() {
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
        worker.onmessage = (e) => {
          if (active) reply({ ...e.data, settings: f });
          worker?.terminate();
        };
        worker.onerror = () => {
          if (active)
            reply({
              settings: f,
              error: "추정을 완료할 수 없습니다. 식과 관측 수를 확인하세요.",
            });
          worker?.terminate();
        };
        worker.postMessage(f);
      } catch {
        reply({ settings: f, error: "곡선 맞춤을 시작할 수 없습니다." });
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
          <Panel title="모형">
            <Pick
              label="기본식"
              items={[["", "직접 입력"], ...presets.map(([v]) => v)]}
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
                else
                  document
                    .querySelector<HTMLInputElement>(
                      'input[aria-label="모형 f(x)"]',
                    )
                    ?.focus();
              }}
            />
            <Field
              label="모형 f(x)"
              mono
              value={f.formula}
              set={(s) => set("formula", s)}
              help="x와 매개변수 a, b, c, d, h, k를 사용합니다."
            />
            {spec.ok && (
              <>
                <b>초깃값</b>
                <Fields
                  items={spec.value.params.map((v) => [v as keyof typeof f, v])}
                  fields={f}
                  set={set}
                />
              </>
            )}
          </Panel>
          <Panel
            title="관측값"
            actions={
              <FileBtn
                accept=".csv,.tsv,.txt"
                onFiles={async ([file]) => {
                  const text = await readText(file, 4);
                  observations(text);
                  ask({ text, label: file.name });
                }}
              >
                표 열기
              </FileBtn>
            }
          >
            <Field
              label="x, y, σ (선택)"
              area={8}
              mono
              value={f.raw}
              set={(v) => set("raw", v)}
              help="세 번째 열은 y의 양의 표준편차입니다. 가중치는 1/σ²입니다."
            />
            <Row>
              {source && (
                <Btn
                  onClick={() =>
                    ask({ text: source, label: "함수 비교의 관측값" })
                  }
                >
                  함수 비교에서 가져오기
                </Btn>
              )}
              <Btn
                onClick={() =>
                  ask({ text: sample, label: "전압 감쇠 연습 자료" })
                }
              >
                예제
              </Btn>
            </Row>
            {weighted.ok && weighted.value && (
              <Seg
                label="오차 척도"
                items={[
                  ["yes", "알려진 σ"],
                  ["no", "상대 가중치"],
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
          <Empty>모형을 적합하는 중입니다.</Empty>
        </div>
      ) : (
        <>
          <Panel
            title={fit.weighted ? "가중 비선형 최소제곱" : "비선형 최소제곱"}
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
                추정값을 초깃값으로
              </Btn>
            }
          >
            <TeX math={"y = " + fit.math} />
            <small data-record="fit">
              {fit.estimates
                .map((e) => e.name + " = " + fmt(e.value, 10))
                .join(" / ")}
              {" / "}
              {fit.n}행, 자유도 {fit.df}
            </small>
          </Panel>
          <Metrics
            rows={[
              [
                fit.absoluteSigma
                  ? "χ²"
                  : fit.weighted
                    ? "가중 잔차제곱합"
                    : "잔차제곱합",
                fit.sse,
              ],
              ["RMSE", fit.rmse],
              ["R² (비가중)", fit.r2 ?? "—"],
              ["반복 횟수", fit.log.length - 1],
              ...(fit.goodness !== null
                ? [["적합도 p", fit.goodness] as [string, number]]
                : []),
            ]}
          />
          {fit.condition > 1e5 && (
            <InfoBox>
              감도행렬의 조건수가 큽니다. 변수를 분리하기 어려워 표준오차가 커질
              수 있습니다.
            </InfoBox>
          )}
          <Row className="between">
            <Seg
              label="적합 결과"
              items={[
                ["model", "관측과 적합"],
                ["residual", "잔차"],
                ["cost", "수렴 과정"],
              ]}
              value={which}
              set={choose}
            />
            {which === "model" && (
              <Check label="점별 95% 신뢰구간" checked={band} set={toggle} />
            )}
            {which === "model" && fit.absoluteSigma && (
              <Check label="측정 오차 ±1σ" checked={errors} set={bars} />
            )}
          </Row>
          {which === "model" ? (
            <Plot
              title="곡선 맞춤"
              h={372}
              labelX={fit.labels[0]}
              labelY={fit.labels[1]}
              filename="fit"
              series={[
                {
                  name: "적합",
                  data: fit.curve.map((t) => [t.x, t.y]),
                  weight: 2.5,
                },
                {
                  name: errors && fit.absoluteSigma ? "관측 ±1σ" : "관측",
                  dots: true,
                  errorY:
                    errors && fit.absoluteSigma
                      ? fit.obs.map((t) => t.sigma)
                      : undefined,
                  data: fit.obs.map((t) => [t.x, t.y]),
                },
                ...(band
                  ? ["low", "high"].map((k, i): Line => ({
                      name: i ? "신뢰 상한" : "신뢰 하한",
                      data: fit.curve.map((t) => [t.x, t[k as "low" | "high"]]),
                      dash: true,
                      color: "#709ba0",
                    }))
                  : []),
              ]}
            />
          ) : which === "residual" ? (
            <Plot
              title="잔차"
              labelX={fit.labels[0]}
              labelY={fit.weighted ? "잔차 / σ" : "잔차"}
              series={[
                {
                  name: "잔차",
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
              title="최적화 과정"
              labelX="반복"
              labelY="잔차제곱합"
              series={[
                {
                  name: "목적함수",
                  points: true,
                  data: fit.log.map((t) => [t.i, t.sse]),
                },
              ]}
            />
          )}
          <DataTable
            expand
            name="fit-parameters"
            title="추정값과 95% 신뢰구간"
            head={["모수", "추정", "SE", "하한", "상한"]}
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
            title="관측과 잔차"
            head={[
              fit.labels[0],
              fit.labels[1],
              "적합값",
              "잔차",
              "σ",
              "잔차 / σ",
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
            title="적합 곡선과 점별 구간"
            head={["x", "y", "하한", "상한"]}
            rows={fit.curve.map((t) => [t.x, t.y, t.low, t.high])}
          />
          <DataTable
            name="fit-covariance"
            title="모수 공분산행렬"
            head={["모수", ...fit.params]}
            rows={fit.cov.map((t, i) => [fit.params[i], ...t])}
          />
          <DataTable
            name="fit-log"
            title="반복 이력"
            head={["반복", "목적함수", "감쇠계수", ...fit.params]}
            rows={fit.log.map((t) => [t.i, t.sse, t.lambda, ...t.b])}
          />
        </>
      )}
      <Method>
        <p>
          레벤버그–마쿼트 방법으로 잔차제곱합을 줄입니다. 초기 추정치에 따라
          다른 극솟값에 도달할 수 있습니다. x의 오차는 무시하고 관측 오차는 서로
          독립이라고 가정합니다.
        </p>
        <p>
          알려진 σ는 측정 표준편차를 그대로 사용합니다. 상대 가중치와 비가중
          모형은 잔차로 분산을 추정해 t 임계값을 적용합니다. 계수와 평균 반응의
          구간은 야코비안에 의한 선형 근사입니다. 새 관측값에 대한 예측구간은
          포함하지 않습니다.
        </p>
        <p>
          RMSE와 R²는 모든 점을 같은 비중으로 계산합니다. 알려진 σ와 정규 오차를
          가정할 때 적합도 p는 χ² 상측 확률입니다.
        </p>
      </Method>
      {next && (
        <Dialog
          title="관측 자료 교체"
          close={() => ask(null)}
          actions={
            <>
              <Btn onClick={() => ask(null)}>취소</Btn>
              <Btn
                look="primary"
                onClick={() => {
                  if (next.text === sample) change(fitDefaults);
                  else set("raw", next.text);
                  ask(null);
                }}
              >
                교체
              </Btn>
            </>
          }
        >
          <b>{next.label}</b>
          <pre>{next.text.split(/\r?\n/).slice(0, 5).join("\n")}</pre>
          <p>
            곡선 맞춤의 관측값{next.text === sample ? "과 모형" : ""}을
            바꿉니다.
          </p>
        </Dialog>
      )}
    </Split>
  );
}
