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
            title="선형 시불변계"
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
                2차계
              </Btn>
              <Btn onClick={() => reset(init)}>적분기 포함</Btn>
            </Row>
            <Field
              mono
              label="분자 N(s)"
              value={f.num}
              set={(v) => set("num", v)}
            />
            <Field
              mono
              label="분모 D(s)"
              value={f.den}
              set={(v) => set("den", v)}
              help="내림차순 계수, 빠진 항은 0을 씁니다."
            />
            <Field
              mono
              label="비례 이득 K"
              value={f.gain}
              set={(v) => set("gain", v)}
            />
            <Check label="단위 음의 피드백" checked={closed} set={feedback} />
            <Fields
              fields={f}
              set={set}
              items={[
                ["duration", "관측 시간", "s"],
                ["points", "분할 수"],
                ["lo", "최소 ω", "rad/s"],
                ["hi", "최대 ω", "rad/s"],
              ]}
            />
          </Panel>
          <Method title="해석 기준" open>
            시간 응답은 초기 상태가 0인 단위 계단 입력 기준입니다. 극점과 주파수
            응답은 위에서 선택한 계를 따릅니다. 여유와 근궤적은 항상 개루프
            전달함수 KN/D를 기준으로 계산합니다.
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
      <Panel title={closed ? "폐루프 전달함수" : "개루프 전달함수"}>
        <TeX
          math={"G(s)=\\frac{" + poly(r.f.num) + "}{" + poly(r.f.den) + "}"}
        />
      </Panel>
      <Metrics
        rows={[
          ["극점 기준", r.stable],
          ["정상상태 값", orDash(r.dc)],
          ["위상 여유", minP?.deg ?? "—", "°"],
          ["이득 여유", minG?.db ?? "—", "dB"],
        ]}
      />
      <Seg
        label="해석"
        items={[
          ["step", "계단 응답"],
          ["bode", "보드 선도"],
          ["pole", "극점과 영점"],
          ["locus", "근궤적"],
          ["nyquist", "나이퀴스트"],
        ]}
        value={mode}
        set={select}
      />
      {mode === "step" ? (
        <>
          <Plot
            title="단위 계단 응답"
            labelX="t (s)"
            labelY="출력"
            h={270}
            series={[
              { name: "출력", data: r.step },
              ...(r.dc === null
                ? []
                : [
                    {
                      name: "최종값",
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
              ["상승시간 (10 ~ 90%)", orDash(r.rise), "s"],
              ["정착시간 (±2%)", orDash(r.settling), "s"],
              ["최대 초과량", orDash(r.overshoot), "%"],
            ]}
          />
          <small>
            정착시간과 초과량은 표시 구간 안의 표본 기준입니다. 끝에서 계속
            진동하면 관측 시간을 늘려 확인하세요.
          </small>
          <DataTable
            title="시간 응답"
            name="step"
            head={["시간 (s)", "출력"]}
            rows={r.step}
          />
        </>
      ) : mode === "bode" ? (
        <>
          <Plot
            title="크기 응답"
            labelX="ω (rad/s)"
            labelY="dB"
            logX
            h={222}
            series={[
              {
                name: "이득",
                data: r.sweep.map((t) => [Math.log10(t.w), t.db]),
              },
            ]}
          />
          <Plot
            title="위상 응답"
            labelX="ω (rad/s)"
            labelY="위상 (°)"
            logX
            h={222}
            series={[
              {
                name: "위상",
                data: r.sweep.map((t) => [Math.log10(t.w), t.phase]),
              },
            ]}
          />
        </>
      ) : mode === "pole" ? (
        <Plot
          title="복소 평면"
          labelX="실수부"
          labelY="허수부"
          equal
          series={[
            {
              name: "극점",
              data: r.p.map((t) => [t.re, t.im]),
              dots: true,
              weight: 5,
            },
            {
              name: "영점",
              data: r.zeros.map((t) => [t.re, t.im]),
              dots: true,
              weight: 4,
            },
          ]}
        />
      ) : mode === "nyquist" ? (
        <Plot
          title="주파수 궤적"
          labelX="실수부"
          labelY="허수부"
          equal
          series={[
            { name: "양의 주파수", data: r.sweep.map((t) => [t.re, t.im]) },
            {
              name: "음의 주파수",
              dash: true,
              data: r.sweep
                .slice()
                .reverse()
                .map((t) => [t.re, -t.im]),
            },
            { name: "기준점", dots: true, data: [[-1, 0]] },
          ]}
        />
      ) : (
        <>
          <Field
            mono
            label="폐루프 근궤적의 끝 이득"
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
                  title="폐루프 근궤적"
                  labelX="실수부"
                  labelY="허수부"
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
                  title="이득별 극점"
                  head={["K", "실수부", "허수부", "고유 각주파수", "감쇠비"]}
                  rows={l.map((p) => [p.K, p.re, p.im, p.mag, p.damping])}
                />
              </>
            )}
          </Result>
        </>
      )}
      {mode === "nyquist" && (
        <InfoBox>
          표시 주파수 범위의 궤적입니다. 허수축 극점의 우회 경로는 생략합니다.
        </InfoBox>
      )}
      <DataTable
        title="극점과 영점"
        name="poles"
        expand={mode === "pole"}
        head={["구분", "실수부", "허수부", "절댓값", "감쇠비"]}
        rows={[
          ...r.p.map((z) => ["극점", z.re, z.im, z.mag, z.damping]),
          ...r.zeros.map((z) => ["영점", z.re, z.im, z.mag, null]),
        ]}
      />
      <DataTable
        title="개루프 여유"
        name="margins"
        expand={mode === "bode"}
        head={["교차 기준", "ω (rad/s)", "여유", "단위"]}
        rows={[
          ...p.map((z) => ["0 dB", z.w, z.deg, "°"]),
          ...g.map((z) => ["음의 실수축", z.w, z.db, "dB"]),
        ]}
      />
      <DataTable
        title="선택한 계의 주파수 응답"
        name="response"
        head={["ω (rad/s)", "dB", "위상 (°)", "실수부", "허수부"]}
        rows={r.sweep.map((s) => [s.w, s.db, s.phase, s.re, s.im])}
      />
      <Method>
        상태공간 동반행렬에 계단 입력을 추가하고 행렬지수로 전파합니다. 분모
        근을 사용하며 극점과 영점을 약분하지 않습니다. 허수축에 가까운 극점은
        별도로 표시합니다. 여유는 입력 대역에서 부호가 바뀌는 교차점을
        이분법으로 찾고 절댓값이 가장 작은 값을 요약합니다. 교차가 없으면
        빈칸입니다. 좁은 공진이나 접하는 점은 탐색 범위를 줄여 다시 확인하세요.
      </Method>
    </>
  );
}
