import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Crop, FlipHorizontal2, ImagePlus, RotateCcw, Trash2, ZoomIn, ZoomOut } from "lucide-react";
import { Modal, useCalix } from "./App";
import { rpc } from "./bridge";
import { t, useLanguage } from "./i18n";
import { clockId, clockNames, clockParts, type ClockId } from "./clockThemes";
import { Backdrop } from "./ClockScenes";
import {
  clamp,
  cropWindow,
  defaultStyle,
  exportCrop,
  filters,
  resetEffects,
  scenes,
  sliders,
  type ClockStyle,
  type Scene,
} from "./clockStyle";
import "./clock-editor.css";

export function useClockPhoto(key: string, exam = false) {
  const { data } = useCalix();
  const context = data.plannerContext;
  const tag = String(context) + (exam ? "-exam:" : "-home:") + key;
  const [entry, load] = useState({ tag: "", photo: "", error: "" });
  useEffect(() => {
    if (!key) {
      load({ tag: "", photo: "", error: "" });
      return;
    }
    let stopped = false;
    void rpc<string>("clock.photo", { key, context, exam }).then(
      (photo) => {
        if (!stopped) load({ tag, photo, error: "" });
      },
      () => {
        if (!stopped) load({ tag, photo: "", error: "시계 배경 사진을 확인하세요." });
      },
    );
    return () => {
      stopped = true;
    };
  }, [key, tag, context, exam]);
  return entry.tag === tag ? entry : { photo: "", error: "" };
}

const centered = { x: 50, y: 50, zoom: 1 };
type CropState = typeof centered;
type Picture = { image: HTMLImageElement; pos: CropState };

function CropView({
  picture,
  exam,
  change,
}: {
  picture: Picture;
  exam: boolean;
  change: (s: CropState) => void;
}) {
  const { image, pos } = picture;
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; fx: number; fy: number; pos: CropState; id: number } | null>(
    null,
  );
  const w = image.naturalWidth,
    h = image.naturalHeight;
  const rect = cropWindow(w, h, pos.zoom, pos.x, pos.y, exam);
  function zoom(value: number) {
    change({ ...pos, zoom: Math.round(clamp(value, 1, 6) * 100) / 100 });
  }
  return (
    <div className="clock-crop-tools">
      <div
        ref={root}
        role="group"
        tabIndex={0}
        className="clock-crop-view"
        aria-label={t("사진 위치 조정")}
        style={{ aspectRatio: exam ? "16/9" : "20/7" }}
        onWheel={(e) => zoom(pos.zoom + (e.deltaY > 0 ? -0.1 : 0.1))}
        onPointerDown={(e) => {
          if (e.button !== 0 || drag.current) return;
          const area = e.currentTarget.getBoundingClientRect();
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            fx: w === rect.width ? 0 : (100 * rect.width) / ((w - rect.width) * area.width),
            fy: h === rect.height ? 0 : (100 * rect.height) / ((h - rect.height) * area.height),
            pos,
            id: e.pointerId,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          change({
            ...pos,
            x: clamp(d.pos.x - (e.clientX - d.x) * d.fx, 0, 100),
            y: clamp(d.pos.y - (e.clientY - d.y) * d.fy, 0, 100),
          });
        }}
        onLostPointerCapture={(e) => {
          if (drag.current?.id === e.pointerId) drag.current = null;
        }}
        onKeyDown={(e) => {
          const by = e.shiftKey ? 12 : 2;
          if (e.key === "+" || e.key === "=") zoom(pos.zoom + 0.1);
          else if (e.key === "-") zoom(pos.zoom - 0.1);
          else if (e.key === "Home") change(centered);
          else if (e.key === "ArrowUp" || e.key === "ArrowDown")
            change({ ...pos, y: clamp(pos.y + (e.key === "ArrowUp" ? -by : by), 0, 100) });
          else if (e.key === "ArrowLeft" || e.key === "ArrowRight")
            change({ ...pos, x: clamp(pos.x + (e.key === "ArrowLeft" ? -by : by), 0, 100) });
          else return;
          e.preventDefault();
        }}
      >
        <img
          alt=""
          src={image.src}
          draggable={false}
          style={{
            width: (100 * w) / rect.width + "%",
            left: (-100 * rect.x) / rect.width + "%",
            top: (-100 * rect.y) / rect.height + "%",
          }}
        />
        <span />
      </div>
      <div className="clock-zoom">
        <button
          type="button"
          className="icon-button"
          aria-label={t("축소")}
          disabled={pos.zoom <= 1}
          onClick={() => zoom(pos.zoom - 0.2)}
        >
          <ZoomOut size={16} />
        </button>
        <input
          type="range"
          min="100"
          max="600"
          aria-label={t("확대 비율")}
          value={Math.round(pos.zoom * 100)}
          onChange={(e) => zoom(Number(e.target.value) / 100)}
        />
        <button
          type="button"
          className="icon-button"
          aria-label={t("확대")}
          disabled={pos.zoom >= 6}
          onClick={() => zoom(pos.zoom + 0.2)}
        >
          <ZoomIn size={16} />
        </button>
        <output>{Math.round(pos.zoom * 100)}%</output>
        <button
          type="button"
          className="icon-button"
          aria-label={t("초기화")}
          onClick={() => change(centered)}
        >
          <RotateCcw size={15} />
        </button>
      </div>
      <small>{t("드래그 또는 방향키로 위치 조정")}</small>
    </div>
  );
}

