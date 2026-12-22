import { useEffect, useMemo, useRef, useState } from "react";
import { rpc } from "./bridge";
import { t } from "./i18n";
import { dateKey } from "./dates";
import { loadSurface, type PhotoSource } from "./studyPhotos";
import { loadStoryFonts } from "./storyPainter";
import {
  calendarSummary,
  defaultCrop as original,
  periodDates,
  storyPhotos,
  validPeriod,
  type Period,
  type StoryCard,
  type StudySummary,
} from "./storyModel";

export function usePeriod(card: StoryCard, context: string) {
  const [today] = useState(() => dateKey());
  const [preset, setPreset] = useState<Period>("seven");
  const [custom, setCustom] = useState(() => periodDates("seven", today, { start: today, end: today }));
  const [revision, refresh] = useState(0);
  const calendar = useMemo(() => (card.kind === "calendar" ? calendarSummary(card) : undefined), [card]);
  const { start, end } = calendar ?? periodDates(preset, today, custom);
  const valid = validPeriod({ start, end }, today);
  const [data, setData] = useState<StudySummary>();
  const [failure, setFailure] = useState("");
  useEffect(() => {
    if (calendar || !valid) return;
    let active = true;
    setFailure("");
    setData(undefined);
    rpc<StudySummary>("album.summary", { context, start, end })
      .then((v) => {
        if (active) setData(v);
      })
      .catch(() => {
        if (active) setFailure(t("학습 기록을 불러오지 못했습니다."));
      });
    return () => {
      active = false;
    };
  }, [context, start, end, calendar, valid, revision]);
  const summary = calendar ?? (data?.start === start && data?.end === end ? data : undefined);
  return {
    preset,
    setPreset,
    custom,
    setCustom,
    summary,
    retry: () => refresh((n) => n + 1),
    problem: valid ? failure : t("기간을 확인하세요."),
    valid,
  };
}

export function useStoryMedia(card: StoryCard) {
  const photos = useMemo(() => (card.kind === "calendar" ? storyPhotos(card) : []), [card]);
  const [show, setShow] = useState(photos.length > 0);
  const [covers, setCovers] = useState<Record<string, PhotoSource>>();
  const [error, setError] = useState(false);
  const [faceError, setFaceError] = useState(false);
  const [fonts, setFonts] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setFaceError(false);
    loadStoryFonts()
      .then(() => {
        if (active) setFonts(true);
      })
      .catch(() => {
        if (active) setFaceError(true);
      });
    return () => {
      active = false;
    };
  }, [retry]);
  useEffect(() => {
    if (!show || covers) return;
    let active = true;
    setError(false);
    Promise.all(
      photos
        .filter((photo) => photo.index === 0)
        .map(async (p) => [p.date, await loadSurface(p.thumb)] as const),
    )
      .then((list) => {
        if (active) setCovers(Object.fromEntries(list));
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [photos, retry, show, covers]);
  return {
    photos,
    show,
    setShow,
    covers: show ? covers : undefined,
    ready: fonts && (!show || !!covers),
    retry: () => setRetry((s) => s + 1),
    issue: faceError ? t("이미지를 만들지 못했습니다.") : show && error ? t("사진을 읽지 못했습니다.") : "",
  };
}

export function useStoryBackground() {
  const [id, setId] = useState("");
  const [photo, setPhoto] = useState<PhotoSource>();
  const [status, changeStatus] = useState({ pending: false, error: "" });
  const [look, tune] = useState(original);
  const sequence = useRef(0);
  useEffect(
    () => () => {
      sequence.current++;
    },
    [],
  );
  function choose(nextId: string, load?: () => Promise<PhotoSource>) {
    const token = ++sequence.current;
    if (!load) {
      setId("");
      setPhoto(undefined);
      changeStatus({ pending: false, error: "" });
      tune(original);
      return;
    }
    changeStatus({ pending: true, error: "" });
    void load()
      .then((image) => {
        if (token === sequence.current) {
          setId(nextId);
          setPhoto(image);
          tune(original);
          changeStatus({ pending: false, error: "" });
        }
      })
      .catch((err) => {
        if (token === sequence.current) {
          changeStatus({
            pending: false,
            error: err instanceof Error ? t(err.message) : t("사진을 읽지 못했습니다."),
          });
        }
      });
  }
  return {
    id,
    photo,
    look,
    choose,
    tune,
    reset: () => tune(original),
    clear: () => changeStatus({ pending: false, error: "" }),
    ...status,
  };
}
