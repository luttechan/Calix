import { useMemo, useState, useRef, useEffect } from "react";
import {
  Plus,
  Trash2,
  FileAudio,
  PenLine,
  ArrowDownToLine,
  Play,
  Square,
  Undo2,
  Download,
  AudioLines,
} from "lucide-react";
import {
  Panel,
  Row,
  Field,
  Btn,
  Seg,
  FileBtn,
  Dialog,
  InfoBox,
  IconBtn,
  Empty,
  Method,
  CSV,
  Grid,
  Pick,
  Check,
  useCell,
  useLab,
} from "../kit";
import { download, report, digest } from "../io";
import { type Extent, attempt, number, fmt, clamp } from "../math/numeric";
import { waveFile, parsePCM } from "../math/signal";
import {
  blankGrid,
  serializeGrid,
  readGridFile,
  updateSpan,
  validGrid,
  captions,
  type TimeGrid,
  type Tier,
} from "./textgrid";
import { VoiceAnalysis, type AudioFile } from "./VoiceAnalysis";
import { BatchVoice } from "./BatchVoice";
import { Wave } from "./VoicePlot";

interface Session {
  hash: string;
  name: string;
  grid: TimeGrid;
  rate: number;
}
const validSessions = (x: any) =>
  Array.isArray(x) &&
  x.length <= 160 &&
  x.every(
    (q: any) =>
      q &&
      typeof q.hash === "string" &&
      /^(?:demo-v1|[a-f0-9]{64})$/.test(q.hash) &&
      typeof q.name === "string" &&
      Number.isInteger(q.rate) &&
      q.rate > 0 &&
      q.rate <= 768000 &&
      validGrid(q.grid),
  ) &&
  new Set(x.map((q) => q.hash)).size === x.length;
