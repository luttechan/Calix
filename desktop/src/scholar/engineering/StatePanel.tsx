import { tx } from "../labels";
import {
  Panel,
  Split,
  Fields,
  Seg,
  Field,
  Pick,
  Metrics,
  Method,
  Reset,
  InfoBox,
  DataTable,
  Check,
  Result,
  TeX,
  useFields,
  useCell,
} from "../kit";
import { Plot } from "../plot";
import { controls, simulate } from "./state";
import { type Pt } from "../math/numeric";
function matrixRows(a: number[][], title: string, name: string) {
  return (
    <DataTable
      key={name}
      title={title}
      name={name}
      head={[tx("행"), ...a[0].map((_, i) => String(i + 1))]}
      rows={a.map((t, i) => [i + 1, ...t])}
    />
  );
}
const label = (prefix: string, n: number) =>
  Array.from({ length: n }, (_, i) => prefix + String(i + 1));
export function StatePanel() {
  const [d, set, load] = useFields("state", controls[0]);
  const [feedback, toggle] = useCell("feedbackEnabled", false);
  const [rel, adjust] = useCell("rankThreshold", "1e-10");
  const [plot, show] = useCell("stateChart", "y");
  const keys = ["a", "b", "c", "d"] as const;
  return (
    <Split
      side={333}
      controls={
        <>
          <Panel
            title={tx("상태방정식")}
            actions={
              <Reset
                onClick={() => {
                  load(controls[0]);
                  toggle(false);
                  adjust("1e-10");
                }}
              />
            }
          >
            <Pick
              label={tx("예제")}
              value={String(
                controls.findIndex(
                  (v) => JSON.stringify(v) === JSON.stringify(d),
                ),
              )}
              items={[
                ["-1", tx("직접 입력")],
                ...controls.map((v, i) => [String(i), v.name] as const),
              ]}
              set={(s) => {
                if (+s >= 0) {
                  load(controls[+s]);
                  toggle(false);
                }
              }}
            />
            <Seg
              label={tx("시간 기준")}
              items={[
                ["ct", tx("연속 시간")],
                ["dt", tx("이산 시간")],
              ]}
              value={d.domain}
              set={(s) => set("domain", s)}
            />
            <div className="grid-2">
              {keys.map((k, i) => (
                <Field
                  key={k}
                  mono
                  area={3}
                  label={[tx("A 상태"), tx("B 입력"), tx("C 출력"), tx("D 직달")][i]}
                  value={d[k]}
                  set={(s) => set(k, s)}
                />
              ))}
            </div>
            <Field
              label={tx("초기 상태 x₀")}
              value={d.init}
              set={(v) => set("init", v)}
              mono
            />
            <Field
              label={tx("기준 입력 r")}
              value={d.u}
              set={(v) => set("u", v)}
              mono
              area={2}
              help={tx("입력마다 한 줄씩 씁니다. t는 초, n은 0부터 시작하는 표본 번호입니다.")}
            />
            <Check label={tx("상태 피드백 적용")} checked={feedback} set={toggle} />
            {feedback && (
              <Field
                label={tx("피드백 행렬 K")}
                mono
                area={2}
                value={d.k}
                set={(s) => set("k", s)}
              />
            )}
            <Fields
              fields={d}
              items={[
                ["sample", tx("표본 간격"), "s"],
                ["steps", tx("분할 수")],
              ]}
              set={set}
            />
            <Field mono label={tx("랭크 판정 상대 문턱")} value={rel} set={adjust} />
          </Panel>
          <Method title={tx("행렬 크기")}>
            <p>
              {tx("상태 n개, 입력 m개, 출력 p개일 때 A는 n×n, B는 n×m, C는 p×n, D는 p×m, K는 m×n입니다. 상태는 최대 10개, 입출력은 각각 최대 5개입니다.")}
            </p>
          </Method>
        </>
      }
    >
      <Result calc={() => simulate(d, feedback, rel)}>
        {(v) => {
          const which =
            plot === "x"
              ? "x"
              : plot === "u"
                ? "u"
                : plot === "ref"
                  ? "ref"
                  : "y";
          const target =
            which === "x"
              ? tx("상태")
              : which === "y"
                ? tx("출력")
                : which === "u"
                  ? tx("실제 입력")
                  : tx("기준 입력");
          const q = v.reachable,
            z = v.observable;
          return (
            <>
              <Panel
                title={
                  feedback ? tx("상태 피드백을 적용한 계") : tx("개루프 상태공간 모형")
                }
              >
                <TeX
                  math={
                    (v.continuous
                      ? "\\dot{x}(t) = A x(t) + B u(t)"
                      : "x_{n+1}=A x_n+B u_n") +
                    ",\\quad y=Cx+Du,\\quad u=r" +
                    (feedback ? "-Kx" : "")
                  }
                />
                <Metrics
                  rows={[
                    [tx("상태"), v.n],
                    [tx("입력 / 출력"), v.m + " / " + v.r],
                    [tx("내부 안정성"), v.stability],
                    [tx("제어 가능 랭크"), q.rank + " / " + v.n],
                    [tx("관측 가능 랭크"), z.rank + " / " + v.n],
                  ]}
                />
              </Panel>
              {v.stopped && (
                <InfoBox>
                  {tx("수치 한도를 넘어 응답을 중간까지 표시합니다. 표본 간격과 극점을 확인하세요.")}
                </InfoBox>
              )}
              {(q.condition > 1e7 || z.condition > 1e7) && (
                <InfoBox>
                  {tx("랭크가 부족하거나 조건수가 큽니다. 상태 단위를 조정하고 특잇값을 확인하세요.")}
                </InfoBox>
              )}
              <Seg
                label={tx("응답 종류")}
                value={plot}
                set={show}
                items={[
                  ["y", tx("출력")],
                  ["x", tx("상태")],
                  ["u", tx("실제 입력")],
                  ["ref", tx("기준 입력")],
                ]}
              />
              <Plot
                title={tx("{0}의 시간 응답", target)}
                filename="state-response"
                labelX={tx("시간 (s)")}
                labelY={target}
                h={338}
                series={v.trace[0][which].map((_, j) => ({
                  name: (which === "ref" ? "r" : which) + (j + 1),
                  points: !v.continuous && v.trace.length <= 450,
                  data: v.trace.map((t) => [t.t, t[which][j]] as Pt),
                }))}
              />
              <DataTable
                title={tx("극점")}
                name="poles"
                head={[tx("실수부"), tx("허수부"), tx("크기"), tx("고유쌍 잔차")]}
                rows={v.poles.map((t) => [t.re, t.im, t.mag, t.error])}
                expand
              />
              <DataTable
                title={tx("시간 응답")}
                name="response"
                head={[
                  "t",
                  ...label("r", v.m),
                  ...label("u", v.m),
                  ...label("x", v.n),
                  ...label("y", v.r),
                ]}
                rows={v.trace.map((t) => [
                  t.t,
                  ...t.ref,
                  ...t.u,
                  ...t.x,
                  ...t.y,
                ])}
              />
              <DataTable
                title={tx("랭크 진단")}
                name="singular-values"
                head={[tx("번호"), tx("제어 특잇값"), tx("관측 특잇값")]}
                rows={q.s.map((s, i) => [i + 1, s, z.s[i]])}
              />
              {matrixRows(q.matrix, tx("제어 가능성 행렬"), "controllability")}
              {matrixRows(z.matrix, tx("관측 가능성 행렬"), "observability")}
              {matrixRows(v.Ad, tx("이산 상태행렬 A"), "Ad")}
              {matrixRows(v.Bd, tx("이산 입력행렬 B"), "Bd")}
              {matrixRows(v.C, tx("출력행렬 C"), "C")}
              {matrixRows(v.D, tx("직달행렬 D"), "D")}
              <Method>
                <p>
                  {tx("연속계는 기준 입력을 표본 사이에 고정하고 확장행렬의 지수함수로 이산화합니다. 상태 피드백을 켜면 먼저 A−BK와 C−DK를 구합니다. 이산계의 표본 간격은 입력 시각에만 적용합니다.")}
                </p>
                <p>
                  {tx("극점과 랭크는 입력한 시간 기준에서 구합니다. 연속계의 점근 안정 조건은 모든 극점의 실수부가 음수인 경우, 이산계의 조건은 크기가 1 미만인 경우입니다. 경계 근처의 중복 극점은 별도 검토가 필요합니다.")}
                </p>
                <p>
                  {tx("최대 특잇값에 상대 문턱을 곱해 수치 랭크를 구합니다. 고차계에서는 스케일에 민감합니다. 그래프의 선은 표본을 이은 것입니다.")}
                </p>
              </Method>
            </>
          );
        }}
      </Result>
    </Split>
  );
}
