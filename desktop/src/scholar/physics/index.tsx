import { tx } from "../labels";
import { useMemo } from "react";
import {
  type Tool,
  Panel,
  Pick,
  Fields,
  Field,
  Split,
  Reset,
  TeX,
  Method,
  DataTable,
  InfoBox,
  Metrics,
  Seg,
  Btn,
  Row,
  Check,
  useCell,
  useFields,
} from "../kit";
import { expression, tex, parse } from "../math/expressions";
import { scalar } from "../math/input";
import { attempt, fmt, integer } from "../math/numeric";
import { SyntaxHelp } from "../math/syntax-help";
import { Plot, type Line } from "../plot";
import { uncertainty, variables } from "./measurement";
import { gridCheck, hbar2Over2me } from "./quantum";
import { histogram } from "../statistics/stats";
import { Flight, Oscillator, Optics, Engine } from "./Experiments";

const wells = [
  { get name() { return tx("무한 우물"); }, V: "0", lo: "0", hi: "1", m: "1" },
  { get name() { return tx("조화 진동자"); }, V: "0.5*x^2", lo: "-3", hi: "3", m: "1" },
  { get name() { return tx("이중 우물"); }, V: "0.55*(x^2-1.2)^2", lo: "-3", hi: "3", m: "1" },
  { get name() { return tx("기울어진 우물"); }, V: "0.9*x", lo: "0", hi: "2.5", m: "0.67" },
];
const wave = {
  V: "0.55*(x^2-1.2)^2",
  lo: "-3",
  hi: "3",
  m: "1",
  parts: "640",
  count: "5",
};
function Well() {
  const [f, set, reset] = useFields("well", wave);
  const [state, select] = useCell("state", "1"),
    [mode, display] = useCell("psi", "levels");
  const r = useMemo(
    () =>
      attempt(() => {
        const p = {
          left: scalar(f.lo),
          right: scalar(f.hi),
          count: scalar(f.count),
          parts: scalar(f.parts),
          mass: scalar(f.m),
        };
        const exp = parse(f.V),
          fn = expression(f.V);
        const q = gridCheck({ ...p, potential: (x) => fn({ x }) });
        return { ...q, p, formula: tex(exp) };
      }),
    [f.V, f.lo, f.hi, f.count, f.parts, f.m],
  );
  return (
    <Split
      controls={
        <>
          <Panel
            title={tx("1차원 퍼텐셜")}
            actions={<Reset onClick={() => reset(wave)} />}
          >
            <Row>
              {wells.map(({ name, ...w }) => (
                <Btn key={name} onClick={() => reset(w)}>
                  {name}
                </Btn>
              ))}
            </Row>
            <Field
              mono
              label="V(x)  [eV]"
              value={f.V}
              set={(v) => set("V", v)}
            />
            <Fields
              fields={f}
              set={set}
              items={[
                ["lo", tx("왼쪽 벽"), "nm"],
                ["hi", tx("오른쪽 벽"), "nm"],
                ["parts", tx("분할 수")],
                ["count", tx("상태 수")],
                ["m", tx("유효질량"), "mₑ"],
              ]}
            />
            <small>{tx("짝수 160 ~ 4,096 분할, 낮은 에너지부터 최대 16개 상태")}</small>
          </Panel>
          <SyntaxHelp />
          <Method title={tx("경계조건과 해석")} open>
            <TeX math={String.raw`-\frac{\hbar^2}{2m^*}\psi''+V\psi=E\psi`} />{tx("양 끝에서 ψ = 0입니다. 퍼텐셜이 유한한 구간에서도 경계는 무한 장벽입니다. 결합 상태를 볼 때 벽 위치를 바꿔 에너지 변화를 확인하세요.")}
          </Method>
        </>
      }
    >
      {r.ok ? (
        <Levels
          q={r.value}
          mode={mode}
          display={display}
          state={state}
          select={select}
        />
      ) : (
        <InfoBox error>{r.error}</InfoBox>
      )}
    </Split>
  );
}
function Levels({
  q,
  mode,
  display,
  state,
  select,
}: {
  q: ReturnType<typeof gridCheck> & { p: { mass: number }; formula: string };
  mode: string;
  display: (v: string) => void;
  state: string;
  select: (s: string) => void;
}) {
  const index = q.states.findIndex((s) => String(s.n) === state);
  const j = index < 0 ? 0 : index;
  const s = q.states[j];
  const a = Math.min(...q.potential.slice(1, -1)),
    span = Math.max(1e-10, q.states.at(-1)!.energy - a);
  const options = q.states.map(
    (v) =>
      [String(v.n), "n = " + v.n + "    " + fmt(v.energy, 6) + " eV"] as const,
  );
  const series: Line[] =
    mode === "levels"
      ? [
          { name: "V(x)", data: q.x.map((x, i) => [x, q.potential[i]]) },
          ...q.states.map((v, i): Line => ({
            name: "E" + v.n,
            data: [
              [q.x[0], v.energy],
              [q.x.at(-1)!, v.energy],
            ],
            dash: i !== j,
            weight: i === j ? 3 : 1.3,
            color: i === j ? "#dc593c" : "#748593",
          })),
        ]
      : [
          {
            name: mode === "density" ? "|ψ|²" : "ψ",
            area: 0,
            data: q.x.map((x, i) => [
              x,
              mode === "density" ? s.density[i] : s.psi[i],
            ]),
          },
        ];
  return (
    <>
      <Metrics
        rows={[
          ["E" + s.n, s.energy, "eV"],
          [tx("평균 위치 ⟨x⟩"), s.center, "nm"],
          [tx("표준편차 Δx"), s.stdev, "nm"],
          [tx("격자 폭"), q.h, "nm"],
        ]}
      />
      <Panel
        title={<TeX math={"V(x)=" + q.formula} inline />}
        actions={
          <Pick
            compact
            label={tx("고유상태")}
            items={options}
            value={String(s.n)}
            set={select}
          />
        }
      >
        <Seg
          label={tx("표시")}
          items={[
            ["levels", tx("에너지 준위")],
            ["psi", tx("파동함수")],
            ["density", tx("확률밀도")],
          ]}
          value={mode}
          set={display}
        />
        <Plot
          key={mode}
          title={
            mode === "levels"
              ? tx("에너지 준위와 퍼텐셜")
              : mode === "psi"
                ? tx("파동함수 n = {0}", s.n)
                : tx("위치 확률밀도 n = {0}", s.n)
          }
          series={series}
          labelX="x (nm)"
          labelY={
            mode === "levels"
              ? tx("에너지 (eV)")
              : mode === "psi"
                ? "ψ (nm⁻¹ᐟ²)"
                : "|ψ|² (nm⁻¹)"
          }
          y={mode === "levels" ? [a - span * 0.08, a + span * 1.18] : undefined}
          h={310}
        />
        {mode === "levels" && (
          <small>{tx("낮은 에너지 준위에 맞춰 퍼텐셜 표시 상한을 제한합니다.")}</small>
        )}
      </Panel>
      <DataTable
        name="energy"
        title={tx("고유에너지와 수렴")}
        description={tx("ΔE는 현재 값에서 분할 수가 절반인 결과를 뺀 값입니다.")}
        head={[
          "n",
          tx("에너지 (eV)"),
          "ΔE (eV)",
          tx("잔차 (eV)"),
          "⟨K⟩ (eV)",
          "⟨V⟩ (eV)",
          "⟨x⟩ (nm)",
          "Δx (nm)",
        ]}
        rows={q.states.map((s, i) => [
          s.n,
          s.energy,
          q.variations[i],
          s.residual,
          s.kinetic,
          s.potentialEnergy,
          s.center,
          s.stdev,
        ])}
        expand
      />
      <DataTable
        name="eigenstates"
        title={tx("공간 격자와 상태")}
        head={[
          "x (nm)",
          "V (eV)",
          ...q.states.flatMap((s) => ["psi_" + s.n, "density_" + s.n]),
        ]}
        rows={q.x.map((x, i) => [
          x,
          Number.isFinite(q.potential[i]) ? q.potential[i] : null,
          ...q.states.flatMap((s) => [s.psi[i], s.density[i]]),
        ])}
      />
      <Method>
        {tx("등간격 2차 중앙 차분과 Sturm 수열로 고유에너지를 찾고 역반복으로 고유벡터를 구합니다. 이산 적분으로 정규화합니다. ℏ²/(2m*) = {0} eV nm²입니다. 잔차는 격자 행렬의 해에 대한 값입니다. 물리 모델의 정확도는 벽 위치와 격자 폭에 따라 달라집니다.", fmt(hbar2Over2me / q.p.mass, 10))}
      </Method>
    </>
  );
}