let memory: { id: string; file: AudioFile } | undefined;
function example() {
  const sr = 16000,
    channel = Float32Array.from({ length: sr * 2 }, (_, i) => {
      const t = i / sr,
        phase = 2 * Math.PI * (150 * t + 43 * t * t),
        amp = Math.sin((Math.PI * t) / 2) ** 2;
      return (
        amp *
        (0.48 * Math.sin(phase) +
          0.17 * Math.sin(2 * phase) +
          0.08 * Math.sin(phase * 3)) *
        (t > 0.92 && t < 1.08 ? 0 : 1)
      );
    });
  return {
    hash: "demo-v1",
    sr,
    channels: [channel],
    name: "합성음 150 ~ 322 Hz",
    native: true,
  };
}
async function decode(file: File): Promise<AudioFile> {
  if (file.size > 96 * 1024 * 1024) throw Error("한 파일은 최대 96 MiB입니다.");
  const buf = await file.arrayBuffer(),
    hash = await digest(buf);
  const wav = parsePCM(buf);
  if (wav) return { ...wav, name: file.name, hash, native: true };
  try {
    const ctx = new OfflineAudioContext(1, 1, 48000);
    const audio = await ctx.decodeAudioData(buf);
    if (audio.length * audio.numberOfChannels > 32_000_000) throw Error();
    return {
      sr: audio.sampleRate,
      name: file.name,
      hash,
      channels: Array.from({ length: audio.numberOfChannels }, (_, i) =>
        audio.getChannelData(i),
      ),
      native: false,
    };
  } catch {
    throw Error(
      "오디오를 해독할 수 없거나 표본 수가 너무 많습니다. PCM WAV로 짧게 나눈 파일을 사용하세요.",
    );
  }
}
const secs = (x: number) => String(+x.toFixed(8));
function Player({
  file,
  signal,
  range,
  base,
  cursor,
}: {
  file: AudioFile;
  signal: Float32Array;
  range: Extent | null;
  base: number;
  cursor: (x: number | null) => void;
}) {
  const ctx = useRef<AudioContext | null>(null);
  const [playing, set] = useState(false),
    [vol, volume] = useState(0.35);
  const gain = useRef<GainNode | null>(null),
    frame = useRef(0);
  function stop() {
    const old = ctx.current;
    ctx.current = null;
    gain.current = null;
    cancelAnimationFrame(frame.current);
    if (old && old.state !== "closed") void old.close();
    set(false);
    cursor(null);
  }
  useEffect(() => {
    stop();
  }, [signal, range?.[0], range?.[1]]);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      if (ctx.current) void ctx.current.close();
    },
    [],
  );
  async function play() {
    if (!range) return;
    stop();
    try {
      const start = Math.round((range[0] - base) * file.sr);
      const len = Math.round((range[1] - base) * file.sr) - start;
      if (len <= 0) throw Error("재생할 구간을 지정하세요.");
      const c = new AudioContext();
      ctx.current = c;
      const buffer = c.createBuffer(1, len, file.sr);
      buffer.getChannelData(0).set(signal.subarray(start, start + len));
      const source = c.createBufferSource(),
        level = c.createGain();
      source.buffer = buffer;
      gain.current = level;
      level.gain.value = vol;
      source.connect(level);
      level.connect(c.destination);
      await c.resume();
      if (c !== ctx.current) return;
      source.onended = () => {
        if (ctx.current === c) stop();
      };
      const now = c.currentTime;
      function tick() {
        if (ctx.current !== c) return;
        cursor(range![0] + c.currentTime - now);
        frame.current = requestAnimationFrame(tick);
      }
      source.start();
      set(true);
      tick();
    } catch (e) {
      stop();
      report(e);
    }
  }
  return (
    <Row>
      <Btn
        disabled={!range || range[0] === range[1]}
        look="tone"
        onClick={playing ? stop : play}
        icon={playing ? <Square /> : <Play />}
      >
        {playing ? "정지" : "구간 듣기"}
      </Btn>
      <input
        type="range"
        aria-label="재생 음량"
        title="재생 음량"
        min={0}
        max={1}
        value={vol}
        step=".01"
        style={{ width: 85 }}
        onChange={(e) => {
          const v = Number(e.target.value);
          volume(v);
          if (gain.current) gain.current.gain.value = v;
        }}
      />
      <small>{Math.round(vol * 100)}%</small>
    </Row>
  );
}
function SessionEditor({
  file,
  session,
  save,
}: {
  file?: AudioFile;
  session: Session;
  save: (g: TimeGrid) => void;
}) {
  const g = session.grid,
    [idx, choose] = useState(0);
  const i = Math.min(g.tiers.length - 1, idx),
    tier = g.tiers[i];
  const [prev, stash] = useState<TimeGrid | null>(null);
  const [state, set] = useCell("voiceSelection" + session.hash, {
    start: secs(g.min),
    end: secs(Math.min(g.min + 5, g.max)),
  });
  const [label, name] = useState(""),
    [editing, edit] = useState(-1),
    [issue, fail] = useState("");
  const [channel, select] = useState("0"),
    [clock, cursor] = useState<number | null>(null);
  const [modal, open] = useState(""),
    [newName, title] = useState(""),
    [point, setPoint] = useState(false);
  const [incoming, read] = useState<TimeGrid | null>(null);
  const [shown, view] = useCell("voicePanel", "analyse");
  const sig = useMemo(() => {
    if (!file) return null;
    if (channel !== "mix") return file.channels[+channel] || file.channels[0];
    const s = new Float32Array(file.channels[0].length);
    for (const c of file.channels)
      for (let i = 0; i < s.length; i++) s[i] += c[i] / file.channels.length;
    return s;
  }, [file, channel]);
  const parsed = attempt(() => {
    const a = number(state.start, "시작", g.min - 1e-8, g.max + 1e-8),
      b = number(state.end, "끝", a, g.max + 1e-8);
    return [clamp(a, g.min, g.max), clamp(b, g.min, g.max)] as Extent;
  });
  const range = parsed.ok ? parsed.value : null;
  const slice = () =>
    sig!.subarray(
      Math.round((range![0] - g.min) * session.rate),
      Math.round((range![1] - g.min) * session.rate),
    );
  function reset() {
    edit(-1);
    name("");
    fail("");
  }
  function setRange(v: Extent) {
    set({ start: secs(v[0]), end: secs(v[1]) });
    fail("");
  }
  function switchTier(k: number) {
    choose(k);
    reset();
  }
  function update(next: TimeGrid) {
    if (!validGrid(next)) {
      fail("잘못된 주석 데이터입니다.");
      return;
    }
    stash(g);
    save(next);
    reset();
  }
  function saveSpan() {
    if (!range) return;
    try {
      update(updateSpan(g, i, { a: range[0], b: range[1], label }, editing));
    } catch (e) {
      fail((e as Error).message);
    }
  }
  function changeTier(t: Tier) {
    update({ ...g, tiers: g.tiers.map((x, j) => (j === i ? t : x)) });
  }
  function addTier() {
    const u = newName.trim();
    if (!u || g.tiers.some((t) => t.name === u)) return;
    if (modal === "new") {
      update({ ...g, tiers: [...g.tiers, { name: u, point, items: [] }] });
      choose(g.tiers.length);
    } else changeTier({ ...tier, name: u });
    open("");
  }
  const emptyRange = !range || range[1] <= range[0];
  const [hide, toggle] = useState(true);
  const spans = tier.items
    .map((t, index) => ({ t, index }))
    .filter((x) => !hide || x.t.label.trim());
  return (
    <div className="stack">
      <Panel
        title={session.name}
        sub={`${fmt(g.max - g.min)} s / ${session.rate.toLocaleString()} Hz${file ? ` / ${file.channels.length}채널${file.native ? "" : " / WebView2에서 디코딩"}` : " / 원음 연결 필요"}`}
        actions={
          <>
            {file && file.channels.length > 1 && (
              <Pick
                compact
                label="오디오 채널"
                items={[
                  ...file.channels.map(
                    (_, j) => [String(j), j + 1 + "채널"] as const,
                  ),
                  ["mix", "채널 평균"],
                ]}
                value={channel}
                set={select}
              />
            )}
            <IconBtn
              label="이전 주석으로"
              disabled={!prev}
              onClick={() => {
                if (prev) {
                  update(prev);
                  switchTier(0);
                  setRange([prev.min, Math.min(prev.max, prev.min + 5)]);
                }
              }}
            >
              <Undo2 />
            </IconBtn>
            <FileBtn
              accept=".TextGrid,.textgrid,.txt"
              onFiles={async ([f]) => {
                const result = await readGridFile(f);
                if (
                  Math.abs(result.max - result.min - (g.max - g.min)) >
                  1.01 / session.rate
                )
                  throw Error("원음과 주석 파일의 길이가 다릅니다.");
                read(result);
              }}
            >
              TextGrid 열기
            </FileBtn>
            <Btn
              icon={<Download />}
              onClick={() =>
                download("annotations", "TextGrid", serializeGrid(g))
              }
            >
              TextGrid
            </Btn>
          </>
        }
      >
        {sig && file ? (
          <Wave
            samples={sig}
            sr={session.rate}
            base={g.min}
            tier={tier}
            selected={range}
            setRange={(r) => {
              reset();
              setRange(r);
            }}
            playTime={clock}
          />
        ) : (
          <InfoBox>
            같은 오디오 파일을 열면 원음과 주석을 함께 볼 수 있습니다. 파일
            내용으로 연결합니다.
          </InfoBox>
        )}
        <Row className="bottom">
          <Field
            label="시작"
            value={state.start}
            set={(v) => set({ ...state, start: v })}
            mono
            unit="s"
          />
          <Field
            label="끝"
            value={state.end}
            set={(v) => set({ ...state, end: v })}
            mono
            unit="s"
          />
          <Btn
            onClick={() => {
              reset();
              setRange([g.min, g.max]);
            }}
          >
            전체 구간
          </Btn>
          {sig && file && (
            <Player
              file={file}
              signal={sig}
              range={range}
              base={g.min}
              cursor={cursor}
            />
          )}
          {sig && (
            <Btn
              icon={<ArrowDownToLine />}
              title="선택 채널 16비트 모노 WAV"
              disabled={emptyRange}
              onClick={() => {
                try {
                  void download(
                    "selection",
                    "wav",
                    waveFile(slice(), session.rate),
                  );
                } catch (e) {
                  report(e);
                }
              }}
            >
              WAV
            </Btn>
          )}
        </Row>
        {!parsed.ok ? (
          <InfoBox error>{parsed.error}</InfoBox>
        ) : (
          <Row className="between">
            <small data-record="selection">
              {session.name} / {state.start} – {state.end} s /{" "}
              {fmt(parsed.value[1] - parsed.value[0])} s / {tier.name}
            </small>
            <small>WAV 내보내기 16비트 모노</small>
          </Row>
        )}
        <Seg
          label="음성 작업"
          items={[
            ["analyse", "음향 분석"],
            ["tiers", "구간과 시점 주석"],
            ["batch", "일괄 측정"],
          ]}
          value={file ? shown : "tiers"}
          set={view}
        />
      </Panel>
      {sig && file && shown === "analyse" ? (
        <VoiceAnalysis
          key={session.hash}
          file={file}
          signal={sig}
          range={range}
          base={g.min}
          channel={channel}
        />
      ) : sig && file && shown === "batch" ? (
        <BatchVoice
          file={file}
          signal={sig}
          channel={channel}
          grid={g}
          tier={i}
          choose={switchTier}
          locate={(r) => {
            reset();
            setRange(r);
          }}
        />
      ) : (
        <>
          <Panel
            title="주석 층"
            actions={
              <>
                <Btn
                  onClick={() => {
                    title("");
                    setPoint(false);
                    open("new");
                  }}
                  disabled={g.tiers.length >= 96}
                  icon={<Plus />}
                >
                  층 추가
                </Btn>
                <IconBtn
                  label="층 이름 변경"
                  onClick={() => {
                    title(tier.name);
                    open("rename");
                  }}
                >
                  <PenLine />
                </IconBtn>
                <IconBtn
                  label="층 삭제"
                  disabled={g.tiers.length < 2}
                  onClick={() => open("remove")}
                >
                  <Trash2 />
                </IconBtn>
              </>
            }
          >
            <Pick
              label="주석 층 선택"
              value={String(i)}
              set={(v) => switchTier(+v)}
              items={g.tiers.map((t, i) => [
                String(i),
                t.name + (t.point ? " (시점)" : " (구간)"),
              ])}
            />
            <Field
              label={
                (tier.point ? "시점 (시작 위치)" : "구간") +
                " 이름" +
                (editing < 0 ? "" : " 수정")
              }
              value={label}
              set={name}
              onEnter={saveSpan}
            />
            <Row>
              <Btn
                look="primary"
                disabled={
                  !range || (!tier.point && emptyRange) || !label.trim()
                }
                onClick={saveSpan}
              >
                {editing < 0 ? "주석 추가" : "수정 저장"}
              </Btn>
              {editing >= 0 && (
                <>
                  <Btn onClick={reset}>취소</Btn>
                  <Btn
                    look="danger"
                    onClick={() =>
                      changeTier({
                        ...tier,
                        items: tier.items.filter((_, j) => j !== editing),
                      })
                    }
                  >
                    주석 삭제
                  </Btn>
                </>
              )}
              <div className="spacer" />
              <Check label="빈 구간 숨기기" checked={hide} set={toggle} />
            </Row>
            {issue && <InfoBox error>{issue}</InfoBox>}
            <Grid
              label="구간 주석"
              head={["시작 (s)", "끝 (s)", "길이 (s)", "이름"]}
              rows={spans.map(({ t }) => [t.a, t.b, t.b - t.a, t.label])}
              onRow={(k) => {
                const { t, index } = spans[k];
                setRange([t.a, t.b]);
                name(t.label);
                edit(index);
              }}
              pageSize={10}
            />
            <Row className="end">
              <CSV
                name="tiers"
                rows={[
                  ["층", "유형", "시작 (s)", "끝 (s)", "이름"],
                  ...g.tiers.flatMap((s) =>
                    s.items.map((t) => [
                      s.name,
                      s.point ? "point" : "interval",
                      t.a,
                      t.b,
                      t.label,
                    ]),
                  ),
                ]}
              >
                전체 층 CSV
              </CSV>
              <Btn
                disabled={tier.point}
                icon={<Download />}
                onClick={() => {
                  try {
                    void download("subtitles", "srt", captions(g, i));
                  } catch (e) {
                    report(e);
                  }
                }}
              >
                이 층 자막
              </Btn>
            </Row>
          </Panel>
          <Method title="주석과 파일">
            <p>
              같은 층에서는 구간을 겹칠 수 없습니다. 말소리와 단어처럼 다른
              단위는 새 층으로 구분하세요. TextGrid는 Praat의 긴 형식과 짧은
              형식 텍스트를 읽고 긴 형식으로 씁니다. 시간 원점이 0이 아닌 경우
              자막은 파일 시작을 0으로 맞춥니다.
            </p>
          </Method>
        </>
      )}
      {incoming && (
        <Dialog
          title="주석을 바꿀까요?"
          close={() => read(null)}
          actions={
            <>
              <Btn onClick={() => read(null)}>취소</Btn>
              <Btn
                look="primary"
                onClick={() => {
                  update(incoming);
                  setRange([
                    incoming.min,
                    Math.min(incoming.max, incoming.min + 5),
                  ]);
                  switchTier(0);
                  view("tiers");
                  read(null);
                }}
              >
                교체
              </Btn>
            </>
          }
        >
          <p>
            현재 {g.tiers.length}개 층을 불러온 {incoming.tiers.length}개 층으로
            바꿉니다. 원음은 그대로 유지됩니다.
          </p>
        </Dialog>
      )}
      {modal && (
        <Dialog
          title={
            modal === "remove"
              ? "층을 삭제할까요?"
              : modal === "new"
                ? "주석 층 만들기"
                : "층 이름 변경"
          }
          close={() => open("")}
          actions={
            <>
              <Btn onClick={() => open("")}>취소</Btn>
              {modal === "remove" ? (
                <Btn
                  look="danger"
                  onClick={() => {
                    update({ ...g, tiers: g.tiers.filter((_, j) => i !== j) });
                    switchTier(0);
                    open("");
                  }}
                >
                  삭제
                </Btn>
              ) : (
                <Btn
                  look="primary"
                  onClick={addTier}
                  disabled={
                    !newName.trim() ||
                    g.tiers.some((q) => q.name === newName.trim())
                  }
                >
                  저장
                </Btn>
              )}
            </>
          }
        >
          {modal === "remove" ? (
            <p>
              {tier.name}의 주석 {tier.items.length}개가 함께 삭제됩니다.
            </p>
          ) : (
            <>
              <Field label="층 이름" value={newName} set={title} />
              {modal === "new" && (
                <Check
                  label="시점만 기록하는 층"
                  checked={point}
                  set={setPoint}
                />
              )}
            </>
          )}
        </Dialog>
      )}
    </div>
  );
}
export default function Voice() {
  const { project, patch } = useLab();
  const [deleting, askDelete] = useState(false);
  const [sessions, update] = useCell<Session[]>("sessions", [], validSessions);
  const [hash, choose] = useCell("activeAudio", "");
  const sample = useMemo(example, []);
  const [c, set] = useState(
    memory?.id === project.id ? memory.file : undefined,
  );
  const session = sessions.find((s) => s.hash === hash) ?? sessions[0];
  const [waiting, busy] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  function activate(f: AudioFile) {
    if (!mounted.current) return;
    if (!sessions.some((s) => s.hash === f.hash)) {
      if (sessions.length >= 160)
        throw Error("한 프로젝트에는 오디오 주석을 160개까지 둡니다.");
      update((s) => [
        ...s,
        {
          hash: f.hash,
          name: f.name,
          rate: f.sr,
          grid: blankGrid(f.channels[0].length / f.sr),
        },
      ]);
    }
    if (f.hash !== "demo-v1") {
      memory = { file: f, id: project.id };
      set(f);
    }
    choose(f.hash);
  }
  const file =
    session?.hash === sample.hash
      ? sample
      : c?.hash === session?.hash
        ? c
        : undefined;
  function forget() {
    if (!session) return;
    const drop = session.hash;
    if (drop === c?.hash) {
      set(undefined);
      if (memory?.id === project.id) memory = undefined;
    }
    patch((p) => {
      const keep = sessions.filter((s) => s.hash !== drop);
      const data = {
        ...p.data,
        "linguistics.sessions": keep,
        "linguistics.activeAudio": keep[0]?.hash ?? "",
      };
      delete (data as Record<string, unknown>)[
        "linguistics.voiceSelection" + drop
      ];
      return { ...p, data };
    });
    askDelete(false);
  }
  return (
    <div className="stack">
      <Panel className="voice-library">
        <Row className="between">
          <Row>
            <FileBtn
              disabled={waiting}
              look="primary"
              icon={<FileAudio />}
              accept=".wav,.mp3,.ogg,.flac,.m4a"
              onFiles={async ([f]) => {
                busy(true);
                try {
                  activate(await decode(f));
                } finally {
                  busy(false);
                }
              }}
            >
              원음 열기
            </FileBtn>
            <Btn disabled={waiting} onClick={() => activate(sample)}>
              합성음 예제
            </Btn>
          </Row>
          {session && (
            <Row className="tight">
              <Pick
                compact
                label="저장한 주석"
                items={sessions.map((q) => [
                  q.hash,
                  q.name + " / " + q.grid.tiers.length + "층",
                ])}
                value={session.hash}
                set={choose}
              />
              <IconBtn
                disabled={waiting}
                label="음성 주석 삭제"
                onClick={() => askDelete(true)}
              >
                <Trash2 />
              </IconBtn>
            </Row>
          )}
        </Row>
        {session && deleting && (
          <Dialog
            title="음성 주석을 삭제할까요?"
            close={() => askDelete(false)}
            actions={
              <>
                <Btn onClick={() => askDelete(false)}>취소</Btn>
                <Btn look="danger" onClick={forget}>
                  삭제
                </Btn>
              </>
            }
          >
            <b>{session.name}</b>
            <p>
              이 프로젝트에서 선택한 음성의 주석 {session.grid.tiers.length}개
              층을 지웁니다. 원음 파일과 기존 연구 기록은 유지됩니다.
            </p>
          </Dialog>
        )}
        <small>
          원음은 메모리에서만 사용합니다. 원본 표본 주파수를 유지하려면 PCM
          WAV를 여세요. 다른 형식은 디코딩 과정에서 48 kHz로 변환됩니다.
        </small>
      </Panel>
      {session ? (
        <SessionEditor
          key={session.hash}
          file={file}
          session={session}
          save={(g) =>
            update((ss) =>
              ss.map((q) => (q.hash === hash ? { ...q, grid: g } : q)),
            )
          }
        />
      ) : (
        <Panel title="음성 자료">
          <Empty>
            <AudioLines size={42} />
            <p>음성 파일을 열거나 2초짜리 합성음으로 분석을 시작하세요.</p>
          </Empty>
          <small>
            파일당 96 MiB, 디코딩 후 모든 채널을 합쳐 3,200만 표본까지
            지원합니다.
          </small>
        </Panel>
      )}
    </div>
  );
}
