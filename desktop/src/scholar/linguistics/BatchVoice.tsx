import { tx, txSuffix, primeWorker } from "../labels";
import { useEffect, useRef, useState } from "react";
import { FileDown, AudioLines, Square } from "lucide-react";
import {
  Btn,
  Field,
  Fields,
  Reset,
  Pick,
  Panel,
  InfoBox,
  Row,
  Grid,
  CSV,
  ToStats,
  Method,
  Metrics,
  useFields,
} from "../kit";
import { number, integer, type Extent, fmt } from "../math/numeric";
import { type TimeGrid } from "./textgrid";
import { type AudioFile, voiceDefaults, voiceConfig } from "./VoiceAnalysis";
import {
  prepareSegments,
  intervalHead,
  intervalRows,
  type Measurement,
} from "./intervals";
import { download, report } from "../io";

export function BatchVoice({
  file,
  signal,
  channel,
  grid,
  tier,
  choose,
  locate,
}: {
  file: AudioFile;
  signal: Float32Array;
  channel: string;
  grid: TimeGrid;
  tier: number;
  choose: (k: number) => void;
  locate: (range: Extent) => void;
}) {
  const [f, set, reset] = useFields("voiceSettings", voiceDefaults(file.sr));
  const [state, change] = useFields("intervals", {
    filter: "",
    group: "",
    start: "1",
    count: "250",
  });
  const sets = grid.tiers.flatMap((t, i) =>
    t.point ? [] : [[String(i), t.name] as const],
  );
  const at = grid.tiers[tier]?.point ? Number(sets[0]?.[0] ?? 0) : tier;
  const other = sets.find(([s]) => s === state.group && +s !== at)?.[0] ?? "";
  const current = grid.tiers[at],
    group = other ? grid.tiers[+other] : undefined;
  const [msg, warn] = useState(""),
    [progress, show] = useState<number | null>(null),
    [total, count] = useState(0);
  const [data, update] = useState<{
    key: string;
    grid: TimeGrid;
    results: Measurement[];
  } | null>(null);
  const ref = useRef<Worker | null>(null);
  const signature = JSON.stringify([f, state, channel, file.hash, at, other]);
  const results =
    data?.key === signature && grid === data.grid ? data.results : null;
  const filtered = current.items.filter(
    (s) =>
      s.label.trim() &&
      (!state.filter.trim() ||
        s.label.trim().normalize() === state.filter.trim().normalize()),
  ).length;
  const stop = () => {
    ref.current?.terminate();
    ref.current = null;
    show(null);
  };
  useEffect(() => {
    stop();
    warn("");
    return () => ref.current?.terminate();
  }, [signature, grid]);
  function run() {
    stop();
    warn("");
    update(null);
    try {
      const settings = voiceConfig(f);
      const segments = prepareSegments(
        current,
        group,
        file.sr,
        grid.min,
        signal.length,
        state.filter,
        integer(number(state.start), 1, 60000),
        integer(number(state.count), 1, 1000),
      );
      const worker = new Worker(
        new URL("./intervals.worker.ts", import.meta.url),
        { type: "module" },
      );
      primeWorker(worker);
      ref.current = worker;
      worker.onmessage = ({ data }) => {
        if (ref.current !== worker) return;
        if (data.done) {
          show(data.done);
          return;
        }
        if (data.error) warn(data.error);
        else update({ key: signature, grid, results: data.rows });
        stop();
      };
      worker.onerror = () => {
        if (ref.current === worker) {
          stop();
          warn(
            tx("측정 중 오류가 발생했습니다. 분석할 구간 수를 줄여 다시 시도하세요."),
          );
        }
      };
      show(0);
      count(segments.length);
      worker.postMessage({ segments, signal, rate: file.sr, settings });
    } catch (e) {
      stop();
      warn((e as Error).message);
    }
  }
  if (!sets.length)
    return (
      <InfoBox>
        {tx("구간 주석 층을 추가하세요. 시점 주석에는 길이가 없습니다.")}
      </InfoBox>
    );
  const rate = Math.round(Number(f.ceiling) * 2);
  const ctx =
    file.name +
    " / " +
    (channel === "mix" ? tx("채널 평균") : tx("{0}채널", +channel + 1)) +
    " / " +
    current.name +
    (group ? " / " + group.name : "");
  const detail =
    tx("{0} / F0 {1} ~ {2} Hz / 창 {3} ms / 간격 {4} ms / 기준 {5} / LPC {6}차 / {7} Hz", ctx, f.floor, f.max, f.window, f.step, f.threshold, f.order, rate);
  const rows = results ? intervalRows(results) : [];
  return (
    <div className="stack" aria-busy={progress !== null}>
      <Panel
        title={tx("주석별 일괄 측정")}
        sub={tx("이름이 있는 구간만 측정합니다. 한 번에 최대 1,000개, 합계 300초까지")}
        actions={
          progress !== null ? (
            <Btn onClick={stop} icon={<Square />}>
              {tx("측정 중지")}
            </Btn>
          ) : (
            <Btn
              look="primary"
              icon={<AudioLines />}
              onClick={run}
              disabled={!filtered}
            >
              {tx("구간별 측정")}
            </Btn>
          )
        }
      >
        <div className="edge-fields">
          <Pick
            label={tx("분석할 층")}
            items={sets}
            value={String(at)}
            set={(v) => {
              choose(+v);
              change("start", "1");
            }}
          />
          <Pick
            label={tx("상위 층")}
            items={[
              ["", tx("사용 안 함")],
              ...sets.filter(([s]) => Number(s) !== at),
            ]}
            value={other}
            set={(s) => change("group", s)}
          />
          <Field
            label={tx("구간 이름")}
            value={state.filter}
            set={(s) => change("filter", s)}
            placeholder={tx("전체")}
          />
          <Field
            label={tx("시작 순번")}
            value={state.start}
            set={(s) => change("start", s)}
          />
          <Field
            label={tx("구간 수")}
            value={state.count}
            set={(s) => change("count", s)}
          />
        </div>
        <Row className="between">
          <small>{tx("조건에 맞는 구간")} {filtered}{txSuffix("개")}</small>
          {progress !== null && (
            <span role="status">
              {progress} / {total}
            </span>
          )}
        </Row>
        {!filtered && (
          <InfoBox>
            {tx("이름을 확인하거나 ‘구간과 시점 주석’에서 구간을 지정하세요.")}
          </InfoBox>
        )}
        <details className="audio-advanced">
          <summary>{tx("음향 분석과 공유하는 측정 설정")}</summary>
          <Fields
            set={set}
            fields={f}
            columns={3}
            items={[
              ["floor", tx("F0 하한"), "Hz"],
              ["max", tx("F0 상한"), "Hz"],
              ["ceiling", tx("주파수 상한"), "Hz"],
              ["step", tx("시간 간격"), "ms"],
              ["window", tx("Hann 창"), "ms"],
              ["threshold", tx("최소 주기성")],
              ["order", tx("LPC 차수")],
            ]}
          />
          <Row className="end">
            <Reset onClick={() => reset(voiceDefaults(file.sr))} />
          </Row>
        </details>
        {msg && <InfoBox error>{msg}</InfoBox>}
      </Panel>
      {results && (
        <>
          <Metrics
            rows={[
              [tx("주석 구간"), results.length],
              [tx("F0 측정"), results.filter((r) => r.f0 !== null).length],
              [
                tx("주석 길이 합계"),
                fmt(results.reduce((v, r) => v + r.duration, 0) / 1000),
                "s",
              ],
            ]}
          />
          <Panel
            title={tx("구간별 측정값")}
            sub={detail}
            actions={
              <>
                <ToStats
                  title={tx("구간별 측정값")}
                  head={intervalHead.map(k => tx(k))}
                  rows={rows}
                  detail={detail}
                />
                <CSV name="intervals" rows={[intervalHead, ...rows]} />
                <Btn
                  icon={<FileDown />}
                  onClick={() =>
                    download(
                      "intervals",
                      "json",
                      JSON.stringify({
                        software: "Calix Scholar 1.0",
                        file: file.name,
                        sha256: file.hash,
                        sampleRate: file.sr,
                        channel: channel === "mix" ? "mix" : +channel + 1,
                        base: grid.min,
                        layer: current.name,
                        contextLayer: group?.name ?? null,
                        options: voiceConfig(f),
                        rate,
                        intervals: results,
                      }),
                    ).catch(report)
                  }
                >
                  {tx("측정 조건 JSON")}
                </Btn>
              </>
            }
          >
            <small data-record="measure-batch">{ctx}</small>
            <Grid
              head={intervalHead.map(k => tx(k))}
              rows={rows}
              label={tx("구간별 측정값")}
              pageSize={12}
              onRow={(i) => {
                locate([results[i].a, results[i].b]);
                document
                  .querySelector(".voice-library")
                  ?.scrollIntoView({ block: "start" });
              }}
            />
          </Panel>
        </>
      )}
      <Method title={tx("결측치와 집계 기준")}>
        <p>
          {tx("상위 층에서는 분석 구간의 중점을 포함하는 이름을 가져옵니다. 시작은 포함하고 끝은 제외합니다. 시작 순번과 구간 수는 필터를 적용한 뒤의 순서입니다.")}
        </p>
        <p>
          {tx("측정값은 선택한 채널과 주석 경계 안의 표본만 사용합니다. F0와 LPC는 유효 프레임의 중앙값입니다. LPC 봉우리를 포먼트로 확정하지 않습니다. 무음이나 짧은 구간은 행을 유지하고 계산할 수 없는 값을 비웁니다. 60초가 넘으면 비고에 사유를 적습니다.")}
        </p>
        <p>
          {tx("JSON의 표본 번호는 0부터 시작하며 first 이상 last 미만입니다. 주석 층을 수정하면 재측정하세요.")}
        </p>
      </Method>
    </div>
  );
}