const example = {
  form: "v/i",
  input: "v 10 0.08\ni 2 0.015",
  corr: "1 0.35\n0.35 1",
  k: "2",
  runs: "5000",
  seed: "42",
  unit: "Ω",
};
function Measurement() {
  const [f, set, reset] = useFields("measure", example);
  const [sample, toggle] = useCell("monte-carlo", true);
  const out = useMemo(
    () =>
      attempt(() =>
        uncertainty(
          f.form,
          variables(f.input),
          f.corr,
          scalar(f.k),
          sample ? integer(scalar(f.runs), 100, 50000) : 0,
          sample ? scalar(f.seed) : 0,
        ),
      ),
    [f.input, f.form, f.corr, f.k, f.runs, f.seed, sample],
  );
  return (
    <Split
      controls={
        <>
          <Panel
            title={tx("측정 방정식")}
            actions={<Reset onClick={() => reset(example)} />}
          >
            <Field
              label={tx("측정량")}
              mono
              value={f.form}
              set={(s) => set("form", s)}
            />
            <Field
              label={tx("변수명  추정값  표준불확도")}
              area={4}
              mono
              value={f.input}
              set={(v) => set("input", v)}
              help={tx("한 줄에 한 변수, 수식 안의 공백은 생략합니다.")}
            />
            <Field
              label={tx("상관행렬")}
              area={3}
              mono
              value={f.corr}
              set={(v) => set("corr", v)}
              placeholder={tx("비우면 무상관")}
            />
            <Fields
              fields={f}
              set={set}
              items={[
                ["k", tx("포함인자 k")],
                ["unit", tx("출력 단위")],
              ]}
            />
            <Check
              label={tx("다변량 정규분포로 모의실험")}
              checked={sample}
              set={toggle}
            />
            {sample && (
              <Fields
                fields={f}
                set={set}
                items={[
                  ["runs", tx("표본 수")],
                  ["seed", tx("난수 시드")],
                ]}
              />
            )}
          </Panel>
          <SyntaxHelp />
          <InfoBox>
            {tx("입력 단위를 통일하세요. 출력 단위는 표기에만 사용합니다.")}
          </InfoBox>
        </>
      }
    >
      {!out.ok ? (
        <InfoBox error>{out.error}</InfoBox>
      ) : (
        <>
          <Panel title={tx("1차 불확도 전파")}>
            <TeX math={"y=" + out.value.form} />
            <Metrics
              rows={[
                [tx("측정값"), out.value.y, f.unit],
                [tx("합성표준불확도"), out.value.uc, f.unit],
                [tx("확장불확도"), out.value.U, f.unit],
                [
                  tx("상대 표준불확도"),
                  out.value.y === 0
                    ? "—"
                    : (100 * out.value.uc) / Math.abs(out.value.y),
                  "%",
                ],
              ]}
            />
          </Panel>
          <DataTable
            expand
            title={tx("불확도 예산")}
            name="uncertainty"
            head={[tx("변수"), tx("추정값"), "u", tx("감도계수"), tx("감도 × u"), tx("미분")]}
            rows={out.value.effects.map((e) => [
              e.name,
              e.value,
              e.u,
              e.sensitivity,
              e.impact,
              e.method,
            ])}
          />
          <DataTable
            title={tx("분산과 공분산 기여량")}
            name="variance"
            head={["i", "j", tx("상관계수"), tx("분산에 더한 값")]}
            rows={out.value.pairs.map((r) => [r.a, r.b, r.r, r.term])}
          />
          {out.value.mc && (
            <>
              <Metrics
                rows={[
                  [tx("모의 평균"), out.value.mc.mean, f.unit],
                  [tx("모의 표준편차"), out.value.mc.u, f.unit],
                  [tx("2.5% 분위수"), out.value.mc.low, f.unit],
                  [tx("97.5% 분위수"), out.value.mc.high, f.unit],
                ]}
              />
              <Plot
                h={240}
                title={tx("몬테카를로 결과")}
                labelX={f.unit || tx("측정량")}
                labelY={tx("빈도")}
                series={[
                  {
                    name: tx("빈도"),
                    bars: true,
                    area: 0,
                    data: histogram(out.value.mc.vals).map((v) => [v[2], v[3]]),
                  },
                ]}
              />
              <DataTable
                name="monte_carlo"
                title={tx("모의실험")}
                head={[tx("반복"), tx("출력")]}
                rows={out.value.mc.vals.map((v, i) => [i + 1, v])}
              />
            </>
          )}
          <Method>
            <TeX
              math={String.raw`u_c^2=\nabla f^\top \Sigma \nabla f,\quad U=k u_c`}
            />
            {tx("감도계수는 추정값에서의 편미분입니다. 비대각 공분산의 기여량은 두 번 합산합니다. k를 2로 설정해도 항상 95% 포함확률이 되지는 않습니다. 모의실험은 입력의 결합분포를 정규분포로 가정하고 중앙 95% 구간을 구합니다. 시드와 표본 수를 고정하면 반복할 수 있습니다. 불연속점, 분모가 0에 가까운 식은 분포와 선형 근사를 확인하세요.")}
          </Method>
        </>
      )}
    </Split>
  );
}
export default {
  Panel: ({ tab }) =>
    tab === "oscillator" ? (
      <Oscillator />
    ) : tab === "optics" ? (
      <Optics />
    ) : tab === "engine" ? (
      <Engine />
    ) : tab === "well" ? (
      <Well />
    ) : tab === "measure" ? (
      <Measurement />
    ) : (
      <Flight />
    ),
  tabs: [
    {
      id: "flight",
      get title() { return tx("운동"); },
      get detail() { return tx("공기 저항과 바람이 있는 운동, 진공 궤적 비교"); },
    },
    { id: "oscillator", get title() { return tx("진동"); }, get detail() { return tx("강제 진동, 공진과 위상 궤적"); } },
    { id: "optics", get title() { return tx("파동 광학"); }, get detail() { return tx("다중 슬릿 간섭과 회절"); } },
    {
      id: "engine",
      get title() { return tx("열역학"); },
      get detail() { return tx("카르노와 오토 순환, P-V와 T-S 선도"); },
    },
    {
      id: "well",
      get title() { return tx("양자 우물"); },
      get detail() { return tx("슈뢰딩거 방정식, 고유에너지와 상태"); },
      advanced: true,
    },
    {
      id: "measure",
      get title() { return tx("불확도"); },
      get detail() { return tx("감도계수, 상관행렬과 몬테카를로 검증"); },
      advanced: true,
    },
  ],
} satisfies Tool;
