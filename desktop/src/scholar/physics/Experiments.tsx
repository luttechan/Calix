import { tx } from "../labels";
import {
  Fields,
  Panel,
  Split,
  Reset,
  Method,
  Metrics,
  DataTable,
  Result,
  TeX,
  Seg,
  InfoBox,
  useCell,
  useFields,
} from "../kit";
import { Plot } from "../plot";
import { fmt, type Pt, lin } from "../math/numeric";
import { params } from "../math/params";
import { flight, oscillation, slits, cycle } from "./mechanics";
const starting = {
  speed: "18",
  angle: "46",
  start: "1.8",
  g: "g0",
  mass: "0.057",
  area: "0.0035",
  drag: "0.47",
  density: "1.225",
  wind: "0",
  step: "0.005",
};
export function Flight() {
  const [f, set, reset] = useFields("flight", starting);
  const [view, setView] = useCell("flight-view", "xy");
  return (
    <Split
      controls={
        <>
          <Panel
            title={tx("초기 조건")}
            actions={<Reset onClick={() => reset(starting)} />}
          >
            <Fields
              fields={f}
              set={set}
              items={[
                ["speed", tx("초속력"), "m/s"],
                ["angle", tx("초기 각도"), "°"],
                ["start", tx("높이"), "m"],
                ["g", tx("중력 가속도"), "m/s²"],
                ["mass", tx("질량"), "kg"],
                ["area", tx("기준 면적"), "m²"],
                ["drag", tx("항력계수")],
                ["density", tx("공기 밀도"), "kg/m³"],
                ["wind", tx("수평 풍속"), "m/s"],
                ["step", tx("시간 간격"), "s"],
              ]}
            />
          </Panel>
          <Method title={tx("저항 모형")} open>
            <TeX
              math={String.raw`\mathbf{F}_D=-\tfrac{1}{2}\rho C_D A\,|\mathbf{u}|\,\mathbf{u}`}
            />
            {tx("공기에 대한 상대속도 u를 사용합니다. 진행 방향으로 부는 바람은 양수입니다. 바람과 밀도, 항력계수는 일정하며 회전과 양력은 무시합니다.")}
          </Method>
        </>
      }
    >
      <Result calc={() => flight(params(f))}>
        {(r) => (
          <>
            <Metrics
              rows={[
                [tx("비행시간"), r.end.t, "s"],
                [tx("수평 변위"), r.end.v[0], "m"],
                [tx("최고점"), r.top.v[1], "m"],
                [tx("도착 속력"), Math.hypot(...r.end.v.slice(2)), "m/s"],
              ]}
            />
            <Seg
              label={tx("관측량")}
              value={view}
              set={setView}
              items={[
                ["xy", tx("궤적")],
                ["y", tx("시간과 높이")],
                ["vel", tx("속도 성분")],
              ]}
            />
            {view === "vel" ? (
              <Plot
                key={view}
                title={tx("속도 성분")}
                labelX="t (s)"
                labelY="v (m/s)"
                series={[
                  { name: tx("수평"), data: r.path.map((t) => [t.t, t.v[2]]) },
                  { name: tx("수직"), data: r.path.map((t) => [t.t, t.v[3]]) },
                ]}
              />
            ) : (
              <Plot
                key={view}
                title={tx("공기 저항 비교")}
                labelX={view === "xy" ? "x (m)" : "t (s)"}
                labelY="y (m)"
                marks={[
                  {
                    p: [view === "xy" ? r.top.v[0] : r.top.t, r.top.v[1]],
                    text: tx("최고점"),
                  },
                ]}
                series={[
                  {
                    name: tx("공기 중"),
                    data: r.path.map((t) => [
                      view === "xy" ? t.v[0] : t.t,
                      t.v[1],
                    ]),
                  },
                  {
                    name: tx("진공"),
                    dash: true,
                    data: r.vacuum.map((t) => [
                      view === "xy" ? t.v[0] : t.t,
                      t.v[1],
                    ]),
                  },
                ]}
              />
            )}
            <Metrics
              rows={[
                [tx("진공 수평 변위"), r.range, "m"],
                [tx("최고점 도달"), r.top.t, "s"],
                [tx("낙하 종단속력"), r.terminal ?? "—", "m/s"],
              ]}
            />
            <DataTable
              name="flight"
              title={tx("운동 기록")}
              head={[
                "t (s)",
                "x (m)",
                "y (m)",
                "vx (m/s)",
                "vy (m/s)",
                tx("속력 (m/s)"),
              ]}
              rows={r.path.map((t) => [
                t.t,
                ...t.v,
                Math.hypot(t.v[2], t.v[3]),
              ])}
            />
            <Method>
              {tx("4차 Runge–Kutta 적분 후 지면과 만나는 시각과 최고점을 이분법으로 좁힙니다. 최대 간격은 입력값과 진공 비행시간의 1/45 중 작은 값입니다.")}
            </Method>
          </>
        )}
      </Result>
    </Split>
  );
}
const oscillator = {
  mass: "1",
  k: "25",
  b: "1.2",
  drive: "1",
  freq: "0.75",
  x0: "0.04",
  v0: "0",
  duration: "15",
  steps: "1800",
};
export function Oscillator() {
  const [f, set, reset] = useFields("oscillator", oscillator);
  const [view, setView] = useCell("osc-view", "time");
  return (
    <Split
      controls={
        <>
          <Panel
            title={tx("진동계")}
            actions={<Reset onClick={() => reset(oscillator)} />}
          >
            <Fields
              fields={f}
              set={set}
              items={[
                ["mass", tx("질량"), "kg"],
                ["k", tx("용수철 상수"), "N/m"],
                ["b", tx("점성 감쇠계수"), "N s/m"],
                ["drive", tx("외력 진폭"), "N"],
                ["freq", tx("가진 주파수"), "Hz"],
                ["duration", tx("관측 시간"), "s"],
                ["x0", tx("초기 변위"), "m"],
                ["v0", tx("초기 속도"), "m/s"],
                ["steps", tx("분할 수")],
              ]}
            />
          </Panel>
          <Method title={tx("선형 진동 방정식")} open>
            <TeX math={String.raw`m\ddot{x}+b\dot{x}+kx=F_0\cos(2\pi ft)`} />
            {tx("외력 진폭을 0으로 입력하면 자유 진동을 볼 수 있습니다. 주파수 응답은 외력에 의한 정상 상태 해입니다.")}
          </Method>
        </>
      }
    >
      <Result calc={() => oscillation(params(f))}>
        {(r) => (
          <>
            <Metrics
              rows={[
                [tx("고유 주파수"), r.f0, "Hz"],
                [tx("감쇠비 ζ"), r.zeta],
                [tx("품질 계수 Q"), r.Q],
                [
                  tx("진폭 최대 주파수"),
                  r.wr === null ? "—" : r.wr / (2 * Math.PI),
                  "Hz",
                ],
              ]}
            />
            <Seg
              label={tx("분석")}
              value={view}
              set={setView}
              items={[
                ["time", tx("시간 응답")],
                ["phase", tx("위상 궤적")],
                ["sweep", tx("주파수 응답")],
                ["energy", tx("에너지")],
              ]}
            />
            {view === "time" ? (
              <Plot
                key={view}
                title={tx("시간 응답")}
                labelX="t (s)"
                labelY="x (m)"
                series={[{ name: tx("변위"), data: r.data.map((s) => [s.t, s.x]) }]}
              />
            ) : view === "phase" ? (
              <Plot
                key={view}
                title={tx("위상 궤적")}
                labelX="x (m)"
                labelY="v (m/s)"
                series={[
                  { name: tx("변위와 속도"), data: r.data.map((s) => [s.x, s.v]) },
                ]}
              />
            ) : view === "energy" ? (
              <Plot
                key={view}
                title={tx("역학적 에너지")}
                labelX="t (s)"
                labelY="E (J)"
                series={[
                  {
                    name: tx("탄성 에너지 + 운동 에너지"),
                    data: r.data.map((s) => [s.t, s.E]),
                  },
                ]}
              />
            ) : (
              <>
                <Plot
                  title={tx("변위 주파수 응답")}
                  labelX="f (Hz)"
                  labelY={tx("진폭 (m)")}
                  h={250}
                  series={[
                    {
                      name: tx("진폭"),
                      data: r.sweep.map((s) => [s.hz, s.amplitude ?? NaN]),
                    },
                  ]}
                />
                <Plot
                  title={tx("위상 응답")}
                  labelX="f (Hz)"
                  labelY={tx("각도 (°)")}
                  h={215}
                  series={[
                    {
                      name: tx("외력에 대한 위상"),
                      data: r.sweep.map((s) => [s.hz, s.phase ?? NaN]),
                    },
                  ]}
                />
              </>
            )}
            {r.zeta === 0 && +f.drive !== 0 && (
              <InfoBox>{tx("무감쇠 공진점에는 유한한 정상 진폭이 없습니다.")}</InfoBox>
            )}
            <Metrics
              rows={[
                [
                  tx("감쇠 고유 주파수"),
                  r.wd === null ? "—" : r.wd / (2 * Math.PI),
                  "Hz",
                ],
                [tx("입력 주파수의 진폭"), r.response ?? "—", "m"],
                [
                  tx("감쇠 상태"),
                  Math.abs(r.zeta - 1) < 1e-12
                    ? tx("임계감쇠")
                    : r.zeta > 1
                      ? tx("과감쇠")
                      : r.zeta === 0
                        ? tx("무감쇠")
                        : tx("부족감쇠"),
                ],
              ]}
            />
            <DataTable
              title={tx("시간 응답")}
              name="motion"
              head={["t (s)", "x (m)", "v (m/s)", "E (J)"]}
              rows={r.data.map((s) => [s.t, s.x, s.v, s.E])}
            />
            <DataTable
              title={tx("주파수 응답")}
              name="oscillator"
              head={["f (Hz)", tx("변위 진폭 (m)"), tx("위상 (°)")]}
              rows={r.sweep.map((s) => [s.hz, s.amplitude, s.phase])}
            />
            <Method>
              {tx("시간 응답에는 4차 Runge–Kutta 적분을 사용합니다. 분할 수를 두 배로 늘려서 관심 구간의 결과를 비교하세요. 감쇠비가 1/√2 이상이면 양의 주파수에서 변위 진폭의 극댓값이 없습니다.")}
            </Method>
          </>
        )}
      </Result>
    </Split>
  );
}

