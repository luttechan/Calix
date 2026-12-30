import { tx } from "../labels";
import { useEffect, useImperativeHandle, type Ref, useRef, useState, useMemo, type PointerEvent } from "react";
import { ImageDown, Maximize, Search } from "lucide-react";
import { Row, IconBtn, Check, Panel } from "../kit";
import { savePNG, report } from "../io";
import { clamp, fmt, type Extent } from "../math/numeric";
import type { VoiceResult } from "./acoustics";
import type { Tier } from "./textgrid";
export type Analysis = {
  result: VoiceResult;
  selection: Extent;
  signature: string;
};
function heatMap(r: VoiceResult, range: number) {
  const canvas = document.createElement("canvas");
  canvas.width = r.times;
  canvas.height = r.bins;
  const ctx = canvas.getContext("2d")!,
    image = ctx.createImageData(canvas.width, canvas.height);
  const colors = [
    [15, 27, 51],
    [34, 52, 89],
    [48, 88, 135],
    [54, 144, 163],
    [129, 199, 180],
    [251, 217, 141],
    [255, 242, 195],
  ];
  for (let i = 0; i < r.times; i++)
    for (let j = 0; j < r.bins; j++) {
      const v = r.image[i * r.bins + j],
        x =
          clamp((v - r.maxDB + range) / range, 0, 0.99999) *
          (colors.length - 1),
        k = Math.floor(x),
        pixel = ((r.bins - 1 - j) * r.times + i) * 4;
      for (let c = 0; c < 3; c++)
        image.data[pixel + c] = Math.round(
          colors[k][c] + (colors[k + 1][c] - colors[k][c]) * (x - k),
        );
      image.data[pixel + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
export function Spectrogram({ run }: { run: Analysis }) {
  const [s, set] = useState(66),
    [show, toggle] = useState(true);
  const ref = useRef<HTMLCanvasElement>(null);
  const r = run.result,
    latest = useMemo(() => heatMap(r, s), [r, s]);
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#f9fbff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const left = 120,
      top = 50,
      h = 435,
      w = 1420;
    ctx.drawImage(latest, left, top, w, h);
    ctx.fillStyle = "#223651";
    ctx.font = "23px Segoe UI, Malgun Gothic";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let j = 0; j <= 5; j++)
      ctx.fillText(
        String(Math.round(r.ceiling * (1 - j / 5))),
        left - 14,
        top + (j * h) / 5,
      );
    ctx.fillText("Hz", left - 14, 20);
    ctx.fillText("s", 1585, top + h + 36);
    const first = r.points[0].t - r.dt / 2;
    ctx.textAlign = "center";
    for (let j = 0; j <= 6; j++)
      ctx.fillText(
        (first + (j * r.times * r.dt) / 6).toFixed(3),
        left + (j * w) / 6,
        top + h + 36,
      );
    if (show) {
      ctx.fillStyle = "#ff8c9b";
      for (const p of r.points)
        if (p.f0) {
          ctx.beginPath();
          ctx.arc(
            left + (w * (p.t - first)) / (r.times * r.dt),
            top + h - (h * p.f0) / r.ceiling,
            3.9,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
    }
    ctx.fillStyle = "#354b69";
    ctx.textAlign = "left";
    ctx.fillText(
      `Hann   /   Δf ${fmt(r.df, 5)} Hz   /   ${s} dB${show ? "    /    F0 (pink)" : ""}`,
      left,
      22,
    );
  }, [r, latest, show, s]);
  return (
    <Panel
      title={tx("스펙트로그램")}
      actions={
        <>
          <Check checked={show} set={toggle} label="F0" />
          <input
            type="range"
            style={{ width: 90 }}
            min="30"
            max="95"
            step="1"
            value={s}
            onChange={(e) => set(+e.target.value)}
            aria-label={tx("표시 범위 dB")}
          />
          <small>{s} dB</small>
          <IconBtn
            label={tx("스펙트로그램 PNG")}
            onClick={() => savePNG(ref.current!, "spectrogram").catch(report)}
          >
            <ImageDown />
          </IconBtn>
        </>
      }
    >
      <canvas
        ref={ref}
        width={1600}
        height={552}
        aria-label={tx("시간 주파수 스펙트로그램")}
        style={{ display: "block", width: "100%", borderRadius: 7 }}
      />
    </Panel>
  );
}
type Playhead = Ref<(time: number | null) => void>;

function PlaybackHead({ target, a, b }: { target: Playhead; a: number; b: number }) {
  const [time, move] = useState<number | null>(null);
  useImperativeHandle(target, () => move, []);
  if (time == null || time < a || time > b || b <= a) return null;
  return <div className="voice-head" style={{ left: ((time - a) / (b - a)) * 100 + "%" }} />;
}

export function Wave({
  samples,
  sr,
  setRange,
  selected,
  tier,
  base,
  playhead,
}: {
  samples: Float32Array;
  sr: number;
  setRange: (r: Extent) => void;
  selected: Extent | null;
  tier: Tier;
  base: number;
  playhead: Playhead;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [view, zoom] = useState<Extent | null>(null),
    [hint, tell] = useState<Extent | null>(null);
  const start = useRef<{ id: number; at: number } | null>(null);
  function cancel(e: PointerEvent<HTMLDivElement>) {
    if (start.current?.id !== e.pointerId) return;
    start.current = null;
    tell(null);
  }
  const a = view?.[0] ?? base,
    b = view?.[1] ?? base + samples.length / sr;
  const at = (t: number) => ((t - a) / (b - a)) * 100;
  const rangeToView = hint || selected;
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d")!,
      w = canvas.width,
      h = canvas.height;
    ctx.fillStyle = "#f5f8fe";
    ctx.fillRect(0, 0, w, h);
    ctx.font = "23px Segoe UI,Malgun Gothic";
    for (let i = 0; i <= 8; i++) {
      ctx.fillStyle = "#d5deed";
      ctx.fillRect(Math.round((w * i) / 8), 20, 1, h - 55);
      ctx.fillStyle = "#536483";
      ctx.textAlign = i === 0 ? "left" : i === 8 ? "right" : "center";
      ctx.fillText(
        (a + ((b - a) * i) / 8).toFixed(b - a < 1 ? 4 : 3),
        (w * i) / 8,
        h - 10,
      );
    }
    const y = 127,
      dy = 91;
    ctx.fillStyle = "#adbcd4";
    ctx.fillRect(0, y, w, 1);
    const l = Math.max(0, Math.round((a - base) * sr)),
      r = Math.min(samples.length, Math.round((b - base) * sr));
    ctx.fillStyle = "#466aaf";
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < w; i++) {
      const lo = l + Math.floor(((r - l) * i) / w),
        end = Math.min(samples.length, l + Math.floor(((r - l) * (i + 1)) / w));
      let min = samples[lo],
        max = min;
      for (let j = lo + 1; j < end; j++) {
        max = Math.max(max, samples[j]);
        min = Math.min(min, samples[j]);
      }
      if (r - l > w)
        ctx.fillRect(
          i,
          y - clamp(max, -1, 1) * dy,
          1.35,
          Math.max(1, clamp(max, -1, 1) * dy - clamp(min, -1, 1) * dy),
        );
      else ctx.lineTo(i, y - clamp(min, -1, 1) * dy);
    }
    ctx.stroke();
    const x = (t: number) => (w * (t - a)) / (b - a);
    for (const v of tier.items) {
      if (v.a > b || v.b < a) continue;
      const left = x(v.a),
        right = x(v.b);
      ctx.fillStyle = "#734fb3";
      ctx.fillRect(left, 6, 2, h - 54);
      if (!tier.point) {
        ctx.fillRect(right, 6, 2, h - 54);
        ctx.fillStyle = "#855fc824";
        ctx.fillRect(left, 224, right - left, 37);
      }
      ctx.fillStyle = "#493187";
      ctx.textAlign = "left";
      if (tier.point || right - left > 18)
        ctx.fillText(
          v.label,
          Math.max(4, left + 4),
          250,
          tier.point ? 160 : Math.min(w, right - left - 8),
        );
    }
  }, [samples, sr, a, b, tier, base]);
  function time(e: PointerEvent<HTMLDivElement>) {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    if (width <= 0) return a;
    const t = a + (b - a) * clamp((e.clientX - left) / width, 0, 1);
    return base + Math.round((t - base) * sr) / sr;
  }
  return (
    <>
      <Row className="between">
        <small>
          {hint
            ? hint[0].toFixed(4) + " – " + hint[1].toFixed(4) + " s"
            : tx("파형을 드래그해 구간을 지정합니다.")}
        </small>
        <Row className="tight">
          <IconBtn
            label={tx("선택 구간 확대")}
            disabled={!selected || selected[0] >= selected[1]}
            onClick={() => zoom(selected)}
          >
            <Search />
          </IconBtn>
          <IconBtn label={tx("파형 전체 보기")} onClick={() => zoom(null)}>
            <Maximize />
          </IconBtn>
          <IconBtn
            label={tx("파형 PNG")}
            onClick={() => savePNG(ref.current!, "waveform").catch(report)}
          >
            <ImageDown />
          </IconBtn>
        </Row>
      </Row>
      <div
        className="voice-wave"
        onPointerDown={(e) => {
          if (e.button !== 0 || start.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = {id: e.pointerId, at: time(e)};
        }}
        onPointerMove={(e) => {
          if (start.current?.id === e.pointerId) {
            const s = start.current.at;
            const t = time(e);
            tell([Math.min(s, t), Math.max(s, t)]);
          }
        }}
        onPointerUp={(e) => {
          if (start.current?.id !== e.pointerId) return;
          const s = start.current.at;
          const q = time(e);
          start.current = null;
          tell(null);
          setRange([Math.min(s, q), Math.max(s, q)]);
        }}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
      >
        <canvas
          ref={ref}
          aria-label={tx("음성 파형과 선택 구간")}
          width="1800"
          height="308"
        />
        {rangeToView && (
          <div
            className="voice-range"
            style={{
              left: at(rangeToView[0]) + "%",
              width: Math.max(0, at(rangeToView[1]) - at(rangeToView[0])) + "%",
            }}
          />
        )}
        <PlaybackHead target={playhead} a={a} b={b} />
      </div>
    </>
  );
}
