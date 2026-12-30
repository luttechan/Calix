import { tx } from "../labels";
import { useMemo } from "react";
import {
  Btn,
  Panel,
  DataTable,
  InfoBox,
  Split,
  Metrics,
  TeX,
  Seg,
  Fields,
  Field,
  Reset,
  Method,
  Check,
  Row,
  useCell,
  useFields,
  Result,
} from "../kit";
import { attempt, fmt, type Pt } from "../math/numeric";
import { scalar, list } from "../math/input";
import { Plot } from "../plot";
import { control, locus } from "./lti";
const init = {
  num: "10",
  den: "1 3 2 0",
  gain: "0.36",
  duration: "16",
  points: "1000",
  lo: "0.01",
  hi: "100",
};
function poly(q: number[]) {
  return (
    q
      .map((v, j) => {
        const n = q.length - j - 1;
        if (!v) return "";
        const value = Math.abs(v);
        const a =
          value === 1 && n
            ? ""
            : fmt(value).replace(/e(-?\d+)/, "\\times 10^{$1}");
        return (
          (v > 0 ? "+" : "-") +
          a +
          (n ? "s" + (n > 1 ? "^{" + n + "}" : "") : "")
        );
      })
      .join("")
      .replace(/^\+/, "") || "0"
  );
}
const orDash = (v: number | null) => v ?? "—";
export function Control() {
  const [f, set, reset] = useFields("transfer", init);
  const [mode, select] = useCell("control-mode", "step"),
    [closed, feedback] = useCell("closed", true);
  const r = useMemo(
    () =>
      attempt(() => {
        const a = list(f.num, 10),
          b = list(f.den, 10),
          gain = scalar(f.gain);
        return {
          a,
          b,
          gain,
          ...control(a, b, {
            lo: scalar(f.lo),
            hi: scalar(f.hi),
            duration: scalar(f.duration),
            points: scalar(f.points),
            gain,
            closed,
          }),
        };
      }),
    [f, closed],
  );
  return (
    <Split
      controls={
        <>
          <Panel
            title={tx("선형 시불변계")}
            actions={
              <Reset
                onClick={() => {
                  reset(init);
                  feedback(true);
                }}
              />
            }
          >
            <Row>
              <Btn
                onClick={() => reset({ num: "1", den: "1 1.2 4", gain: "4" })}
              >
                {tx("2차계")}
              </Btn>
              <Btn onClick={() => reset(init)}>{tx("적분기 포함")}</Btn>
            </Row>
            <Field
              mono
              label={tx("분자 N(s)")}
              value={f.num}
              set={(v) => set("num", v)}
            />
            <Field
              mono
              label={tx("분모 D(s)")}
              value={f.den}
              set={(v) => set("den", v)}
              help={tx("내림차순 계수, 빠진 항은 0을 씁니다.")}
            />
            <Field
              mono
              label={tx("비례 이득 K")}
              value={f.gain}
              set={(v) => set("gain", v)}
            />
            <Check label={tx("단위 음의 피드백")} checked={closed} set={feedback} />
            <Fields
              fields={f}
              set={set}
              items={[
                ["duration", tx("관측 시간"), "s"],
                ["points", tx("분할 수")],
                ["lo", tx("최소 ω"), "rad/s"],
                ["hi", tx("최대 ω"), "rad/s"],
              ]}
            />
          </Panel>
          <Method title={tx("해석 기준")} open>
            {tx("시간 응답은 초기 상태가 0인 단위 계단 입력 기준입니다. 극점과 주파수 응답은 위에서 선택한 계를 따릅니다. 여유와 근궤적은 항상 개루프 전달함수 KN/D를 기준으로 계산합니다.")}
          </Method>
        </>
      }
    >
      {r.ok ? (
        <Response model={r.value} {...{ closed, mode, select }} />
      ) : (
        <InfoBox error>{r.error}</InfoBox>
      )}
    </Split>
  );
}
function Response({
  model: r,
  closed,
  mode,
  select,
}: {
  model: ReturnType<typeof control> & {
    a: number[];
    b: number[];
    gain: number;
  };
  closed: boolean;
  mode: string;
  select: (v: string) => void;
}) {
  const [maxK, setMax] = useCell("locusLimit", "2");
  const p = r.margin.phase,
    g = r.margin.gain;
  const minG = g.slice().sort((a, b) => Math.abs(a.db) - Math.abs(b.db))[0],
    minP = p.slice().sort((a, b) => Math.abs(a.deg) - Math.abs(b.deg))[0];
  return (
    <>
      <Panel title={closed ? tx("폐루프 전달함수") : tx("개루프 전달함수")}>
        <TeX
          math={"G(s)=\\frac{" + poly(r.f.num) + "}{" + poly(r.f.den) + "}"}
        />
      </Panel>
      <Metrics
        rows={[
          [tx("극점 기준"), tx(r.stable)],
          [tx("정상상태 값"), orDash(r.dc)],
          [tx("위상 여유"), minP?.deg ?? "—", "°"],
          [tx("이득 여유"), minG?.db ?? "—", "dB"],
        ]}
      />
      <Seg
        label={tx("해석")}
        items={[
          ["step", tx("계단 응답")],
          ["bode", tx("보드 선도")],
          ["pole", tx("극점과 영점")],
          ["locus", tx("근궤적")],
          ["nyquist", tx("나이퀴스트")],
        ]}
        value={mode}
        set={select}
      />
      {mode === "step" ? (
        <>
          <Plot
            title={tx("단위 계단 응답")}
            labelX="t (s)"
            labelY={tx("출력")}
            h={270}
            series={[
              { name: tx("출력"), data: r.step },
              ...(r.dc === null
                ? []
                : [
                    {
                      name: tx("최종값"),
                      dash: true,
                      data: [
                        [0, r.dc],
                        [r.step.at(-1)![0], r.dc],
                      ] as Pt[],
                    },
                  ]),
            ]}
          />
          <Metrics
            rows={[
              [tx("상승시간 (10 ~ 90%)"), orDash(r.rise), "s"],
              [tx("정착시간 (±2%)"), orDash(r.settling), "s"],
              [tx("최대 초과량"), orDash(r.overshoot), "%"],
            ]}
          />
          <small>
            {tx("정착시간과 초과량은 표시 구간 안의 표본 기준입니다. 끝에서 계속 진동하면 관측 시간을 늘려 확인하세요.")}
          </small>
          <DataTable
            title={tx("시간 응답")}
            name="step"
            head={[tx("시간 (s)"), tx("출력")]}
            rows={r.step}
          />
        </>
      ) : mode === "bode" ? (
        <>
          <Plot
            title={tx("크기 응답")}
            labelX="ω (rad/s)"
            labelY="dB"
            logX
            h={222}
            series={[
              {
                name: tx("이득"),
                data: r.sweep.map((t) => [Math.log10(t.w), t.db]),
              },
            ]}
          />
          <Plot
            title={tx("위상 응답")}
            labelX="ω (rad/s)"
            labelY={tx("위상 (°)")}
            logX
            h={222}
            series={[
              {
                name: tx("위상"),
                data: r.sweep.map((t) => [Math.log10(t.w), t.phase]),
              },
            ]}
          />
        </>
      ) : mode === "pole" ? (
        <Plot
          title={tx("복소 평면")}
          labelX={tx("실수부")}
          labelY={tx("허수부")}
          equal
          series={[
            {
              name: tx("극점"),
              data: r.p.map((t) => [t.re, t.im]),
              dots: true,
              weight: 5,
            },
            {
              name: tx("영점"),
              data: r.zeros.map((t) => [t.re, t.im]),
              dots: true,
              weight: 4,
            },
          ]}
        />
      ) : mode === "nyquist" ? (
        <Plot
          title={tx("주파수 궤적")}
          labelX={tx("실수부")}
          labelY={tx("허수부")}
          equal
          series={[
            { name: tx("양의 주파수"), data: r.sweep.map((t) => [t.re, t.im]) },
            {
              name: tx("음의 주파수"),
              dash: true,
              data: r.sweep
                .slice()
                .reverse()
                .map((t) => [t.re, -t.im]),
            },
            { name: tx("기준점"), dots: true, data: [[-1, 0]] },
          ]}
        />
      ) : (
        <>
          <Field
            mono
            label={tx("폐루프 근궤적의 끝 이득")}
            value={maxK}
            set={setMax}
          />
          <Result
            calc={() => ({
              l: locus(r.a, r.b, scalar(maxK)),
              c: control(r.a, r.b, {
                gain: r.gain,
                closed: true,
                lo: 0.01,
                hi: 100,
                duration: 0.1,
                points: 100,
              }),
            })}
          >
            {({ l, c }) => (
              <>
                <Plot
                  title={tx("폐루프 근궤적")}
                  labelX={tx("실수부")}
                  labelY={tx("허수부")}
                  equal
                  series={[
                    {
                      name: "D + KN = 0",
                      dots: true,
                      data: l.map((t) => [t.re, t.im]),
                      weight: 2.3,
                    },
                    {
                      name: "K = " + fmt(r.gain),
                      dots: true,
                      data: c.p.map((t) => [t.re, t.im]),
                      weight: 5,
                    },
                  ]}
                />
                <DataTable
                  name="locus"
                  title={tx("이득별 극점")}
                  head={["K", tx("실수부"), tx("허수부"), tx("고유 각주파수"), tx("감쇠비")]}
                  rows={l.map((p) => [p.K, p.re, p.im, p.mag, p.damping])}
                />
              </>
            )}
          </Result>
        </>
      )}
      {mode === "nyquist" && (
        <InfoBox>
          {tx("표시 주파수 범위의 궤적입니다. 허수축 극점의 우회 경로는 생략합니다.")}
        </InfoBox>
      )}
      <DataTable
        title={tx("극점과 영점")}
        name="poles"
        expand={mode === "pole"}
        head={[tx("구분"), tx("실수부"), tx("허수부"), tx("절댓값"), tx("감쇠비")]}
        rows={[
          ...r.p.map((z) => [tx("극점"), z.re, z.im, z.mag, z.damping]),
          ...r.zeros.map((z) => [tx("영점"), z.re, z.im, z.mag, null]),
        ]}
      />
      <DataTable
        title={tx("개루프 여유")}
        name="margins"
        expand={mode === "bode"}
        head={[tx("교차 기준"), "ω (rad/s)", tx("여유"), tx("단위")]}
        rows={[
          ...p.map((z) => ["0 dB", z.w, z.deg, "°"]),
          ...g.map((z) => [tx("음의 실수축"), z.w, z.db, "dB"]),
        ]}
      />
      <DataTable
        title={tx("선택한 계의 주파수 응답")}
        name="response"
        head={["ω (rad/s)", "dB", tx("위상 (°)"), tx("실수부"), tx("허수부")]}
        rows={r.sweep.map((s) => [s.w, s.db, s.phase, s.re, s.im])}
      />
      <Method>
        {tx("상태공간 동반행렬에 계단 입력을 추가하고 행렬지수로 전파합니다. 분모 근을 사용하며 극점과 영점을 약분하지 않습니다. 허수축에 가까운 극점은 별도로 표시합니다. 여유는 입력 대역에서 부호가 바뀌는 교차점을 이분법으로 찾고 절댓값이 가장 작은 값을 요약합니다. 교차가 없으면 빈칸입니다. 좁은 공진이나 접하는 점은 탐색 범위를 줄여 다시 확인하세요.")}
      </Method>
    </>
  );
}
