import { Check, LockKeyhole, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useCalix } from "./App";
import { destinationName, SpacePicture, type Destination, type SpaceChart } from "./AssistantSpaceMap";
import { rpc } from "./bridge";
import { t, useLanguage } from "./i18n";

type Background = { active: Destination | null; chapters: (SpaceChart["chapters"][number] & { pending?: number })[] };

// The archive and the live orchard share the same saved setting. Reopening a
// tab must never race a pending selection or restore a stale response.
export function useOrchardBackdrop(tier?: number, growth?: number, chapter?: string) {
  const { notify } = useCalix();
  const [data, setData] = useState<Background>();
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const writing = useRef(false);
  const revision = useRef(0);
  const refresh = useCallback(() => {
    if (writing.current) return;
    const id = ++revision.current;
    setFailed(false);
    void rpc<Background>("focus.home.background", { catalog: true }).then(next => {
      if (id === revision.current) setData(next);
    }, () => { if (id === revision.current) setFailed(true); });
  }, []);
  useEffect(refresh, [refresh, tier, growth, chapter]);
  useEffect(() => () => { revision.current++; }, []);
  const choose = async (item: string | null, onSaved?: () => void) => {
    if (writing.current) return;
    writing.current = true;
    setSaving(true);
    const id = ++revision.current;
    try {
      const next = await rpc<Background>("focus.home.background", { item, catalog: true });
      if (id !== revision.current) return;
      setData(next);
      setFailed(false);
      onSaved?.();
    } catch {
      if (id === revision.current) notify("배경을 변경하지 못했습니다.", true);
    } finally {
      writing.current = false;
      if (id === revision.current) setSaving(false);
    }
  };
  return { data, failed, refresh, saving, choose };
}

export type OrchardBackdrop = ReturnType<typeof useOrchardBackdrop>;

export function OrchardSpaceBackground({ backdrop }: { backdrop: OrchardBackdrop }) {
  const { data, failed, refresh, saving, choose } = backdrop;
  const language = useLanguage();
  const [chapterIndex, setChapterIndex] = useState<number>();
  const chapters = data?.chapters ?? [];
  const wanted = chapterIndex ?? data?.active?.chapter;
  const chapter = chapters.find(c => (c.destinations[0]?.chapter ?? c.pending) === wanted)
    ?? chapters.filter(c => c.destinations.length).at(-1) ?? chapters.at(-1);
  return <section className="orchard-space-picker" aria-label={t("별의 항로")}>
    {failed ? <p role="alert">{t("배경을 불러오지 못했습니다.")}
        <button type="button" onClick={refresh}><RefreshCw size={14} aria-hidden />{t("다시 시도")}</button></p>
      : !data ? <p role="status">{t("불러오는 중")}</p>
      : !chapter ? <p>{t("발견한 우주 지역 없음")}</p>
      : <>
        <div className="home-space-chapters" role="group" aria-label={t("항로 선택")}>
          {chapters.map(option => {
            const index = option.destinations[0]?.chapter ?? option.pending;
            return <button key={index} type="button" data-chapter={index} aria-pressed={option === chapter}
              onClick={() => setChapterIndex(index)}>{option.pending && <LockKeyhole size={12} aria-hidden/>}{t(option.name)}</button>;
          })}
        </div>
        {chapter.pending && <p className="space-unearned" role="status">
          <LockKeyhole size={20} aria-hidden/>{t("첫 스테이지를 완료하면 배경이 열립니다.")}
        </p>}
        <div className="orchard-space-choices" role="group" aria-label={t("과수원 배경")} aria-busy={saving}>
          {chapter.destinations.map(item => {
            const selected = item.id === data.active?.id;
            const label = destinationName(item, language);
            return <button type="button" key={item.id} aria-disabled={saving}
              aria-pressed={selected} title={item.id === "returned-orchard" ? t("첫 나무 아래") : label}
              onClick={() => { if (!saving && !selected) void choose(item.id); }}>
              <SpacePicture item={item} />
              <span><span>{label}</span><Check size={15} aria-hidden /></span>
            </button>;
          })}
        </div>
      </>}
  </section>;
}
