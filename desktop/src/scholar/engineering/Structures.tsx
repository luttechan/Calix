import { tx } from "../labels";
import { useId } from "react";
import {
  Panel,
  DataTable,
  Metrics,
  Fields,
  Seg,
  Method,
  Split,
  Reset,
  TeX,
  InfoBox,
  useCell,
  useFields,
  Result,
} from "../kit";
import { Plot } from "../plot";
import { fmt, lin } from "../math/numeric";
import { params } from "../math/params";
import { beam, stress, type Beam } from "./loads";
const beamDefaults = {
  length: "3",
  E: "200",
  I: "900",
  c: "50",
  force: "4.2",
  location: "1.5",
  uniform: "0.8",
};
function BeamDrawing({ o }: { o: Beam }) {
  const id = "tip" + useId().replace(/\W/g, "");
  const x = 54 + (472 * o.location) / o.length;
  return (
    <svg
      viewBox="0 0 580 142"
      style={{ width: "100%", maxHeight: 166 }}
      role="img"
      aria-label={tx("지지 조건과 하중 위치")}
    >
      <defs>
        <marker
          id={id}
          markerWidth={5}
          markerHeight={5}
          refX="4"
          refY="2.5"
          orient="auto"
        >
          <path d="M0 0L5 2.5L0 5Z" fill="currentColor" />
        </marker>
      </defs>
      <rect x="54" y="77" width="472" height="10" rx="3" fill="var(--accent)" />
      <g fill="none" stroke="currentColor" strokeWidth="1.6">
        {o.uniform !== 0 && (
          <g opacity={0.64}>
            <path d="M54 46H526" />
            {lin(54, 526, 21).map((t) => (
              <path
                key={t}
                d={"M" + t + " " + (o.uniform > 0 ? "46v27" : "73v-27")}
                markerEnd={"url(#" + id + ")"}
              />
            ))}
          </g>
        )}
        {o.force !== 0 && (
          <path
            d={"M" + x + " " + (o.force > 0 ? "24v48" : "72v-48")}
            strokeWidth={2.6}
            markerEnd={"url(#" + id + ")"}
          />
        )}
        {o.support === "simple" ? (
          <>
            <path d="M54 88l-11 16h22zM37 106h34M526 88l-11 16h22zM509 112h34" />
            <circle cx={520} cy={108} r={3} />
            <circle cx={532} cy={108} r={3} />
          </>
        ) : (
          <>
            <path d="M53 48v63" strokeWidth={3} />
            {lin(55, 110, 8).map((t) => (
              <path key={t} d={"M52 " + t + "l-12 6"} />
            ))}
          </>
        )}
        <path opacity=".5" d="M54 119v10m0-5h160m152 0h160m0-5v10" />
      </g>
      <g
        fill="currentColor"
        fontFamily="Calix"
        fontSize={14}
        textAnchor="middle"
      >
        {o.force !== 0 && (
          <text x={x} y="17">
            {fmt(o.force / 1e3, 4)} kN
          </text>
        )}
        <text x={290} y="130">
          {fmt(o.length)} m
        </text>
        {o.uniform !== 0 && (
          <text x={x < 322 ? 460 : 120} y="35">
            {fmt(o.uniform / 1e3, 4)} kN/m
          </text>
        )}
      </g>
    </svg>
  );
}
export function BeamPanel() {
  const [f, set, reset] = useFields("beam", beamDefaults);
  const [support, choose] = useCell("support", "simple"),
    [chart, pick] = useCell("diagram", "y");
  return (
    <Split
      controls={
        <>
          <Panel
            title={tx("보와 하중")}
            actions={
              <Reset
                onClick={() => {
                  reset(beamDefaults);
                  choose("simple");
                }}
              />
            }
          >
            <Seg
              label={tx("지지 조건")}
              value={support}
              set={choose}
              items={[
                ["simple", tx("단순 지지")],
                ["cantilever", tx("외팔보")],
              ]}
            />
            <Fields
              fields={f}
              set={set}
              items={[
                ["length", tx("보 길이"), "m"],
                ["E", tx("탄성계수 E"), "GPa"],
                ["I", tx("단면 2차 모멘트"), "cm⁴"],
                ["c", tx("중립축 거리"), "mm"],
                ["force", tx("집중하중 P"), "kN"],
                ["location", tx("왼쪽부터 위치"), "m"],
                ["uniform", tx("등분포하중"), "kN/m"],
              ]}
            />
          </Panel>
          <Method title={tx("Euler–Bernoulli 보")} open>
            <TeX math={String.raw`EI\frac{d^2y}{dx^2}=M(x)`} />
            {tx("하중은 아래쪽, 처짐은 위쪽, 모멘트는 아래로 휘는 방향을 양수로 둡니다. 선형 탄성과 작은 변형, 일정한 단면을 가정합니다.")}
          </Method>
        </>
      }
    >
      <Result
        calc={() => {
          const p = params(f);
          const o: Beam = {
            ...p,
            support: support === "simple" ? "simple" : "cantilever",
            E: p.E * 1e9,
            I: p.I * 1e-8,
            c: p.c * 0.001,
            force: p.force * 1e3,
            uniform: p.uniform * 1e3,
          };
          return { o, r: beam(o) };
        }}
      >
        {({ o, r }) => {
          const [key, scale, label, unit] =
            chart === "M"
              ? (["M", 0.001, tx("굽힘 모멘트"), "kN m"] as const)
              : chart === "V"
                ? (["shear", 0.001, tx("전단력"), "kN"] as const)
                : chart === "stress"
                  ? (["stress", 1e-6, tx("위쪽 굽힘 응력"), "MPa"] as const)
                  : chart === "theta"
                    ? (["theta", 1000, tx("회전각"), "mrad"] as const)
                    : (["y", 1000, tx("처짐"), "mm"] as const);
          return (
            <>
              <Panel title={tx("하중도")}>
                <BeamDrawing o={o} />
              </Panel>
              <Metrics
                rows={[
                  [tx("처짐 극값"), r.deflection.y * 1e3, "mm"],
                  [tx("극값 위치"), r.deflection.x, "m"],
                  [tx("최대 굽힘 응력"), Math.abs(r.stress.stress) * 1e-6, "MPa"],
                  [tx("최대 |M|"), Math.abs(r.momentPeak.M) / 1000, "kN m"],
                ]}
              />
              <Seg
                label={tx("도표")}
                items={[
                  ["y", tx("처짐")],
                  ["theta", tx("회전각")],
                  ["M", tx("모멘트")],
                  ["V", tx("전단력")],
                  ["stress", tx("응력")],
                ]}
                value={chart}
                set={pick}
              />
              <Plot
                key={chart}
                title={label}
                labelX="x (m)"
                labelY={unit}
                h={263}
                series={[
                  {
                    name: label,
                    area: 0,
                    data: r.data.map((t) => [t.x, t[key] * scale]),
                  },
                ]}
              />
              <Metrics
                rows={[
                  [tx("왼쪽 반력"), r.A / 1000, "kN"],
                  [
                    support === "simple" ? tx("오른쪽 반력") : tx("고정단 반력 모멘트"),
                    support === "simple" ? r.B / 1000 : r.moment / 1000,
                    support === "simple" ? "kN" : "kN m",
                  ],
                  [tx("최대 |V|"), Math.abs(r.shear.shear) / 1000, "kN"],
                ]}
              />
              {Math.abs(r.slope.theta) > 0.05 && (
                <InfoBox>
                  {tx("회전각이 0.05 rad를 넘습니다. 작은 변형 가정을 확인하세요.")}
                </InfoBox>
              )}
              <DataTable
                name="beam"
                title={tx("위치별 해")}
                description={tx("집중하중 지점은 하중 직전과 직후의 값을 모두 표시합니다.")}
                head={[
                  "x (m)",
                  "V (kN)",
                  "M (kN m)",
                  tx("회전각 (rad)"),
                  tx("처짐 (mm)"),
                  tx("위쪽 응력 (MPa)"),
                ]}
                rows={r.data.map((t) => [
                  t.x,
                  t.shear * 0.001,
                  t.M * 0.001,
                  t.theta,
                  t.y * 1e3,
                  t.stress * 1e-6,
                ])}
              />
              <Method>
                {tx("하중의 중첩과 지점 경계조건으로 회전각과 처짐을 구합니다. 응력은 입력한 중립축 위쪽 거리 c에서 −Mc/I로 계산합니다. 단면 국부 변형, 전단 변형과 좌굴은 모델에 포함하지 않습니다.")}
              </Method>
            </>
          );
        }}
      </Result>
    </Split>
  );
}
const plane = { sx: "70", sy: "-15", txy: "32", theta: "20" };
export function StressPanel() {
  const [f, set, reset] = useFields("stress", plane);
  return (
    <Split
      controls={
        <>
          <Panel
            title={tx("평면 응력")}
            actions={<Reset onClick={() => reset(plane)} />}
          >
            <Fields
              fields={f}
              set={set}
              items={[
                ["sx", "σx", "MPa"],
                ["sy", "σy", "MPa"],
                ["txy", "τxy", "MPa"],
                ["theta", tx("좌표축 회전"), "°"],
              ]}
            />
          </Panel>
          <Method title={tx("부호와 기준")} open>
            {tx("인장을 양수로 둡니다. 양의 x면에서 y 방향으로 작용하는 전단응력이 양수입니다. 회전각은 좌표축의 반시계 방향입니다. 모어 원의 세로축은 위쪽이 양수입니다.")}
          </Method>
        </>
      }
    >
      <Result
        calc={() => {
          const o = params(f);
          return { o, r: stress(o) };
        }}
      >
        {({ o, r }) => (
          <>
            <Metrics
              rows={[
                [tx("면내 주응력 σ₁"), r.first, "MPa"],
                [tx("면내 주응력 σ₂"), r.second, "MPa"],
                [tx("주축 각도"), r.theta1 ?? "—", "°"],
                ["von Mises", r.mises, "MPa"],
              ]}
            />
            <Plot
              title={tx("모어 원")}
              labelX="σ (MPa)"
              labelY="τ (MPa)"
              equal
              series={[
                { name: tx("응력 궤적"), data: r.orbit.map((v) => [v.s, v.t]) },
                {
                  name: tx("원래 면"),
                  data: [
                    [o.sx, o.txy],
                    [o.sy, -o.txy],
                  ],
                  dash: true,
                  points: true,
                },
                {
                  name: tx("회전한 면"),
                  data: [
                    [r.tx, r.tau],
                    [r.ty, -r.tau],
                  ],
                  points: true,
                },
              ]}
            />
            <Metrics
              rows={[
                ["σx′", r.tx, "MPa"],
                ["σy′", r.ty, "MPa"],
                ["τx′y′", r.tau, "MPa"],
                [tx("면내 최대 전단"), r.R, "MPa"],
                [tx("공간 최대 전단"), r.max3, "MPa"],
              ]}
            />
            <DataTable
              title={tx("응력 변환")}
              name="stress"
              head={[
                "σx",
                "σy",
                "τxy",
                "θ (deg)",
                "σx′",
                "σy′",
                "τx′y′",
                "σ1",
                "σ2",
                "von Mises",
              ]}
              rows={[
                [
                  o.sx,
                  o.sy,
                  o.txy,
                  o.theta,
                  r.tx,
                  r.ty,
                  r.tau,
                  r.first,
                  r.second,
                  r.mises,
                ],
              ]}
            />
            <Method>
              {tx("면에 수직한 세 번째 주응력은 0으로 가정합니다. 공간 최대 전단응력은 세 주응력의 최댓값과 최솟값 차이의 절반입니다.")}
            </Method>
          </>
        )}
      </Result>
    </Split>
  );
}
