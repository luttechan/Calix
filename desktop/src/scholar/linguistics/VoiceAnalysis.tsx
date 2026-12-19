import { useEffect, useState, useRef } from "react";
import { Activity, Download, Square } from "lucide-react";
import {
  Panel,
  Fields,
  Row,
  InfoBox,
  Method,
  Metrics,
  Btn,
  DataTable,
  Reset,
  useFields,
} from "../kit";
import { type Pt, type Extent, number, fmt } from "../math/numeric";
import { Plot } from "../plot";
import { download } from "../io";
import { pitchStats, type VoiceOptions } from "./acoustics";
import { Spectrogram, type Analysis } from "./VoicePlot";
export type AudioFile = {
  name: string;
  hash: string;
  sr: number;
  channels: Float32Array[];
  native: boolean;
};
const defaults = {
  ceiling: "5500",
  floor: "75",
  max: "450",
  step: "10",
  window: "25",
  order: "12",
  threshold: "0.65",
};
export const voiceDefaults = (sr: number) => ({
  ...defaults,
  ceiling: String(Math.min(5500, sr / 2)),
});
export const voiceConfig = (f: typeof defaults): VoiceOptions => ({
  ceiling: number(f.ceiling),
  floor: number(f.floor),
  max: number(f.max),
  step: number(f.step),
  window: number(f.window),
  order: number(f.order),
  threshold: number(f.threshold),
});
function Tracks({ run }: { run: Analysis }) {
  const r = run.result;
  const stats = pitchStats(r.points);
  const chain = (s: "f0" | "db" | "f1" | "f2" | "f3"): Pt[] =>
    r.points.map((p) => [p.t, p[s] ?? NaN]);
  return (
    <>
      <Metrics
        rows={[
          ["F0 중앙값", stats.median ?? "—", "Hz"],
          ["유성 프레임", stats.voiced + " / " + r.points.length],
          ["F0 P90 / P10", stats.st ?? "—", "st"],
          ["구간 RMS", r.rms ?? "무음", "dBFS"],
        ]}
      />
      {!!r.clip && (
        <InfoBox>
          원신호에서 최대 레벨에 가까운 표본 {r.clip}개를 확인했습니다.
        </InfoBox>
      )}
      <Spectrogram run={run} />
      <Plot
        h={284}
        labelX="시간 (s)"
        labelY="Hz"
        filename="pitch"
        title="기본 주파수"
        series={[
          { name: "F0 추정", data: chain("f0"), dots: true, weight: 2.4 },
        ]}
      />
      <details className="method">
        <summary>스펙트럼 포락선의 봉우리와 프레임 RMS</summary>
        <div>
          <Plot
            h={295}
            labelX="시간 (s)"
            labelY="Hz"
            y={[0, r.ceiling]}
            filename="peaks"
            title="유성 프레임 LPC 후보"
            series={([1, 2, 3] as const).map((k) => ({
              data: chain(("f" + k) as "f1" | "f2" | "f3"),
              name: "후보 " + k,
              dots: true,
              weight: 2.35,
            }))}
          />
          <Plot
            h={260}
            labelX="시간 (s)"
            labelY="dBFS"
            filename="energy"
            title="프레임 실효 레벨"
            series={[{ name: "RMS", data: chain("db") }]}
          />
        </div>
      </details>
      <DataTable
        name="acoustic-frames"
        title="프레임 측정값"
        description={`분석 표본화 ${r.fs} Hz / 실제 간격 ${fmt(r.step * 1000)} ms / FFT 간격 ${fmt(r.df)} Hz`}
        head={[
          "시간 (s)",
          "RMS (dBFS)",
          "F0 (Hz)",
          "주기성",
          "LPC 1 (Hz)",
          "LPC 2 (Hz)",
          "LPC 3 (Hz)",
        ]}
        rows={r.points.map((p) => [
          p.t,
          p.db,
          p.f0,
          p.periodicity,
          p.f1,
          p.f2,
          p.f3,
        ])}
      />
    </>
  );
}
export function VoiceAnalysis({
  file,
  signal,
  base,
  range,
  channel,
}: {
  file: AudioFile;
  signal: Float32Array;
  base: number;
  range: Extent | null;
  channel: string;
}) {
  const [f, set, patch] = useFields("voiceSettings", voiceDefaults(file.sr));
  const [data, display] = useState<Analysis | null>(null),
    [issue, warn] = useState(""),
    [running, busy] = useState(false);
  const worker = useRef<Worker | null>(null);
  const signature = JSON.stringify([f, file.hash, range, channel, base]);
  function stop() {
    worker.current?.terminate();
    worker.current = null;
    busy(false);
  }
  useEffect(() => {
    stop();
    warn("");
    return () => worker.current?.terminate();
  }, [signature]);
  function evaluate() {
    try {
      if (!range || range[1] <= range[0])
        throw Error("분석할 구간을 선택하세요.");
      if (range[1] - range[0] > 60.00001)
        throw Error("분석 구간은 60초 이하로 지정하세요.");
      const settings = voiceConfig(f);
      const start = Math.round((range[0] - base) * file.sr);
      const samples = signal.slice(
        start,
        Math.round((range[1] - base) * file.sr),
      );
      stop();
      warn("");
      display(null);
      const w = new Worker(new URL("./audio.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.current = w;
      w.onmessage = ({ data }) => {
        if (w !== worker.current) return;
        if (data.error) warn(data.error);
        else display({ result: data.result, signature, selection: range });
        stop();
      };
      w.onerror = () => {
        if (worker.current === w) {
          warn(
            "음성 분석 중 오류가 발생했습니다. 구간을 줄여 다시 시도하세요.",
          );
          stop();
        }
      };
      w.postMessage(
        { samples, rate: file.sr, settings, origin: base + start / file.sr },
        [samples.buffer],
      );
      busy(true);
    } catch (e) {
      stop();
      warn((e as Error).message);
    }
  }
  return (
    <div className="stack" aria-busy={running}>
      <Panel
        title="음향 분석"
        sub="선택한 범위에서 한 번에 60초까지"
        actions={
          <>
            <Reset
              onClick={() =>
                patch({
                  ...defaults,
                  ceiling: String(Math.min(5500, file.sr / 2)),
                })
              }
            />
            {running ? (
              <Btn icon={<Square />} onClick={stop}>
                분석 중지
              </Btn>
            ) : (
              <Btn
                icon={<Activity />}
                look="primary"
                onClick={evaluate}
                disabled={!range || range[0] === range[1]}
              >
                선택 구간 분석
              </Btn>
            )}
          </>
        }
      >
        <Fields
          set={set}
          fields={f}
          columns={3}
          items={[
            ["floor", "F0 하한", "Hz"],
            ["max", "F0 상한", "Hz"],
            ["ceiling", "주파수 상한", "Hz"],
          ]}
        />
        <details className="audio-advanced">
          <summary>창, 주기성, LPC 차수</summary>
          <Fields
            set={set}
            fields={f}
            columns={2}
            items={[
              ["step", "시간 간격", "ms"],
              ["window", "Hann 창", "ms"],
              ["threshold", "최소 주기성"],
              ["order", "LPC 차수"],
            ]}
          />
        </details>
        {issue && <InfoBox error>{issue}</InfoBox>}
        {data?.signature === signature && (
          <Row className="between">
            <small data-record="acoustic-method">
              F0 {f.floor} ~ {f.max} Hz / 문턱 {f.threshold} / 창 {f.window} ms
              / LPC 차수 {f.order}
            </small>
            <Btn
              icon={<Download />}
              onClick={() =>
                download(
                  "analysis",
                  "json",
                  JSON.stringify({
                    software: "Calix Scholar 1.0",
                    file: file.name,
                    sha256: file.hash,
                    channel: channel === "mix" ? "mix" : +channel + 1,
                    sampleRate: file.sr,
                    selection: range,
                    gridOrigin: base,
                    settings: f,
                    actualRate: data.result.fs,
                    step: data.result.step,
                    points: data.result.points,
                  }),
                )
              }
            >
              조건과 결과 JSON
            </Btn>
          </Row>
        )}
      </Panel>
      {data?.signature === signature && <Tracks run={data} />}
      <Method title="음향 분석 방법">
        <p>
          기본 주파수는 평균을 뺀 프레임의 정규화 자기상관에서 국소 최댓값을
          찾고 이차 보간합니다. 기본 주기 세 개 또는 지정한 창 길이 중 긴 쪽을
          씁니다. 주기성 기준 미만은 빈칸입니다. 유성 구간에서만 LPC 봉우리를
          추정합니다.
        </p>
        <p>
          분석 전에 주파수 상한의 두 배로 저역 통과 리샘플링합니다.
          스펙트로그램은 프레임별 Hann 창에 FFT를 적용하며 구간 최댓값 기준의
          상대 dB입니다. RMS의 기준은 디지털 최대 진폭입니다. 음압 단위 dB SPL로
          환산하지 않습니다.
        </p>
        <p>
          포락선은 50 Hz 프리엠퍼시스와 Burg 선형 예측으로 구하고 낮은 쪽부터
          최대 세 봉우리를 표시합니다. 포먼트 번호를 판정하거나 연속 추적하지
          않습니다. 빠른 변화, 배음, 거친 발성에서 오류가 날 수 있습니다. 연구에
          인용할 구간은 원음과 스펙트럼을 대조하세요.
        </p>
      </Method>
    </div>
  );
}
