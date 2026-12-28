import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ImagePlus, Layers, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { Modal, useCalix } from "./App";
import { t } from "./i18n";
import { Valley } from "./Valley";
import { usePerformanceMode } from "./performanceMode";
import {
  glassArts,
  glassColors,
  glassDefaults,
  glassLooks,
  glassRanges,
  glassScenes,
  previewGlass,
  saveGlass,
  useGlassSettings,
  type GlassSettings,
} from "./glassTheme";

async function wallpaper(file: File) {
  if (file.size > 16 * 1024 * 1024 || !/^image\/(jpeg|png|webp)$/.test(file.type))
    throw Error();
  const image = await createImageBitmap(file);
  try {
    if (image.width * image.height > 40_000_000) throw Error();
    // Bake orientation and discard the source path and metadata. Fit the
    // preview into a bounded local preference without keeping the original.
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw Error();
    for (const size of [1600, 1200, 900, 640]) {
      const scale = Math.min(1, size / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", 0.84);
      if (url.startsWith("data:image/jpeg;base64,") && url.length <= 650_000) return url;
    }
    throw Error();
  } finally {
    image.close();
  }
}

function GlassEditor({ close, current }: { close: () => void; current: GlassSettings }) {
  const [draft, update] = useState(current);
  const performance = usePerformanceMode();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const token = useRef(0);
  const { notify } = useCalix();
  useLayoutEffect(() => {
    previewGlass(draft);
  }, [draft]);
  useLayoutEffect(
    () => () => {
      ++token.current;
      previewGlass();
    },
    [],
  );

  function change(next: Partial<GlassSettings>) {
    ++token.current;
    setError("");
    setLoading(false);
    update((d) => ({ ...d, ...next }));
  }
  async function load(file?: File) {
    if (!file) return;
    const id = ++token.current;
    setLoading(true);
    setError("");
    try {
      const photo = await wallpaper(file);
      if (id === token.current) change({ photo, art: "photo" });
    } catch {
      if (id === token.current) {
        setLoading(false);
        setError(
          t("사진을 열 수 없습니다. JPG, PNG, WebP 형식으로 16MB 이내의 사진을 선택하세요."),
        );
      }
    }
  }
  const light = glassLooks.find((x) => x.id === draft.look)!.light;
  return (
    <Modal title={t("글라스 테마")} onClose={close} className="lens-editor">
      <section className="lens-content">
        <div className="lens-gallery">
          <div className="lens-postcard" key={draft.scene}>
            <Valley name={draft.scene} />
            <span>{t(glassScenes.find(([scene]) => scene === draft.scene)![1])}</span>
          </div>
          <div className="lens-places" role="group" aria-label={t("홈 풍경")}>
            {glassScenes.map(([id, label]) => (
              <button
                type="button"
                key={id}
                aria-pressed={draft.scene === id}
                onClick={() => change({ scene: id })}
              >
                <span>
                  <Valley name={id} staticLayer small />
                </span>
                {t(label)}
              </button>
            ))}
          </div>
        </div>
        <div className="lens-adjust">
          <div className="lens-presets" role="group" aria-label={t("테마 선택")}>
            {glassLooks.map((look) => (
              <button
                type="button"
                key={look.id}
                className="lens-preset"
                aria-pressed={draft.look === look.id}
                onClick={() =>
                  change({
                    look: look.id,
                    palette: look.palette,
                    art: draft.art === "photo" ? "photo" : look.art,
                  })
                }
              >
                <span className="lens-sample" data-look={look.id} aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                  {draft.look === look.id && <Check size={14} strokeWidth={3} />}
                </span>
                <span>{t(look.label)}</span>
              </button>
            ))}
          </div>
          <div className="lens-row" role="group" aria-label={t("강조색")}>
            <span>{t("강조색")}</span>
            <div className="lens-swatches">
              {glassColors.map(([id, name, dark, day, glow]) => (
                <button
                  key={id}
                  type="button"
                  aria-label={t(name)}
                  title={t(name)}
                  aria-pressed={draft.palette === id}
                  onClick={() => change({ palette: id })}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      background:
                        "linear-gradient(135deg," +
                        (light ? day : dark) +
                        " 50%," +
                        glow +
                        " 51%)",
                    }}
                  />
                </button>
              ))}
            </div>
          </div>
          <div className="lens-row" role="group" aria-label={t("배경")}>
            <span>{t("배경")}</span>
            <div className="lens-swatches">
              {glassArts.map(([id, name]) => (
                <button
                  key={id}
                  type="button"
                  aria-label={t(name)}
                  title={t(name)}
                  aria-pressed={draft.art === id}
                  onClick={() => change({ art: id })}
                >
                  <span data-texture={id} aria-hidden="true" />
                </button>
              ))}
              {draft.photo && (
                <button
                  type="button"
                  aria-label={t("내 사진")}
                  title={t("내 사진")}
                  aria-pressed={draft.art === "photo"}
                  onClick={() => change({ art: "photo" })}
                >
                  <img src={draft.photo} alt="" />
                </button>
              )}
              <button
                type="button"
                className="lens-upload"
                title={t("사진 선택")}
                aria-label={t("사진 선택")}
                disabled={loading}
                onClick={() => input.current?.click()}
              >
                <ImagePlus size={17} />
              </button>
              <input
                type="file"
                hidden
                ref={input}
                aria-label={t("사진 선택")}
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  void load(e.currentTarget.files?.[0]);
                  e.currentTarget.value = "";
                }}
              />
              {draft.photo && (
                <button
                  type="button"
                  className="lens-remove"
                  title={t("배경 사진 삭제")}
                  aria-label={t("배경 사진 삭제")}
                  onClick={() =>
                    change({
                      photo: undefined,
                      art: draft.art === "photo" ? "silk" : draft.art,
                    })
                  }
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>
          {error && (
            <span className="lens-error" role="alert">
              {error}
            </span>
          )}
          <div className="lens-levels">
            {glassRanges.map(([key, label, min, max, suffix]) => (
              <label key={key} className="lens-row">
                <span>{t(label)}</span>
                <input
                  type="range"
                  disabled={
                    performance !== "standard" && (key === "blur" || key === "brightness")
                  }
                  aria-label={t(label)}
                  min={min}
                  max={max}
                  value={draft[key]}
                  aria-valuetext={draft[key] + suffix}
                  style={{
                    backgroundSize: ((draft[key] - min) * 100) / (max - min) + "% 100%",
                  }}
                  onChange={(e) => change({ [key]: e.currentTarget.valueAsNumber })}
                />
                <span aria-hidden="true">
                  {draft[key]}
                  {suffix}
                </span>
              </label>
            ))}
          </div>
        </div>
      </section>
      <footer>
        <button
          type="button"
          className="quiet"
          onClick={() => change({ ...glassDefaults, enabled: true, photo: undefined })}
        >
          <RotateCcw size={15} />
          {t("기본값 복원")}
        </button>
        <button type="button" className="quiet" onClick={close}>
          {t("취소")}
        </button>
        <button
          type="button"
          className="primary"
          disabled={loading}
          onClick={() => {
            if (!saveGlass(draft)) notify(t("이 PC에 테마를 저장하지 못했습니다."), true);
            close();
          }}
        >
          <Check size={16} />
          {t("완료")}
        </button>
      </footer>
    </Modal>
  );
}