const aperture = {
  lambda: "532",
  width: "20",
  spacing: "90",
  L: "2",
  bound: "60",
  count: "2",
};
export function Optics() {
  const [f, set, reset] = useFields("optics", aperture);
  return (
    <Split
      controls={
        <>
          <Panel
            title={tx("프라운호퍼 회절")}
            actions={<Reset onClick={() => reset(aperture)} />}
          >
            <Fields
              fields={f}
              set={set}
              items={[
                ["lambda", tx("파장"), "nm"],
                ["count", tx("슬릿 수")],
                ["width", tx("슬릿 폭"), "μm"],
                ["spacing", tx("중심 간격"), "μm"],
                ["L", tx("스크린 거리"), "m"],
                ["bound", tx("화면 반폭"), "mm"],
              ]}
            />
          </Panel>
          <Method title={tx("모형")} open>
            <TeX
              math={String.raw`\frac{I}{I_0}=\left(\frac{\sin\beta}{\beta}\right)^2\left(\frac{\sin N\alpha}{N\sin\alpha}\right)^2`}
            />
            <p>
              {tx("α = πd sin θ / λ, β = πa sin θ / λ. a는 슬릿 폭, d는 중심 간격입니다. 단일 슬릿에서는 회절 포락선만 나타납니다.")}
            </p>
          </Method>
        </>
      }
    >
      <Result
        calc={() => {
          const p = params(f);
          const r = slits({
            ...p,
            lambda: p.lambda * 1e-9,
            width: p.width * 1e-6,
            spacing: p.spacing * 1e-6,
            bound: p.bound * 1e-3,
          });
          const color = spectral(p.lambda);
          const stripe = lin(
            0,
            r.data.length - 1,
            Math.min(2000, r.data.length),
          )
            .map((j) => {
              const intensity = r.data[Math.round(j)].intensity;
              return "rgba(" + color + "," + Math.sqrt(intensity) + ")";
            })
            .join(",");
          return { ...r, stripe };
        }}
      >
        {(r) => (
          <>
            <Metrics
              rows={[
                [
                  tx("첫 회절 영점"),
                  r.firstNull === null ? "—" : r.firstNull * 1e3,
                  "mm",
                ],
                [
                  tx("간섭 1차 위치"),
                  r.firstOrder === null ? "—" : r.firstOrder * 1e3,
                  "mm",
                ],
                [tx("개구 폭"), r.D * 1e6, "μm"],
                ["D² / λL", r.fresnel],
              ]}
            />
            <Panel
              title={tx("스크린")}
              sub={tx("밝기의 제곱근을 표시합니다. 가시광선 밖은 흰색입니다.")}
            >
              <div
                role="img"
                aria-label={tx("슬릿 회절 무늬")}
                style={{
                  height: 98,
                  backgroundColor: "#060713",
                  borderRadius: 10,
                  backgroundImage: "linear-gradient(90deg," + r.stripe + ")",
                }}
              />
            </Panel>
            <Plot
              title={tx("정규화 세기")}
              series={[
                {
                  name: tx("합성 무늬"),
                  area: 0,
                  data: r.data.map((p) => [p.y * 1e3, p.intensity]),
                },
                {
                  name: tx("회절 포락선"),
                  dash: true,
                  data: r.data.map((p) => [p.y * 1e3, p.envelope]),
                },
              ]}
              labelX="y (mm)"
              labelY="I / I₀"
              h={276}
            />
            {r.fresnel > 0.1 && (
              <InfoBox>
                {tx("개구 폭과 거리에 비해 D² / λL이 큽니다. 원거리 근사의 오차가 커질 수 있습니다.")}
              </InfoBox>
            )}
            <DataTable
              title={tx("스크린 강도")}
              name="diffraction"
              head={[tx("위치 (mm)"), tx("각도 (rad)"), tx("회절"), tx("간섭"), tx("정규화 세기")]}
              rows={r.data.map((p) => [
                p.y * 1e3,
                p.angle,
                p.envelope,
                p.grating,
                p.intensity,
              ])}
            />
            <Method>
              {tx("동일한 직사각형 슬릿에 단색 평면파가 수직 입사합니다. 간섭 1차 위치는 간섭항만의 극대이며 회절에 의해 실제 극대와 차이가 날 수 있습니다. 화면 색은 파장 구분용 근사색입니다.")}
            </Method>
          </>
        )}
      </Result>
    </Split>
  );
}
function spectral(nm: number) {
  if (nm < 380 || nm > 780) return "243,245,255";
  const hue =
    nm < 440
      ? 274 - (nm - 380) * 0.86
      : nm < 490
        ? 222 - (nm - 440) * 1.1
        : nm < 580
          ? 167 - (nm - 490) * 1.25
          : Math.max(0, 54 - (nm - 580) * 0.69);
  const a = (m: number) =>
    Math.round(
      255 * Math.min(1, Math.max(0, Math.abs(((hue / 60 + m) % 6) - 3) - 1)),
    );
  return [a(0), a(4), a(2)].join(",");
}

