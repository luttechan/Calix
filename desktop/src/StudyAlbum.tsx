import { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, Images, Star, Trash2, X } from "lucide-react";
import { Modal } from "./App";
import { rpc } from "./bridge";
import { t } from "./i18n";
import { formatDate } from "./plannerData";
import { preparePhotos, type DayPhoto, type MonthPhotos } from "./studyPhotos";
import "./study-album.css";

function message(e: unknown) {
  return e instanceof Error && e.message ? t(e.message) : t("사진을 확인하세요.");
}
export function useStudyAlbum(context: string, month: string, visible = true) {
  const [data, setData] = useState<{ key: string; photos: MonthPhotos }>();
  const [issue, setIssue] = useState("");
  const [pending, setPending] = useState(false);
  const [refresh, bump] = useState(0);
  const seq = useRef(0);
  const inflight = useRef(false);
  const key = context + "/" + month;
  const photos = data?.key === key ? data.photos : undefined;
  // The sleep panel shares this hook but needs no image data. Once open,
  // keep the current month available during edits and tab switches.
  const active = visible || !!photos || pending;
  useEffect(() => {
    if (!active) return;
    const id = ++seq.current;
    setIssue("");
    setPending(false);
    inflight.current = false;
    rpc<MonthPhotos>("album.month", { context, day: month + "-01" })
      .then((photos) => {
        if (seq.current === id) setData({ key, photos });
      })
      .catch((e) => {
        if (seq.current === id) setIssue(message(e));
      });
    return () => {
      seq.current++;
    };
  }, [active, context, month, key, refresh]);
  async function edit(day: string, command: "add" | "cover" | "remove", value: File[] | string) {
    if (!photos || inflight.current || day.slice(0, 7) !== month) return false;
    const current = seq.current;
    inflight.current = true;
    setPending(true);
    setIssue("");
    const expected = (photos[day] ?? []).map((p) => p.id);
    try {
      if (Array.isArray(value) && value.length + expected.length > 4)
        throw Error(t("사진은 하루 최대 4장입니다."));
      const change = Array.isArray(value) ? { photos: await preparePhotos(value) } : { id: value };
      const next = await rpc<DayPhoto[]>("album." + command, { context, day, expected, ...change });
      if (current === seq.current) setData({ key, photos: { ...photos, [day]: next } });
      return true;
    } catch (e) {
      if (current === seq.current) setIssue(message(e));
      return false;
    } finally {
      if (current === seq.current) {
        inflight.current = false;
        setPending(false);
      }
    }
  }
  return {
    context,
    photos,
    pending,
    issue,
    edit,
    clear: () => setIssue(""),
    retry: () => bump((n) => n + 1),
  };
}
export type StudyAlbum = ReturnType<typeof useStudyAlbum>;

function PhotoViewer({
  album,
  day,
  photo,
  close,
}: {
  album: StudyAlbum;
  day: string;
  photo: DayPhoto;
  close: () => void;
}) {
  const { context, pending, photos, issue, edit } = album;
  const [source, setSource] = useState("");
  const [failure, setFailure] = useState("");
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    let current = true;
    rpc<string>("album.photo", { context, day, id: photo.id })
      .then((src) => {
        if (current) setSource(src);
      })
      .catch((e) => {
        if (current) setFailure(message(e));
      });
    return () => {
      current = false;
    };
  }, [context, day, photo.id]);
  const selected = photos?.[day]?.[0]?.id === photo.id;
  async function change(action: "remove" | "cover") {
    if (await edit(day, action, photo.id)) close();
  }
  return (
    <Modal
      title={formatDate(day, "long")}
      className="plan-modal study-photo-dialog"
      onClose={() => {
        if (!pending) close();
      }}
    >
      <div className="album-photo-frame" aria-busy={!source && !failure}>
        {failure ? (
          <span role="alert">{failure}</span>
        ) : (
          <img alt={t("공부 사진")} src={source || photo.thumb} data-ready={!!source} />
        )}
      </div>
      {issue && (
        <div role="alert" className="album-error">
          {issue}
        </div>
      )}
      <div className="album-view-actions">
        {confirm ? (
          <>
            <span role="status">{t("이 사진을 삭제할까요?")} {t("되돌릴 수 없습니다.")}</span>
            <button type="button" disabled={pending} onClick={() => setConfirm(false)}>
              {t("취소")}
            </button>
            <button
              type="button"
              className="album-remove"
              disabled={pending}
              onClick={() => void change("remove")}
            >
              {t("삭제")}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={pending}
              className="album-remove"
              onClick={() => setConfirm(true)}
            >
              <Trash2 size={15} />
              {t("삭제")}
            </button>
            <button type="button" disabled={selected || pending} onClick={() => void change("cover")}>
              {selected ? <Check size={16} /> : <Star size={16} />}
              {t(selected ? "대표 사진" : "대표 사진으로 설정")}
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}

export function PhotoTray({
  day,
  album,
  blocked = false,
}: {
  day: string;
  album: StudyAlbum;
  blocked?: boolean;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<DayPhoto>();
  const { photos, pending, edit, issue } = album;
  const items = photos?.[day] ?? [];
  const disabled = blocked || !photos || pending;
  const add = () => {
    album.clear();
    file.current?.click();
  };
  return (
    <section className="study-photo-tray" aria-busy={pending}>
      <div>
        <strong>
          <Images size={15} />
          {t("공부 사진")}
        </strong>
        <span>{pending ? t("저장 중") : items.length + " / 4"}</span>
      </div>
      <div className="photo-reel">
        {items.map((photo, i) => (
          <button
            type="button"
            key={photo.id}
            disabled={disabled}
            onClick={() => {
              album.clear();
              setView(photo);
            }}
            aria-label={t(i === 0 ? "대표 사진" : "공부 사진") + " " + (i + 1)}
          >
            <img src={photo.thumb} alt="" />
            {!i && <Star size={15} fill="currentColor" aria-hidden />}
          </button>
        ))}
        {items.length < 4 && (
          <button
            type="button"
            className="photo-upload"
            onClick={add}
            disabled={disabled}
            title={t("사진 첨부")}
            aria-label={t("사진 첨부")}
          >
            <ImagePlus size={17} />
            {!items.length && t("사진 첨부")}
          </button>
        )}
      </div>
      <input
        hidden
        ref={file}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        aria-label={t("공부 사진 선택")}
        onChange={(e) => {
          const files = Array.from(e.currentTarget.files ?? []);
          e.currentTarget.value = "";
          if (files.length) void edit(day, "add", files);
        }}
      />
      {issue && !view && (
        <div className="album-error" role="alert">
          {issue}
          <button type="button" onClick={album.retry}>
            {t("새로고침")}
          </button>
          <button type="button" aria-label={t("닫기")} onClick={album.clear}>
            <X size={14} />
          </button>
        </div>
      )}
      {view && (
        <PhotoViewer
          album={album}
          day={day}
          photo={view}
          close={() => {
            album.clear();
            setView(undefined);
          }}
        />
      )}
    </section>
  );
}
