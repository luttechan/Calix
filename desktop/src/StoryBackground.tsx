import { useRef, type ChangeEvent } from "react";
import { Check, ImagePlus, RotateCcw, X } from "lucide-react";
import { t } from "./i18n";
import { rpc } from "./bridge";
import { canEquipScene, inventoryScenes, storyLandscape } from "./FocusScenery";
import { spacePictureUrl } from "./AssistantSpaceMap";
import { transcendenceStages } from "./transcendencePreview";
import { landingArt } from "./FinalRoute";
import { renderWorldEnd } from "./worldEndArt";
import { loadSurface, localImage } from "./studyPhotos";
import { effects, type StoryBook, type StoryCard, type VisualEffect } from "./storyModel";
import type { useStoryBackground } from "./useStoryMedia";
import desk from "../../asset/style/stories/study-window.webp";

async function spaceScene(id: string) {
  if (id === "first-sky") {
    const frame = document.createElement("canvas");
    frame.width = 384;
    frame.height = 216;
    renderWorldEnd(frame.getContext("2d")!, "sky", 0);
    return frame;
  }
  return await loadSurface(id === "returned-orchard" ? landingArt : spacePictureUrl(id));
}
async function levelScene(index: number) {
  const { columns, rows, cell, src } = transcendenceStages[index].background;
  const image = await loadSurface(src);
  const layer = document.createElement("canvas");
  const w = (layer.width = Math.floor(image.naturalWidth / columns));
  const h = (layer.height = Math.floor(image.naturalHeight / rows));
  layer
    .getContext("2d")!
    .drawImage(image, (cell % columns) * w, Math.floor(cell / columns) * h, w, h, 0, 0, w, h);
  return layer;
}
const ranges = [
  ["blur", "흐리게", 0, 32, 1],
  ["tint", "색감", 0, 80, 1],
  ["zoom", "확대", 1, 3, 0.05],
  ["x", "좌우", 0, 100, 1],
  ["y", "상하", 0, 100, 1],
] as const;
export default function StoryBackground({
  card,
  context,
  photos,
  background,
  effect,
  change,
}: {
  card: StoryCard;
  context: string;
  photos: StoryBook[];
  background: ReturnType<typeof useStoryBackground>;
  effect: VisualEffect;
  change: (e: VisualEffect) => void;
}) {
  const { id, choose, photo, look, tune, reset, error, clear } = background;
  const file = useRef<HTMLInputElement>(null);
  const local = (e: ChangeEvent<HTMLInputElement>) => {
    const item = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (item) choose("local", () => localImage(item));
  };
  const scenes =
    card.kind === "orchard"
      ? inventoryScenes.filter((m) => canEquipScene(m, card.sceneryDays, card.oathRank))
      : [];
  const space = card.kind === "orchard" ? card.space : null;
  const original = card.kind === "orchard" ? transcendenceStages[card.tier - 20] : undefined;
  function landscape(code: string) {
    if (code === "space" && space) choose(code, () => spaceScene(space.id));
    else if (code === "level" && original && card.kind === "orchard")
      choose(code, () => levelScene(card.tier - 20));
    else if (code === "campus") choose(code, () => storyLandscape(loadSurface));
    else {
      const owned = scenes.find((p) => p.id === code);
      if (owned) choose(code, () => storyLandscape(loadSurface, owned.id));
    }
  }
  return (
    <>
      <div className="story-block">
        <h3>{t("배경")}</h3>
        <div className="story-choice story-bg-choices">
          <button type="button" aria-pressed={!id} onClick={() => choose("")}>
            {t("기본")}
          </button>
          <button
            type="button"
            aria-pressed={id === "tulip"}
            onClick={() => choose("tulip", () => loadSurface(desk))}
          >
            <img src={desk} alt="" />
            {t("튤립")}
          </button>
          <button type="button" aria-pressed={id === "local"} onClick={() => file.current?.click()}>
            <ImagePlus size={15} />
            {t("내 사진")}
          </button>
        </div>
        <input
          type="file"
          hidden
          ref={file}
          aria-label={t("배경 사진 선택")}
          accept="image/png,image/jpeg,image/webp"
          onChange={local}
        />
        {card.kind === "orchard" && (
          <select
            className="story-scenery"
            aria-label={t("과수원 배경")}
            value={id === "tulip" || id === "local" ? "" : id}
            onChange={(e) => landscape(e.currentTarget.value)}
          >
            <option value="" disabled>
              {t("과수원 배경")}
            </option>
            {space && <option value="space">{space.label}</option>}
            {original && <option value="level">{t(original.name)}</option>}
            <option value="campus">{t("캠퍼스")}</option>
            {scenes.map((row) => (
              <option key={row.id} value={row.id}>
                {t(row.name)}
              </option>
            ))}
          </select>
        )}
        {photos.length > 0 && (
          <div className="story-album">
            {photos.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={id === p.id}
                aria-label={p.date + " (" + (p.index + 1) + ")"}
                title={p.date + " (" + (p.index + 1) + ")"}
                onClick={() =>
                  choose(p.id, async () =>
                    loadSurface(await rpc<string>("album.photo", { context, day: p.date, id: p.id })),
                  )
                }
              >
                <img src={p.thumb} alt="" />
                {id === p.id && <Check size={16} />}
              </button>
            ))}
          </div>
        )}
        {error && (
          <div role="alert" className="story-error">
            <span>{error}</span>
            <button type="button" aria-label={t("닫기")} onClick={clear}>
              <X size={15} />
            </button>
          </div>
        )}
      </div>
      <div className="story-block">
        <h3>{t("효과")}</h3>
        <div className="story-choice">
          {(Object.keys(effects) as VisualEffect[]).map((key) => (
            <button type="button" key={key} onClick={() => change(key)} aria-pressed={effect === key}>
              {t(effects[key])}
            </button>
          ))}
        </div>
      </div>
      {photo && (
        <div className="story-block">
          <div className="story-side-row">
            <h3>{t("사진 조정")}</h3>
            <button type="button" className="story-reset" onClick={reset}>
              <RotateCcw size={13} />
              {t("초기화")}
            </button>
          </div>
          {ranges.map(([prop, name, min, max, step]) => (
            <label className="story-adjust" key={prop}>
              <span>{t(name)}</span>
              <input
                type="range"
                aria-label={t(name)}
                min={min}
                max={max}
                step={step}
                value={look[prop]}
                onChange={(e) => tune({ ...look, [prop]: e.currentTarget.valueAsNumber })}
              />
              <output>
                {prop === "zoom" ? Math.round(look.zoom * 100) : look[prop]}
                {prop === "blur" ? "px" : "%"}
              </output>
            </label>
          ))}
        </div>
      )}
    </>
  );
}