const engine = {
  n: "0.2",
  Tc: "300",
  Th: "1050",
  gamma: "1.4",
  ratio: "5",
  volume: "0.4",
};
export function Engine() {
  const [f, set, reset] = useFields("cycle", engine);
  const [kind, select] = useCell("cycle-kind", "otto");
  const [view, pick] = useCell("pv", "pv");
  return (
    <Split
      controls={
        <>
          <Panel
            title={tx("이상기체 열기관")}
            actions={<Reset onClick={() => reset(engine)} />}
          >
            <Seg
              label={tx("순환")}
              value={kind}
              set={select}
              items={[
                ["carnot", tx("카르노")],
                ["otto", tx("오토")],
              ]}
            />
            <Fields
              fields={f}
              set={set}
              items={[
                ["n", tx("기체 몰수"), "mol"],
                ["gamma", tx("비열비")],
                ["Tc", tx("최저 온도"), "K"],
                ["Th", tx("최고 온도"), "K"],
                ["volume", tx("최소 부피"), "L"],
                ["ratio", kind === "carnot" ? tx("등온 팽창비") : tx("압축비")],
              ]}
            />
          </Panel>
          <InfoBox>
            {tx("기체에 들어오는 열 Q와 기체가 하는 일 W를 양수로 둡니다. 비열은 일정하다고 가정합니다.")}
          </InfoBox>
        </>
      }
    >
      <Result
        calc={() => {
          const p = params(f);
          return cycle({
            ...p,
            kind: kind === "carnot" ? "carnot" : "otto",
            volume: p.volume * 0.001,
          });
        }}
      >
        {(r) => {
          const ids = ["A", "B", "C", "D", "A"],
            point = (s: (typeof r.states)[0]): Pt =>
              view === "pv" ? [s.v * 1000, s.p / 1000] : [s.s, s.t];
          return (
            <>
              <Metrics
                rows={[
                  [tx("열효율"), r.efficiency * 100, "%"],
                  [tx("카르노 한계"), r.limit * 100, "%"],
                  [tx("순환당 일"), r.work, "J"],
                  [tx("유입 열"), r.Qin, "J"],
                ]}
              />
              <Seg
                label={tx("상태도")}
                items={[
                  ["pv", tx("압력과 부피")],
                  ["ts", tx("온도와 엔트로피")],
                ]}
                value={view}
                set={pick}
              />
              <Plot
                key={view}
                title={view === "pv" ? tx("압력과 부피") : tx("온도와 엔트로피 변화")}
                labelX={view === "pv" ? "V (L)" : "S − Sₐ (J/K)"}
                labelY={view === "pv" ? "P (kPa)" : "T (K)"}
                marks={r.states.map((s, i) => ({ p: point(s), text: ids[i] }))}
                series={r.legs.map((l, i) => ({
                  name: ids[i] + " → " + ids[i + 1] + " " + l.kind,
                  data: l.points.map(point),
                }))}
              />
              <DataTable
                expand
                name="thermo"
                title={tx("상태량")}
                head={[tx("지점"), "T (K)", "V (L)", "P (kPa)", "ΔS (J/K)"]}
                rows={r.states.map((s, i) => [
                  ids[i],
                  s.t,
                  s.v * 1000,
                  s.p * 0.001,
                  s.s,
                ])}
              />
              <DataTable
                expand
                title={tx("열과 일")}
                name="cycles"
                head={[tx("구간"), tx("과정"), "Q (J)", "W (J)", "ΔU (J)"]}
                rows={r.legs.map((s, i) => [
                  ids[i] + " → " + ids[i + 1],
                  s.kind,
                  s.Q,
                  s.W,
                  s.dU,
                ])}
              />
              <Method>
                {tx("상태 A의 엔트로피를 0으로 둡니다. 단열 구간에서는 TV^(γ−1)이 일정합니다. 카르노는 등온 팽창부터, 오토는 단열 압축부터 시작합니다. 한 주기의 에너지 수지 잔차는 {0} J입니다.", fmt(r.closure))}
              </Method>
            </>
          );
        }}
      </Result>
    </Split>
  );
}
