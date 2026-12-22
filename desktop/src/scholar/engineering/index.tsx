import {
  Panel,
  Split,
  Fields,
  Seg,
  Metrics,
  Method,
  Reset,
  InfoBox,
  DataTable,
  Result,
  TeX,
  useFields,
  useCell,
  type Tool,
} from "../kit";

import { params } from "../math/params";
import { Plot } from "../plot";
import { seriesRLC, pipe } from "./loads";
import { BeamPanel, StressPanel } from "./Structures";
import { Signals } from "./SignalPanel";
import { StatePanel } from "./StatePanel";
import { Control } from "./ControlPanel";
const pipeData = {
  diameter: "40",
  length: "35",
  roughness: "0.045",
  flow: "1.6",
  rho: "998",
  mu: "1.002",
  minor: "3.5",
  lift: "4",
  eff: "72",
};
function Flow() {
  const [f, set, reset] = useFields("pipe", pipeData);
  const [chart, pick] = useCell("flow-chart", "pump");
  return (
    <Split
      controls={
        <>
          <Panel
            title="원형 관로"
            actions={<Reset onClick={() => reset(pipeData)} />}
          >
            <Fields
              fields={f}
              set={set}
              items={[
                ["diameter", "내경", "mm"],
                ["length", "길이", "m"],
                ["roughness", "절대 조도", "mm"],
                ["flow", "체적 유량", "L/s"],
                ["rho", "밀도", "kg/m³"],
                ["mu", "점도", "mPa s"],
                ["minor", "국부 손실계수 합"],
                ["lift", "높이 차", "m"],
                ["eff", "펌프 효율", "%"],
              ]}
            />
          </Panel>
          <Method title="Darcy–Weisbach" open>
            <TeX
              math={String.raw`h_L=\left(f\frac{L}{D}+\sum K\right)\frac{v^2}{2g}`}
            />
            동일 내경인 원형 관을 가득 채우는 정상 비압축성 뉴턴 유체를
            가정합니다. 2,300 ≤ Re &lt; 4,000은 천이 구간으로 비워 둡니다.
          </Method>
        </>
      }
    >
      <Result
        calc={() => {
          const v = params(f);
          return pipe({
            ...v,
            diameter: v.diameter * 0.001,
            roughness: v.roughness * 0.001,
            flow: v.flow * 0.001,
            mu: v.mu * 0.001,
            eff: v.eff / 100,
          });
        }}
      >
        {({ point: p, series, moody }) => (
          <>
            <Metrics
              rows={[
                ["레이놀즈수", p.re],
                ["유동", p.regime],
                ["평균 속도", p.speed, "m/s"],
                ["Darcy 계수", p.f ?? "—"],
              ]}
            />
            {p.f === null && (
              <InfoBox>
                천이 구간입니다. 층류식과 난류식으로 마찰 손실을 정하기
                어렵습니다.
              </InfoBox>
            )}
            <Seg
              label="선도"
              items={[
                ["pump", "관로 수두"],
                ["friction", "마찰계수"],
                ["loss", "손실 압력"],
              ]}
              value={chart}
              set={pick}
            />
            {chart === "friction" ? (
              <Plot
                title="마찰계수와 레이놀즈수"
                logX
                labelX="Re"
                labelY="Darcy f"
                series={[
                  {
                    name: "입력 조도",
                    data: moody.map((r) => [Math.log10(r.re), r.f ?? NaN]),
                  },
                  {
                    name: "매끈한 관",
                    dash: true,
                    data: moody.map((r) => [Math.log10(r.re), r.smooth ?? NaN]),
                  },
                  {
                    name: "현재 조건",
                    data: [[Math.log10(p.re), p.f ?? NaN]],
                    dots: true,
                    weight: 5,
                  },
                ]}
              />
            ) : (
              <Plot
                key={chart}
                title={
                  chart === "pump" ? "유량별 필요 수두" : "유량별 손실 압력"
                }
                labelX="Q (L/s)"
                labelY={chart === "pump" ? "H (m)" : "Δp (kPa)"}
                series={[
                  {
                    name:
                      chart === "pump" ? "높이 차 + 손실" : "마찰 + 국부 손실",
                    data: series.map((t) => [
                      t.Q * 1000,
                      chart === "pump"
                        ? (t.H ?? NaN)
                        : (t.pressure ?? NaN) * 0.001,
                    ]),
                  },
                  {
                    name: "현재 조건",
                    data: [
                      [
                        p.Q * 1000,
                        chart === "pump"
                          ? (p.H ?? NaN)
                          : (p.pressure ?? NaN) * 0.001,
                      ],
                    ],
                    dots: true,
                    weight: 5,
                  },
                ]}
              />
            )}
            <Metrics
              rows={[
                ["마찰 수두", p.hf ?? "—", "m"],
                ["국부 손실", p.head, "m"],
                [
                  "손실 압력",
                  p.pressure === null ? "—" : p.pressure / 1000,
                  "kPa",
                ],
                ["필요 수두", p.H ?? "—", "m"],
                ["펌프 입력 동력", p.power ?? "—", "W"],
              ]}
            />
            <DataTable
              name="flow"
              title="관로 특성"
              head={[
                "유량 (L/s)",
                "속도 (m/s)",
                "Re",
                "영역",
                "f",
                "마찰 (m)",
                "국부 (m)",
                "필요 수두 (m)",
                "손실 (Pa)",
                "입력 (W)",
              ]}
              rows={series.map((t) => [
                t.Q * 1000,
                t.speed,
                t.re,
                t.regime,
                t.f,
                t.hf,
                t.head,
                t.H,
                t.pressure,
                t.power,
              ])}
            />
            <Method>
              층류는 64/Re, 난류는 Colebrook 식에서 1/√f를 이분법으로 구합니다.
              양 끝의 압력과 유속은 같다고 놓고 높이 차에 손실 수두를 더합니다.
              필요 수두가 음수이면 펌프 입력은 비워 둡니다.
            </Method>
          </>
        )}
      </Result>
    </Split>
  );
}
const circuit = { R: "35", L: "32", C: "4.7", f: "400", volts: "5" };
function RLC() {
  const [f, set, reset] = useFields("rlc", circuit);
  const [view, pick] = useCell("rlc-view", "gain");
  return (
    <Split
      controls={
        <>
          <Panel
            title="직렬 RLC"
            actions={<Reset onClick={() => reset(circuit)} />}
          >
            <svg
              viewBox="0 0 300 104"
              style={{ width: "100%", maxHeight: 136 }}
              role="img"
              aria-label="교류 전원과 직렬로 연결한 RLC 회로"
            >
              <g
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M22 49v-19h28l6-7 8 14 8-14 8 14 8-14 8 14 6-7h22q-1-19 15 0q-1-19 15 0q-1-19 15 0q-1-19 15 0h40m0-14v28m9-28v28m0-14h42v61H22V79" />
                <circle cx="22" cy="64" r="15" />
                <path d="M12 64q4-11 10 0t10 0" />
              </g>
              <g fill="currentColor" textAnchor="middle">
                <text x="76" y="16">
                  R
                </text>
                <text x="153" y="14">
                  L
                </text>
                <text x="229" y="13">
                  C
                </text>
              </g>
            </svg>
            <Fields
              fields={f}
              set={set}
              items={[
                ["R", "저항 R", "Ω"],
                ["L", "인덕턴스 L", "mH"],
                ["C", "정전용량 C", "μF"],
                ["f", "주파수", "Hz"],
                ["volts", "전원 실효값", "V"],
              ]}
            />
          </Panel>
          <Method title="정현파 정상상태" open>
            <TeX math={String.raw`Z=R+j(\omega L-1/\omega C)`} />
            저항 양단의 전압을 출력으로 둡니다. 위상은 전원 전압을 기준으로 한
            전류의 위상입니다.
          </Method>
        </>
      }
    >
      <Result
        calc={() => {
          const p = params(f);
          return seriesRLC({ ...p, L: p.L * 0.001, C: p.C * 1e-6 });
        }}
      >
        {({ f0, width, low, high, point: q, Q, sweep }) => (
          <>
            <Metrics
              rows={[
                ["공진 주파수", f0, "Hz"],
                ["품질 계수 Q", Q],
                ["반전력 대역폭", width, "Hz"],
                ["임피던스 크기", q.Z, "Ω"],
              ]}
            />
            <Seg
              label="응답"
              value={view}
              set={pick}
              items={[
                ["gain", "저항 전압 이득"],
                ["phase", "위상"],
                ["v", "소자 전압"],
              ]}
            />
            {view === "v" ? (
              <Plot
                title="소자별 전압"
                logX
                labelX="f (Hz)"
                labelY="V (RMS)"
                series={(
                  [
                    ["저항", "VR"],
                    ["코일", "VL"],
                    ["커패시터", "VC"],
                  ] as const
                ).map(([name, k]) => ({
                  name,
                  data: sweep.map((t) => [Math.log10(t.hz), t[k]]),
                }))}
              />
            ) : (
              <Plot
                key={view}
                title={view === "phase" ? "전류 위상" : "대역 통과 응답"}
                labelX="f (Hz)"
                labelY={view === "phase" ? "위상 (°)" : "이득 (dB)"}
                logX
                series={[
                  {
                    name: view === "phase" ? "위상" : "출력 이득",
                    data: sweep.map((t) => [
                      Math.log10(t.hz),
                      view === "phase" ? t.phase : t.gain,
                    ]),
                  },
                  {
                    name: "현재 조건",
                    dots: true,
                    data: [
                      [Math.log10(q.hz), view === "phase" ? q.phase : q.gain],
                    ],
                    weight: 5,
                  },
                ]}
              />
            )}
            <Metrics
              rows={[
                ["전류 실효값", q.I, "A"],
                ["위상", q.phase, "°"],
                ["역률", q.PF],
                ["유효전력", q.P, "W"],
                ["무효전력", q.reactive, "var"],
                ["피상전력", q.q, "VA"],
                ["하한 주파수", low, "Hz"],
                ["상한 주파수", high, "Hz"],
              ]}
            />
            <DataTable
              name="circuit"
              title="주파수별 응답"
              head={[
                "f (Hz)",
                "|Z| (Ω)",
                "X (Ω)",
                "I (A)",
                "V_R",
                "V_L",
                "V_C",
                "이득 (dB)",
                "위상 (°)",
                "P (W)",
                "Q (var)",
              ]}
              rows={sweep.map((t) => [
                t.hz,
                t.Z,
                t.X,
                t.I,
                t.VR,
                t.VL,
                t.VC,
                t.gain,
                t.phase,
                t.P,
                t.reactive,
              ])}
            />
          </>
        )}
      </Result>
    </Split>
  );
}
export default {
  Panel: ({ tab }) =>
    tab === "state" ? (
      <StatePanel />
    ) : tab === "beam" ? (
      <BeamPanel />
    ) : tab === "stress" ? (
      <StressPanel />
    ) : tab === "control" ? (
      <Control />
    ) : tab === "signal" ? (
      <Signals />
    ) : tab === "pipe" ? (
      <Flow />
    ) : (
      <RLC />
    ),
  tabs: [
    { id: "rlc", title: "교류 회로", detail: "직렬 RLC 공진, 전압과 전력" },
    {
      id: "beam",
      title: "보 해석",
      detail: "집중하중과 등분포하중, 처짐과 굽힘 응력",
    },
    { id: "stress", title: "평면 응력", detail: "주응력, 모어 원, 등가응력" },
    { id: "pipe", title: "관로", detail: "층류와 난류, 압력 손실, 펌프 동력" },
    {
      id: "control",
      title: "제어계",
      detail: "전달함수, 계단 응답, 보드 선도, 근궤적",
      advanced: true,
    },
    {
      id: "state",
      title: "상태공간",
      detail: "다입력 다출력(MIMO), 상태 피드백, 제어 가능성과 관측 가능성",
      advanced: true,
    },
    {
      id: "signal",
      title: "신호 분석",
      detail: "시계열, FFT, 주기도와 Welch 전력 스펙트럼",
      advanced: true,
    },
  ],
} satisfies Tool;
