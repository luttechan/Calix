import { scholarLocale, tx, txSuffix } from "../labels";
import { useMemo } from "react";
import {
  FileBtn,
  Field,
  Fields,
  Panel,
  DataTable,
  Split,
  Check,
  InfoBox,
  Pick,
  Metrics,
  Method,
  Seg,
  useCell,
  useFields,
  Reset,
} from "../kit";
import { scalar } from "../math/input";
import { integer, attempt, fmt } from "../math/numeric";
import { readText } from "../io";
import { Plot, type Line } from "../plot";
import {
  analyseSignal,
  generate,
  envelope,
  inputTable,
  measured,
} from "./analysis";

const initial = {
  fs: "1024",
  n: "2048",
  f1: "64",
  f2: "136",
  amp: "0.3",
  noise: "0.15",
  seed: "212",
  window: "hann",
  padding: "1",
  avg: "512",
  overlap: "50",
  start: "0",
  end: "",
};
const small =
  "time,value\n" +
  Array.from(
    { length: 256 },
    (_, i) => String(i / 128) + "," + Math.sin((i * Math.PI) / 8).toFixed(6),
  ).join("\n");
function chooseDefault(keys: string[], wanted: string, preferred: number) {
  return keys.includes(wanted) ? wanted : (keys[preferred] ?? keys[0] ?? "");
}
export function Signals() {
  const [state, choose] = useCell("signal-mode", "sim");
  const [raw, setRaw] = useCell("samples", small),
    [header, useHeader] = useCell("samples-header", true);
  const [fields, setColumn, resetColumn] = useFields("samples-f", {
    t: "",
    y: "",
    scale: "1",
  });
  const [f, set, reset] = useFields("signal", initial);
  const [avg, enable] = useCell("signal-avg", true),
    [center, detrend] = useCell("signal-center", true),
    [mode, switchTo] = useCell("signal-plot", "amplitude");
  const sim = state === "sim";
  const table = useMemo(
    () => attempt(() => inputTable(raw, header)),
    [raw, header],
  );
  const names = table.ok ? table.value.names : [];
  const manual = "-manual-frequency-";
  const t =
    fields.t === manual || names.length < 2
      ? manual
      : chooseDefault(names, fields.t, 0);
  const ys = names.filter((k) => t === manual || k !== t),
    y = chooseDefault(ys, fields.y, 0);
  const base = useMemo(
    () =>
      attempt(() => {
        if (sim)
          return generate(
            scalar(f.fs),
            scalar(f.n),
            scalar(f.f1),
            scalar(f.f2),
            scalar(f.amp),
            scalar(f.noise),
            scalar(f.seed),
          );
        if (!table.ok) throw Error(table.error);
        return measured(
          table.value,
          names.indexOf(y),
          t === manual ? -1 : names.indexOf(t),
          t === manual ? scalar(f.fs) : 0,
          scalar(fields.scale),
        );
      }),
    [
      sim,
      f.fs,
      f.n,
      f.f1,
      f.f2,
      f.amp,
      f.noise,
      f.seed,
      table,
      y,
      t,
      fields.scale,
    ],
  );
  const r = useMemo(
    () =>
      attempt(() => {
        if (!base.ok) throw Error(base.error);
        const data = base.value;
        const i = integer(scalar(f.start), 0, data.y.length - 4),
          end = f.end.trim()
            ? integer(scalar(f.end), i + 4, data.y.length)
            : data.y.length;
        const requested = avg ? integer(scalar(f.avg), 8, 65536) : 0;
        const segment = Math.min(requested, end - i);
        if (avg && segment < 8)
          throw Error(tx("Welch 분석은 8개 이상의 표본이 필요합니다."));
        const windowData = {
          ...data,
          start: data.start + i / data.fs,
          y: data.y.slice(i, end),
        };
        return {
          ...analyseSignal(
            windowData,
            f.window,
            center,
            scalar(f.padding),
            segment,
            avg ? scalar(f.overlap) : 0,
          ),
          i,
          segment,
        };
      }),
    [base, f.window, f.padding, avg, f.avg, f.overlap, f.start, f.end, center],
  );
  return (
    <Split
      controls={
        <>
          <Panel
            title={tx("신호 입력")}
            actions={
              <Reset
                onClick={() => {
                  reset(initial);
                  choose("sim");
                  enable(true);
                  detrend(true);
                }}
              />
            }
          >
            <Seg
              label={tx("자료 유형")}
              items={[
                ["sim", tx("합성 신호")],
                ["table", tx("실측 자료")],
              ]}
              value={state}
              set={choose}
            />
            {sim ? (
              <>
                <Fields
                  fields={f}
                  set={set}
                  items={[
                    ["fs", tx("표본화율"), "Hz"],
                    ["n", tx("표본 수")],
                    ["f1", tx("주파수 1"), "Hz"],
                    ["f2", tx("주파수 2"), "Hz"],
                    ["amp", tx("성분 2 진폭")],
                    ["noise", tx("잡음 진폭")],
                    ["seed", tx("난수 시드")],
                  ]}
                />
                <small>
                  {tx("성분 1은 단위 진폭의 사인파, 성분 2는 코사인파입니다. 균등 잡음을 더합니다.")}
                </small>
              </>
            ) : (
              <>
                <FileBtn
                  accept=".txt,.csv,.tsv"
                  onFiles={async ([file]) => {
                    const text = await readText(file, 9);
                    inputTable(text, header);
                    setRaw(text);
                    resetColumn({ t: "", y: "" });
                    reset({ start: "0", end: "" });
                  }}
                >
                  {tx("CSV 또는 TSV 열기")}
                </FileBtn>
                <Field
                  label={tx("표 붙여넣기")}
                  area={5}
                  mono
                  value={raw}
                  set={setRaw}
                  maxLength={9_000_000}
                />
                <Check
                  label={tx("첫 행은 열 이름")}
                  checked={header}
                  set={useHeader}
                />
                {table.ok && (
                  <>
                    <Pick
                      label={tx("시각 열")}
                      items={[[manual, tx("없음 (주파수 지정)")], ...names]}
                      value={t}
                      set={(v) => setColumn("t", v)}
                    />
                    <Pick
                      label={tx("신호 열")}
                      items={ys}
                      value={y}
                      set={(v) => setColumn("y", v)}
                    />
                    {t === manual ? (
                      <Field
                        label={tx("표본화 주파수")}
                        value={f.fs}
                        set={(s) => set("fs", s)}
                        unit="Hz"
                      />
                    ) : (
                      <Pick
                        label={tx("시각 단위")}
                        items={[
                          ["1", tx("초")],
                          ["1e-3", tx("밀리초")],
                          ["1e-6", tx("마이크로초")],
                        ]}
                        value={fields.scale}
                        set={(v) => setColumn("scale", v)}
                      />
                    )}
                  </>
                )}
              </>
            )}
            {base.ok && (
              <small>
                {base.value.y.length.toLocaleString(scholarLocale())}{txSuffix("개 표본,")}{" "}
                {fmt(base.value.fs)} Hz
              </small>
            )}
          </Panel>
          <Panel title={tx("분석 구간")}>
            <Fields
              fields={f}
              set={set}
              items={[
                ["start", tx("시작 번호")],
                ["end", tx("끝 번호")],
              ]}
            />
            <small>{tx("0부터 시작, 끝 번호 제외")}</small>
            <Pick
              label={tx("창 함수")}
              items={[
                ["hann", "Hann"],
                ["hamming", "Hamming"],
                ["blackman", "Blackman"],
                ["rect", tx("직사각형")],
              ]}
              value={f.window}
              set={(s) => set("window", s)}
            />
            <Seg
              label={tx("FFT 길이")}
              items={[
                ["1", tx("기본 길이")],
                ["2", tx("2배")],
                ["4", tx("4배")],
              ]}
              value={f.padding}
              set={(s) => set("padding", s)}
            />
            <Check label={tx("평균 제거")} checked={center} set={detrend} />
            <Check
              label={tx("Welch 전력 스펙트럼 추가")}
              checked={avg}
              set={enable}
            />
            {avg && (
              <Fields
                fields={f}
                set={set}
                items={[
                  ["avg", tx("구간 길이")],
                  ["overlap", tx("중첩률"), "%"],
                ]}
              />
            )}
          </Panel>
        </>
      }
    >
      {r.ok ? (
        <SignalResult s={r.value} mode={mode} switchTo={switchTo} />
      ) : (
        <InfoBox error>{r.error}</InfoBox>
      )}
    </Split>
  );
}
function SignalResult({
  s,
  mode,
  switchTo,
}: {
  s: ReturnType<typeof analyseSignal> & { i: number; segment: number };
  mode: string;
  switchTo: (s: string) => void;
}) {
  const { y, fs, main, smooth, peak, segment } = s;
  const series: Line[] =
    mode === "power"
      ? [
          {
            name: tx("주기도"),
            data: envelope(main.bins.map((b) => [b.freq, b.psd])),
          },
          ...(smooth
            ? [
                {
                  name: "Welch",
                  data: envelope(smooth.bins.map((b) => [b.freq, b.psd])),
                },
              ]
            : []),
        ]
      : [
          {
            name:
              mode === "amplitude"
                ? tx("진폭")
                : mode === "phase"
                  ? tx("위상")
                  : tx("진폭 (dB)"),
            data: envelope(
              main.bins.map((b) => [
                b.freq,
                mode === "amplitude"
                  ? b.amplitude
                  : mode === "phase"
                    ? b.amplitude < peak.amplitude * 1e-8
                      ? NaN
                      : b.phase
                    : Math.max(-200, b.db),
              ]),
            ),
          },
        ];
  return (
    <>
      <Metrics
        rows={[
          [tx("최대 진폭 주파수"), peak.amplitude ? peak.freq : "—", "Hz"],
          [tx("진폭"), peak.amplitude],
          [tx("실효값"), s.rms],
          [tx("주파수 간격"), main.df, "Hz"],
        ]}
      />
      <Plot
        title={tx("시계열")}
        labelX="t (s)"
        labelY={tx("신호")}
        h={212}
        series={[
          {
            name: tx("입력"),
            data: envelope(y.map((v, i) => [s.start + i / fs, v])),
          },
        ]}
      />
      <Seg
        label={tx("스펙트럼")}
        value={mode}
        items={[
          ["amplitude", tx("진폭")],
          ["db", "dB"],
          ["phase", tx("위상")],
          ["power", tx("전력밀도")],
        ]}
        set={switchTo}
      />
      <Plot
        key={mode}
        title={tx("단측 스펙트럼")}
        series={series}
        h={258}
        labelX="f (Hz)"
        labelY={
          mode === "phase"
            ? "rad"
            : mode === "db"
              ? "dB"
              : mode === "power"
                ? tx("입력²/Hz")
                : tx("진폭")
        }
      />
      <Metrics
        rows={[
          [tx("FFT 길이"), s.nfft],
          [tx("등가 잡음 대역폭"), main.enbw, "Hz"],
          [tx("입력 평균"), main.dc],
          [tx("주기도 적분"), main.total],
        ]}
      />
      {s.irregular > 1e-8 && (
        <InfoBox>
          {tx("평균 간격을 적용했습니다. 최대 간격 편차는")} {fmt(s.irregular * 100)}
          {tx("%입니다.")}
        </InfoBox>
      )}
      {smooth && (
        <DataTable
          title={tx("Welch 전력밀도")}
          description={
            tx("{0}개씩 {1}구간, 중첩 {2}개, 끝의 {3}개 제외", segment, smooth.count, s.overlap, smooth.tail)
          }
          name="welch"
          head={["Hz", "PSD"]}
          rows={smooth.bins.map((v) => [v.freq, v.psd])}
        />
      )}
      <DataTable
        title="FFT"
        name="fft"
        head={["Hz", tx("진폭"), tx("위상 (rad)"), "dB re 1", "PSD"]}
        rows={main.bins.map((v) => [
          v.freq,
          v.amplitude,
          v.amplitude ? v.phase : null,
          Number.isFinite(v.db) ? v.db : null,
          v.psd,
        ])}
      />
      <DataTable
        title={tx("표본")}
        name="waveform"
        head={[tx("번호"), tx("시각 (s)"), tx("측정값")]}
        rows={y.map((v, i) => [s.i + i, s.start + i / fs, v])}
      />
      <Method>
        {tx("FFT 기본 길이는 구간 길이 이상의 최소 2의 거듭제곱이며 부족한 구간은 0으로 채웁니다. 주기형 창을 사용합니다. 진폭은 창 이득으로, 밀도는 창 제곱합과 표본화 주파수로 보정합니다. 위상 기준은 첫 표본입니다. 최대 진폭의 10⁻⁸ 미만은 위상 그래프에서 생략하고, dB 하한은 −200으로 설정합니다. Welch 구간은 신호 길이를 넘지 않습니다. 긴 신호는 그래프에 구간별 극값만, 표에는 전체 값을 표시합니다.")}
      </Method>
    </>
  );
}
