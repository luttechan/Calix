import {
  Panel,
  Row,
  Field,
  Fields,
  Split,
  Result,
  Metrics,
  DataTable,
  Method,
  InfoBox,
  Pick,
  TeX,
  Seg,
  useFields,
  useCell,
  Reset,
  type Tool,
} from "../kit";
import { integer, number } from "../math/numeric";
import { interval, scalar } from "../math/input";
import { SyntaxHelp } from "../math/syntax-help";
import { Plot } from "../plot";
import { solveSystem, minimize } from "./methods";
import { Calculus, Zeros, Series } from "./Calculus";
import Algebra from "./AlgebraPanel";
const presets = [
  {
    title: "조화 진동",
    n: "2",
    x: "1",
    y: "0",
    z: "0",
    w: "0",
    a: "1",
    b: "0",
    c: "0",
    fx: "y",
    fy: "-a*x",
    fz: "0",
    fw: "0",
    lo: "0",
    hi: "4pi",
    steps: "600",
  },
  {
    title: "로지스틱 성장",
    n: "1",
    x: "1",
    y: "0",
    z: "0",
    w: "0",
    a: "1.3",
    b: "50",
    c: "0",
    fx: "a*x*(1-x/b)",
    fy: "0",
    fz: "0",
    fw: "0",
    lo: "0",
    hi: "10",
    steps: "400",
  },
  {
    title: "로트카 볼테라",
    n: "2",
    x: "12",
    y: "5",
    z: "0",
    w: "0",
    a: "1.1",
    b: "0.4",
    c: "0.1",
    fx: "a*x-b*x*y",
    fy: "c*x*y-.4*y",
    fz: "0",
    fw: "0",
    lo: "0",
    hi: "28",
    steps: "800",
  },
  {
    title: "로렌츠 계",
    n: "3",
    x: "1",
    y: "1",
    z: "1",
    w: "0",
    a: "10",
    b: "28",
    c: "8/3",
    fx: "a*(y-x)",
    fy: "x*(b-z)-y",
    fz: "x*y-c*z",
    fw: "0",
    lo: "0",
    hi: "16",
    steps: "4000",
  },
  {
    title: "감쇠 이중 진동자",
    n: "4",
    x: "1",
    y: "0",
    z: "0",
    w: "0",
    a: "1",
    b: ".3",
    c: ".1",
    fx: "y",
    fy: "-a*x+b*(z-x)-c*y",
    fz: "w",
    fw: "-a*z+b*(x-z)-c*w",
    lo: "0",
    hi: "30",
    steps: "1000",
  },
];
const variables = ["x", "y", "z", "w"] as const;
function Dynamics() {
  const [d, set, patch] = useFields("ode", presets[0]);
  const [algorithm, method] = useCell("ode-method", "fixed");
  const [tol, adjust] = useFields("ode-tol", { abs: "1e-10", rel: "1e-7" });
  const adaptive = algorithm === "adapt";
  const [plane, select] = useCell("plane", "0,1");
  const n = ["1", "2", "3", "4"].includes(d.n) ? +d.n : 2,
    keys = variables.slice(0, n);
  const inputs = keys.map((v) => d[("f" + v) as "fx" | "fy" | "fz" | "fw"]);
  const planes = keys.flatMap((v, i) =>
    keys.flatMap((z, j) =>
      i < j ? [[i + "," + j, v + " – " + z] as const] : [],
    ),
  );
  const display = planes.find((p) => p[0] === plane)?.[0] || "0,1";
  const [x, y] = display.split(",").map(Number);
  return (
    <Split
      side={340}
      controls={
        <>
          <Panel
            title="초기값 문제"
            actions={<Reset onClick={() => patch(presets[0])} />}
          >
            <Pick
              label="예제"
              items={[
                ["-1", "직접 입력"],
                ...presets.map((p, i) => [String(i), p.title] as const),
              ]}
              value={String(
                presets.findIndex(
                  (p) => JSON.stringify(p) === JSON.stringify(d),
                ),
              )}
              set={(v) => {
                if (+v >= 0) patch(presets[+v]);
              }}
            />
            <Seg
              label="상태 변수 수"
              items={["1", "2", "3", "4"].map((i) => [i, i + "변수"])}
              value={d.n}
              set={(v) => set("n", v)}
            />
            {keys.map((k, i) => (
              <Row key={k}>
                <Field
                  mono
                  label={"d" + k + "/dt"}
                  style={{ flex: 2 }}
                  value={inputs[i]}
                  set={(v) => set(("f" + k) as "fx" | "fy" | "fz" | "fw", v)}
                />
                <Field
                  label={k + " 초기값"}
                  mono
                  style={{ flex: 1 }}
                  value={d[k]}
                  set={(v) => set(k, v)}
                />
              </Row>
            ))}
            <Fields
              fields={d}
              set={set}
              columns={3}
              items={[
                ["a", "a"],
                ["b", "b"],
                ["c", "c"],
              ]}
            />
            <Fields
              fields={d}
              set={set}
              items={[
                ["lo", "시작 t"],
                ["hi", "끝 t"],
              ]}
            />
            <Seg
              label="적분 방법"
              items={[
                ["fixed", "고정 RK4"],
                ["adapt", "적응 RK45"],
              ]}
              value={algorithm}
              set={method}
            />
            <Field
              label={adaptive ? "최소 분할 수" : "기본 분할 수"}
              value={d.steps}
              mono
              set={(v) => set("steps", v)}
              help={
                adaptive
                  ? "허용 오차에 따라 더 잘게 나눕니다."
                  : "2 ~ 10,000. 그래프에는 두 배로 세분한 계산값을 사용합니다."
              }
            />
            {adaptive && (
              <Fields
                fields={tol}
                set={adjust}
                items={[
                  ["rel", "상대 허용 오차"],
                  ["abs", "절대 허용 오차"],
                ]}
              />
            )}
          </Panel>
          <SyntaxHelp />
        </>
      }
    >
      <Result
        calc={() =>
          solveSystem(
            inputs,
            keys.map((v) => scalar(d[v])),
            ...interval(d.lo, d.hi, "시간"),
            integer(number(d.steps), 2, 10000),
            { a: scalar(d.a), b: scalar(d.b), c: scalar(d.c) },
            adaptive
              ? { abs: scalar(tol.abs), rel: scalar(tol.rel) }
              : undefined,
          )
        }
      >
        {(r) => (
          <>
            <Metrics
              rows={keys.map((k, i) => [k + " 마지막 값", r.end.v[i]])}
            />
            <Plot
              series={keys.map((name, i) => ({
                name,
                data: r.points.map((p) => [p.t, p.v[i]]),
              }))}
              labelX="t"
              labelY="상태"
              title="시간 응답"
              filename="ode-time"
            />
            {n > 1 && (
              <Panel
                title="위상 평면"
                actions={
                  <Pick
                    compact
                    label="투영 축"
                    value={display}
                    set={select}
                    items={planes}
                  />
                }
              >
                <Plot
                  title={keys[x] + "(t), " + keys[y] + "(t)"}
                  labelX={keys[x]}
                  labelY={keys[y]}
                  series={[
                    {
                      name: "상태 궤적",
                      data: r.points.map((p) => [p.v[x], p.v[y]]),
                    },
                  ]}
                  marks={[
                    { p: [r.points[0].v[x], r.points[0].v[y]], text: "시작" },
                  ]}
                  filename="phase"
                />
              </Panel>
            )}
            {r.adaptive ? (
              <Metrics
                rows={[
                  ["채택 / 기각", r.accepted + " / " + r.rejected],
                  ["최소 간격", r.minStep],
                  ["최대 국소 오차", r.maxError],
                  ["최대 오차비", r.peakRatio],
                  ["우변 계산", r.calls, "회"],
                ]}
              />
            ) : (
              <Metrics
                rows={[
                  ["최대 오차 추정", r.maxError],
                  ["종점 오차 추정", r.end.error],
                ]}
              />
            )}
            <DataTable
              title="시간별 상태"
              head={["t", ...keys, "오차 추정"]}
              name="ode"
              rows={r.points.map((p) => [p.t, ...p.v, p.error])}
            />
            {r.adaptive ? (
              <Method open title="Dormand–Prince 5(4)">
                <p>
                  한 걸음마다 5차 해와 4차 해를 비교합니다. 성분별 오차를 절대
                  허용 오차와 상대 허용 오차 곱의 합으로 나눕니다. 가장 큰 비가
                  1 이하이면 그 간격을 채택합니다.
                </p>
                <TeX
                  math={
                    "\\max_i \\frac{|e_i|}{a_{tol}+r_{tol}\\max(|y_i|, |y_i^{new}|)} \\leq 1"
                  }
                />
                <p>
                  표의 오차 추정은 한 단계에서 구한 성분별 국소 오차의 최대
                  절댓값입니다. 전체 구간에 누적된 오차는 별도로 확인하세요.
                  강성 문제에는 적합하지 않습니다.
                </p>
              </Method>
            ) : (
              <Method title="고정 간격 4차 룽게 쿠타" open>
                <p>
                  분할 수 N과 2N에서 각 상태 변수의 차이를 구하고, 시점별 최대
                  절댓값을 15로 나눈 값을 오차 추정으로 표시합니다. 매끄러운
                  비강성 문제의 수렴 범위에서 사용하는 값입니다. 단위가 다른
                  변수의 오차를 직접 비교할 때는 주의하세요. 강성 문제와
                  혼돈계의 장시간 예측에는 적합하지 않습니다.
                </p>
              </Method>
            )}
          </>
        )}
      </Result>
    </Split>
  );
}
function Optimization() {
  const base = {
    raw: "(1-x)^2+100(y-x^2)^2",
    x: "-1.2",
    y: "1",
    n: "200",
    tol: "1e-7",
  };
  const [d, set, patch] = useFields("minimum", base);
  return (
    <Split
      controls={
        <>
          <Panel
            title="비제약 최적화"
            actions={<Reset onClick={() => patch(base)} />}
          >
            <Field
              label="목적함수 f(x, y)"
              area={3}
              value={d.raw}
              mono
              set={(v) => set("raw", v)}
            />
            <Fields
              fields={d}
              set={set}
              items={[
                ["x", "시작 x"],
                ["y", "시작 y"],
                ["n", "반복 한도"],
                ["tol", "기울기 문턱"],
              ]}
            />
          </Panel>
          <SyntaxHelp />
        </>
      }
    >
      <Result
        calc={() =>
          minimize(
            d.raw,
            [scalar(d.x), scalar(d.y)],
            number(d.n),
            scalar(d.tol),
          )
        }
      >
        {(r) => {
          const h = r.hessian;
          return (
            <>
              <Metrics
                rows={[
                  ["x", r.p[0]],
                  ["y", r.p[1]],
                  ["f(x, y)", r.z],
                  ["반복", r.path.length - 1, "회"],
                ]}
              />
              <InfoBox>
                {r.reason}.{" "}
                {h.ok
                  ? h.value.lo > 1e-7
                    ? "추정 헤시안은 양의 정부호입니다."
                    : h.value.lo < 0 && h.value.hi > 0
                      ? "헤시안의 고유값 부호가 다릅니다. 안장점일 수 있습니다."
                      : "최솟값 여부를 확정할 수 없습니다."
                  : "헤시안을 추정하지 못했습니다."}
              </InfoBox>
              <Plot
                title="반복 경로"
                series={[
                  {
                    name: "BFGS",
                    data: r.path.map((p) => p.p),
                    points: true,
                    weight: 2.4,
                  },
                ]}
                marks={[
                  { p: r.path[0].p, text: "시작" },
                  { p: r.p, text: "마지막" },
                ]}
                filename="optimization"
              />
              <Plot
                title="수렴 경과"
                labelX="반복"
                labelY="log₁₀ ‖∇f‖₂"
                h={246}
                series={[
                  {
                    name: "기울기 크기",
                    data: r.path.map((p, i) => [
                      i,
                      p.gradient ? Math.log10(p.gradient) : NaN,
                    ]),
                  },
                ]}
                filename="convergence"
              />
              {h.ok && (
                <Metrics
                  rows={[
                    ["헤시안 최소 고유값", h.value.lo],
                    ["최대 고유값", h.value.hi],
                    ["기울기 크기", r.path.at(-1)!.gradient],
                  ]}
                />
              )}
              <DataTable
                name="minimize"
                title="수렴 이력"
                head={["k", "x", "y", "f", "기울기 크기", "스텝 길이"]}
                rows={r.path.map((q, i) => [
                  i,
                  ...q.p,
                  q.z,
                  q.gradient,
                  q.step,
                ])}
              />
              <Method>
                <p>
                  중앙 차분 기울기, BFGS 역헤시안 갱신과 아르미호 조건의 후퇴 선
                  탐색을 사용합니다. 국소 정지점 탐색으로, 시작점에 따라 결과가
                  다릅니다. 종점의 곡률은 이차 차분 추정값입니다.
                </p>
              </Method>
            </>
          );
        }}
      </Result>
    </Split>
  );
}
export default {
  tabs: [
    {
      id: "calculus",
      title: "미적분",
      detail: "도함수와 수치 미분을 대조하고 구간의 정적분을 구합니다.",
    },
    {
      id: "roots",
      title: "방정식",
      detail: "구간 탐색, 이분법, 뉴턴법의 잔차와 수렴 과정을 비교합니다.",
    },
    {
      id: "matrix",
      title: "선형대수",
      detail: "연립방정식, 최소제곱, 특잇값 분해(SVD), 고유값과 유사역행렬",
    },
    {
      id: "series",
      title: "급수",
      detail: "푸리에 급수와 테일러 다항식의 전개 계수와 오차를 살핍니다.",
    },
    {
      id: "ode",
      title: "미분방정식",
      detail: "연립 초기값 문제, RK4와 적응 RK45, 위상 평면과 국소 오차",
    },
    {
      id: "optim",
      title: "최적화",
      detail: "두 변수의 비선형 목적함수에서 BFGS 하강 경로를 추적합니다.",
    },
  ],
  Panel: ({ tab }) =>
    tab === "matrix" ? (
      <Algebra />
    ) : tab === "roots" ? (
      <Zeros />
    ) : tab === "series" ? (
      <Series />
    ) : tab === "ode" ? (
      <Dynamics />
    ) : tab === "optim" ? (
      <Optimization />
    ) : (
      <Calculus />
    ),
} satisfies Tool;