export function GlassControl() {
  const current = useGlassSettings();
  const { notify } = useCalix();
  const [open, setOpen] = useState(false);
  const edit = useRef<HTMLButtonElement>(null);
  // The settings page may be switched or unmounted while a modal is open.
  useEffect(() => {
    if (!current.enabled) setOpen(false);
  }, [current.enabled]);
  return (
    <>
      <div className="setting-row lens-setting" data-setting="lens">
        <span className="lens-glyph" aria-hidden="true">
          <Layers size={21} />
        </span>
        <div>
          <strong id="lens-title">
            Calix 2.0 <span lang="en">Beta</span>
          </strong>
          <small id="lens-caption">{t("글라스 테마와 부드러운 화면 전환")}</small>
        </div>
        <button
          type="button"
          className={"switch" + (current.enabled ? " on" : "")}
          role="switch"
          aria-checked={current.enabled}
          aria-labelledby="lens-title"
          aria-describedby="lens-caption"
          onClick={() => {
            if (!saveGlass({ ...current, enabled: !current.enabled }))
              notify(t("이 PC에 테마를 저장하지 못했습니다."), true);
          }}
        >
          <i />
        </button>
      </div>
      {current.enabled && (
        <div className="lens-current" data-setting="theme">
          <button
            type="button"
            ref={edit}
            data-setting="glass"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            <span className="lens-sample" data-look={current.look} aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            <strong>{t("글라스 테마")}</strong>
            <span>{t(glassLooks.find((x) => x.id === current.look)!.label)}</span>
            <SlidersHorizontal size={18} aria-hidden="true" />
          </button>
          {open && (
            <GlassEditor
              current={current}
              close={() => {
                setOpen(false);
                edit.current?.focus({ preventScroll: true });
              }}
            />
          )}
        </div>
      )}
    </>
  );
}
