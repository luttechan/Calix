import { useWeekStart } from "./WeekBeginning";
import { useDayInk } from "./calendarInk";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Check, Copy, Download, ImageIcon, Palette, RefreshCw } from "lucide-react";
import { Modal } from "./App";
import { DateField } from "./ChecklistDeadline";
import { t, useLanguage } from "./i18n";
import { produce } from "./orchardPets";
import { heatMetrics, metricText } from "./plannerData";
import { exportStudyImage, mayCopyImage } from "./studyImageFile";
import { usePeriod, useStoryBackground, useStoryMedia } from "./useStoryMedia";
import { paintStory } from "./storyPainter";
import {
  fileName,
  formats,
  periods,
  summaryStats,
  themes,
  type Period,
  type StoryCard,
  type StoryFormat,
  type Theme,
  type VisualEffect,
} from "./storyModel";
import StoryBackground from "./StoryBackground";
import "./storyFonts.css";
import "./story-studio.css";

const frameOptions = {
  story: ["스토리", "9:16"],
  portrait: ["피드", "4:5"],
  square: ["정사각형", "1:1"],
} as const;
const frameKeys = Object.keys(frameOptions) as StoryFormat[];
type Input = { card: StoryCard; username: string; context: string; close: () => void };

export default function StoryStudio({ card, context, username, close }: Input) {
  const language = useLanguage();
  const canvas = useRef<HTMLCanvasElement>(null);
  const mounted = useRef(false);
  const writing = useRef(false);
  const [format, resize] = useState<StoryFormat>(card.kind === "calendar" ? "portrait" : "story");
  const [theme, select] = useState<Theme>(themes[0]);
  const [effect, change] = useState<VisualEffect>("none");
  const [showName, names] = useState(!!username.trim());
  const [title, titles] = useState(true);
  const [backgroundTab, toggle] = useState(false);
  const [saving, save] = useState(false);
  const [result, report] = useState("");
  const [renderError, setRenderError] = useState(false);
  const media = useStoryMedia(card);
  const background = useStoryBackground();
  const { preset, setPreset, custom, setCustom, summary, valid, problem, retry } = usePeriod(card, context);
  const { photo, look, pending } = background;
  const name = showName ? username.trim() : "";
  const fruit = card.kind === "orchard" ? t(card.grape ? "포도" : produce[card.tier] || produce[0]) : "";
  const ready = !!summary && media.ready && !problem;
  const error = problem || media.issue || (renderError ? t("이미지를 만들지 못했습니다.") : "");
  const canSave = ready && !saving && !pending && !error && !background.error;
  const origin=useWeekStart();
  const dateInk=useDayInk(card.kind==="calendar" ? summary?.start ?? "" : "");
  const metric = card.kind === "calendar" ? card.metric : "seconds";
  const description = summary
    ? [
        name,
        fruit,
        t(heatMetrics[metric].name),
        metricText(summaryStats(summary).total, metric),
        summary.start,
        summary.end,
      ]
        .filter(Boolean)
        .join(" ")
    : "";
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!result) return;
    const id = window.setTimeout(() => report(""), 3200);
    return () => window.clearTimeout(id);
  }, [result]);
  useLayoutEffect(() => {
    report("");
    setRenderError(false);
    if (!ready || !summary || !canvas.current) return;
    try {
      paintStory(
        canvas.current,
        { card, summary, theme, format, effect, origin, dateInk, title, username: name, photo, covers: media.covers, ...look },
        fruit,
      );
    } catch {
      setRenderError(true);
    }
  }, [ready, summary, card, theme, format, effect, title, name, photo, media.covers, look, fruit, language, origin, dateInk]);
  async function output(copy: boolean) {
    if (!canSave || !summary || !canvas.current || writing.current) return;
    writing.current = true;
    save(true);
    report("");
    try {
      const done = await exportStudyImage(canvas.current, fileName(card.kind, summary, format), copy);
      if (done && mounted.current) report(t(copy ? "이미지 복사 완료" : "이미지 저장 완료"));
    } catch {
      if (mounted.current)
        report(t(copy ? "이미지 복사 실패" : "이미지 저장 실패"));
    } finally {
      writing.current = false;
      if (mounted.current) save(false);
    }
  }
  return (
    <Modal
      title={t("스토리 만들기")}
      className="share-studio"
      onClose={close}
      headerActions={<span className="story-resolution">1080 × {formats[format]}</span>}
    >
      <div className="studio-layout">
        <div className="story-stage">
          <div className="story-screen" data-format={format}>
            <canvas
              ref={canvas}
              width={1080}
              height={formats[format]}
              role="img"
              aria-label={description}
              aria-hidden={!ready || !!error}
              style={{ visibility: !ready || error ? "hidden" : "visible" }}
            />
            {(error || !ready || pending) && (
              <div className="story-loading">
                {error ? (
                  <>
                    <span role="alert">{error}</span>
                    {valid && (
                      <button
                        type="button"
                        onClick={() => {
                          setRenderError(false);
                          media.retry();
                          retry();
                        }}
                      >
                        <RefreshCw size={15} />
                        {t("다시 시도")}
                      </button>
                    )}
                  </>
                ) : (
                  <progress aria-label={t("불러오는 중")} />
                )}
              </div>
            )}
          </div>
          <div className="story-formats" role="group" aria-label={t("이미지 크기")}>
            {frameKeys.map((k) => (
              <button type="button" key={k} onClick={() => resize(k)} aria-pressed={k === format}>
                {t(frameOptions[k][0])}
                <small>{frameOptions[k][1]}</small>
              </button>
            ))}
          </div>
        </div>
        <div className="story-side">
          <div className="story-side-tabs">
            <button type="button" onClick={() => toggle(false)} aria-pressed={!backgroundTab}>
              <Palette size={16} />
              {t("디자인")}
            </button>
            <button type="button" onClick={() => toggle(true)} aria-pressed={backgroundTab}>
              <ImageIcon size={16} />
              {t("배경과 효과")}
            </button>
          </div>
          <div className="studio-scroll" key={backgroundTab ? "pictures" : "theme"}>
            {backgroundTab ? (
              <StoryBackground
                card={card}
                context={context}
                photos={media.photos}
                background={background}
                effect={effect}
                change={change}
              />
            ) : (
              <>
                {card.kind === "orchard" && (
                  <div className="story-block">
                    <h3>{t("기간")}</h3>
                    <div className="story-choice story-period">
                      {(Object.keys(periods) as Period[]).map((k) => (
                        <button
                          key={k}
                          type="button"
                          aria-pressed={k === preset}
                          onClick={() => setPreset(k)}
                        >
                          {t(periods[k])}
                        </button>
                      ))}
                    </div>
                    {preset === "custom" && (
                      <div className="studio-dates">
                        <DateField
                          label={t("시작일")}
                          value={custom.start}
                          onChange={(start) => setCustom({ ...custom, start })}
                        />
                        <span>–</span>
                        <DateField
                          label={t("종료일")}
                          value={custom.end}
                          onChange={(end) => setCustom({ ...custom, end })}
                        />
                      </div>
                    )}
                  </div>
                )}
                <div className="story-block">
                  <h3>{t("테마")}</h3>
                  <div className="studio-themes">
                    {themes.map((a) => (
                      <button
                        type="button"
                        key={a.id}
                        onClick={() => select(a)}
                        aria-pressed={theme.id === a.id}
                        style={
                          {
                            "--paper": a.paper,
                            "--glow": a.sky,
                            "--flare": a.flare,
                            "--tone": a.ink,
                            "--pop": a.pop,
                          } as CSSProperties
                        }
                      >
                        <span>
                          <i />
                          <i />
                          <i />
                          <i />
                          <i />
                          {theme.id === a.id && <Check size={14} strokeWidth={3} />}
                        </span>
                        <strong>{t(a.name)}</strong>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="story-checks">
                  {!!username.trim() && (
                    <label>
                      <input type="checkbox" checked={showName} onChange={(e) => names(e.target.checked)} />
                      {t("내 이름")}
                    </label>
                  )}
                  <label>
                    <input type="checkbox" checked={title} onChange={(e) => titles(e.target.checked)} />
                    {t("영문 제목")}
                  </label>
                  {!!media.photos.length && (
                    <label>
                      <input
                        type="checkbox"
                        checked={media.show}
                        onChange={(e) => media.setShow(e.target.checked)}
                      />
                      {t("대표 사진")}
                    </label>
                  )}
                </div>
              </>
            )}
          </div>
          <div className="studio-export">
            {!!(result || (background.error && !backgroundTab)) && (
              <div className="studio-status" role="status">
                {result || background.error}
              </div>
            )}
            {mayCopyImage() && (
              <button
                type="button"
                className="story-copy"
                disabled={!canSave}
                onClick={() => void output(true)}
              >
                <Copy size={16} />
                {t("복사")}
              </button>
            )}
            <button
              type="button"
              className="primary story-download"
              disabled={!canSave}
              onClick={() => void output(false)}
            >
              <Download size={17} />
              {t("이미지 저장")}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