type UpdateStyle = (patch: Partial<ClockStyle>) => void;
function Effects({ style, update, exam }: { style: ClockStyle; update: UpdateStyle; exam: boolean }) {
  return (
    <div className="clock-effects">
      <div className="clock-chips">
        {(Object.keys(filters) as Array<keyof typeof filters>).map((id) => (
          <button
            type="button"
            key={id}
            aria-pressed={id === style.effect}
            onClick={() => update({ effect: id })}
          >
            {t(filters[id][0])}
          </button>
        ))}
      </div>
      <div className="clock-sliders">
        {sliders.map(([key, label, min, max, suffix]) => (
          <label key={key}>
            <span>{t(label)}</span>
            <input
              type="range"
              value={style[key]}
              min={min}
              max={max}
              aria-label={t(label)}
              onChange={(e) => update({ [key]: Number(e.target.value) })}
              onDoubleClick={() => update({ [key]: resetEffects[key] })}
            />
            <output>
              {style[key]}
              {suffix}
            </output>
          </label>
        ))}
        <button type="button" aria-pressed={style.flip} onClick={() => update({ flip: !style.flip })}>
          <FlipHorizontal2 size={15} />
          {t("좌우 반전")}
        </button>
      </div>
      <div className="clock-editor-tools">
        {!exam && (
          <div className="clock-chips">
            {(["left", "right"] as const).map((side, i) => (
              <button
                type="button"
                key={side}
                aria-pressed={side === style.align}
                onClick={() => update({ align: side })}
              >
                {t(i ? "시계 오른쪽" : "시계 왼쪽")}
              </button>
            ))}
          </div>
        )}
        <div className="clock-chips">
          {(["white", "black"] as const).map((ink, i) => (
            <button type="button" key={ink} aria-pressed={ink === style.ink} onClick={() => update({ ink })}>
              {t(i ? "검은 글자" : "흰 글자")}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => update({ ...resetEffects, ink: "white", align: "left" })}>
          <RotateCcw size={14} />
          {t("초기화")}
        </button>
      </div>
    </div>
  );
}

function SceneGrid({
  style,
  update,
  photo,
  select,
}: {
  style: ClockStyle;
  update: UpdateStyle;
  photo: string;
  select: () => void;
}) {
  const [hour] = useState(() => clockParts(Date.now()).h);
  return (
    <>
      <div className="clock-scenes">
        {([...Object.keys(scenes).filter((k) => k !== "photo")] as Scene[]).map((scene) => (
          <button
            key={scene}
            type="button"
            aria-pressed={style.scene === scene}
            onClick={() =>
              update({
                scene,
                ...(scene === "linen" ? { ink: "black" } : style.scene === "linen" ? { ink: "white" } : {}),
              })
            }
          >
            <span>
              <Backdrop
                sample
                hour={hour}
                style={{ ...defaultStyle, scene, start: style.start, end: style.end }}
              />
            </span>
            <small>{t(scenes[scene])}</small>
          </button>
        ))}
      </div>
      <div className="clock-editor-tools">
        <button type="button" onClick={select}>
          <ImagePlus size={16} />
          {t(photo ? "사진 교체" : "사진 불러오기")}
        </button>
        {photo && (
          <button
            type="button"
            className="clock-photo-pick"
            aria-pressed={style.scene === "photo"}
            onClick={() => update({ scene: "photo" })}
          >
            <img alt="" src={photo} />
            {t("내 사진")}
          </button>
        )}
        {style.scene === "gradient" &&
          (["start", "end"] as const).map((side, i) => (
            <label key={side}>
              {t(i ? "끝 색상" : "시작 색상")}
              <input type="color" value={style[side]} onChange={(e) => update({ [side]: e.target.value })} />
            </label>
          ))}
      </div>
    </>
  );
}
type EditorProps = {
  onClose: () => void;
  clock?: ClockId;
  children?: ReactNode;
  preview: (style: ClockStyle, photo: string) => ReactNode;
};
export function ClockEditor({ onClose, clock, children, preview }: EditorProps) {
  useLanguage();
  const { data, mutate } = useCalix();
  const exam = !clock;
  const [initial] = useState(() => (exam ? data.examStyle : data.clockStyle) ?? defaultStyle);
  const [style, setStyle] = useState(initial);
  const [context] = useState(data.plannerContext);
  const [panel, choose] = useState(exam ? "background" : "face");
  const { photo: existing, error: oldError } = useClockPhoto(initial.photoKey, exam);
  const [draft, edit] = useState<string>();
  const [cropping, setCrop] = useState<Picture>();
  const [original, setOriginal] = useState<Picture>();
  const [busy, wait] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const resources = useRef(new Set<string>());
  useEffect(() => {
    const urls = resources.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);
  useEffect(() => {
    if (context !== data.plannerContext) onClose();
  }, [context, data.plannerContext, onClose]);
  const photo = draft ?? existing;
  const dirty =
    draft !== undefined ||
    (!!clock && clock !== clockId(data.preferences.home_clock)) ||
    (Object.keys(initial) as Array<keyof ClockStyle>).some((key) => style[key] !== initial[key]);
  function update(patch: Partial<ClockStyle>) {
    setStyle((s) => ({ ...s, ...patch }));
    setError("");
  }
  function forget(item?: Picture) {
    const url = item?.image.src;
    if (url && resources.current.delete(url)) URL.revokeObjectURL(url);
  }
  async function prepare(file?: File) {
    if (busy) return;
    if (!file && original) {
      setCrop(original);
      return;
    }
    setError("");
    wait(true);
    let url = "";
    try {
      if (
        file &&
        (!["image/webp", "image/png", "image/jpeg", "image/avif", "image/bmp"].includes(file.type) ||
          file.size > 40 * 1024 * 1024)
      )
        throw new Error("사진은 40MB 이하의 JPG, PNG, WebP, AVIF, BMP만 지원합니다.");
      url = file ? URL.createObjectURL(file) : photo;
      if (file) resources.current.add(url);
      const image = new Image();
      image.src = url;
      await image.decode();
      if (!image.naturalWidth || image.naturalWidth * image.naturalHeight > 65_000_000)
        throw new Error("사진 해상도를 낮춘 뒤 다시 선택하세요.");
      setCrop({ image, pos: centered });
    } catch (e) {
      if (url && resources.current.delete(url)) URL.revokeObjectURL(url);
      setError(e instanceof DOMException ? "사진을 열지 못했습니다." : (e as Error).message);
    } finally {
      wait(false);
    }
  }
  function finishCrop() {
    if (!cropping) return;
    try {
      const { zoom, x, y } = cropping.pos;
      const src = exportCrop(cropping.image, zoom, x, y, exam);
      if (original?.image !== cropping.image) forget(original);
      setOriginal(cropping);
      edit(src);
      update({ scene: "photo" });
      setCrop(undefined);
      choose("adjustments");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function apply() {
    if (!dirty || busy) return;
    wait(true);
    setError("");
    try {
      await mutate(
        exam ? "clock.exam.save" : "preferences.save",
        { context, ...(clock ? { home_clock: clock } : {}), clockStyle: style, clockPhoto: draft },
        { inlineError: true },
      );
      onClose();
    } catch (e) {
      setError((e as Error).message);
      wait(false);
    }
  }
  const panels = [...(!exam ? [["face", "시계"]] : []), ["background", "배경"], ["adjustments", "효과"]];
  const message = error || (draft === undefined ? oldError : "");
  return (
    <Modal
      title={t(cropping ? "사진 자르기" : exam ? "시험 시계 배경" : "홈 시계")}
      className={"clock-picker" + (exam ? " exam-clock-picker" : "")}
      wide
      onClose={() => {
        if (!busy) onClose();
      }}
      headerActions={
        !cropping && (
          <div className="clock-switch">
            {panels.map(([id, title]) => (
              <button
                type="button"
                key={id}
                aria-pressed={panel === id}
                disabled={busy}
                onClick={() => choose(id)}
              >
                {t(title)}
              </button>
            ))}
          </div>
        )
      }
    >
      <input
        type="file"
        hidden
        ref={input}
        accept="image/jpeg,image/png,image/webp,image/avif,image/bmp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void prepare(file);
        }}
      />
      {cropping ? (
        <CropView picture={cropping} exam={exam} change={(pos) => setCrop({ ...cropping, pos })} />
      ) : (
        <>
          <div className="clock-selection" aria-label={t("미리보기")}>
            {preview(style, photo)}
          </div>
          <fieldset className="clock-choice-body" key={panel} disabled={busy}>
            {panel === "face" ? (
              children
            ) : panel === "adjustments" ? (
              <Effects style={style} update={update} exam={exam} />
            ) : (
              <>
                <SceneGrid
                  style={style}
                  update={update}
                  photo={photo}
                  select={() => input.current?.click()}
                />
                {(photo || (initial.photoKey && draft === undefined)) && (
                  <div className="clock-photo-actions">
                    {photo && (
                      <button type="button" onClick={() => void prepare()}>
                        <Crop size={14} />
                        {t("다시 자르기")}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        forget(original);
                        setOriginal(undefined);
                        edit("");
                        update({ scene: style.scene === "photo" ? "auto" : style.scene });
                      }}
                    >
                      <Trash2 size={14} />
                      {t("사진 삭제")}
                    </button>
                  </div>
                )}
              </>
            )}
          </fieldset>
        </>
      )}
      {!!message && <small role="alert">{t(message)}</small>}
      <div className="dialog-actions">
        <strong className="chosen-clock" aria-live="polite">
          {cropping
            ? exam
              ? "16 : 9"
              : "20 : 7"
            : clock && panel === "face"
              ? t(clockNames[clock])
              : t(scenes[style.scene])}
        </strong>
        {cropping ? (
          <>
            <button
              type="button"
              onClick={() => {
                if (original?.image !== cropping.image) forget(cropping);
                setCrop(undefined);
                setError("");
              }}
            >
              {t("취소")}
            </button>
            <button type="button" className="primary" onClick={finishCrop}>
              <Crop size={15} />
              {t("자르기")}
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={onClose}>
              {t("취소")}
            </button>
            <button type="button" disabled={busy || !dirty} className="primary" onClick={() => void apply()}>
              <Check size={15} />
              {t("적용")}
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}

export function ExamBackgroundPicker({
  onClose,
  sample = "45:00",
}: {
  onClose: () => void;
  sample?: string;
}) {
  return (
    <ClockEditor
      onClose={onClose}
      preview={(style, photo) => (
        <div className="exam-clock-sample" data-ink={style.ink}>
          <Backdrop style={style} hour={clockParts(Date.now()).h} photo={photo} />
          <strong style={{ fontSize: sample.length > 6 ? "20cqw" : "26cqw" }}>{sample}</strong>
        </div>
      )}
    />
  );
}
