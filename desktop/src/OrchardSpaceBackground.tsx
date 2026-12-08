import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { useCalix } from "./App";
import { destinationName, SpacePicture, type Destination, type SpaceChart } from "./AssistantSpaceMap";
import { rpc } from "./bridge";
import { t, useLanguage } from "./i18n";

type Background = { active: Destination | null; chapters: SpaceChart["chapters"] };

export function OrchardSpaceBackground({ onChange }: {
  onChange: (item: Destination | null) => void;
}) {
  const language = useLanguage();
  const { notify } = useCalix();
  const [data, setData] = useState<Background>();
  const [chapterIndex, setChapterIndex] = useState<number>();
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let open = true;
    void rpc<Background>("focus.home.background", { catalog: true }).then(value => {
      if (open) setData(value);
    }).catch(() => { if (open) setFailed(true); });
    return () => { open = false; };
  }, []);

  const selectedChapter = chapterIndex ?? data?.active?.chapter ?? 0;
  const destinations = data?.chapters.find(chapter => chapter.destinations[0].chapter === selectedChapter)?.destinations;
  const choose = async (item: string) => {
    setSaving(true);
    try {
      const value = await rpc<Background>("focus.home.background", { item, catalog: true });
      setData(value);
      onChange(value.active);
    } catch {
      notify("배경을 변경하지 못했습니다.", true);
    } finally {
      setSaving(false);
    }
  };

  return <section className="orchard-space-picker" aria-label={t("별의 항로")}>
    {failed ? <p role="alert">{t("배경을 불러오지 못했습니다.")}</p>
      : !data ? <p role="status">{t("불러오는 중")}</p>
      : !data.chapters.length ? <p>{t("발견한 우주 지역이 없습니다.")}</p>
      : <>
        <div className="home-space-chapters" role="group" aria-label={t("항로 선택")}>
          {data.chapters.map(chapter => {
            const index = chapter.destinations[0].chapter;
            return <button key={chapter.name} type="button" aria-pressed={index === selectedChapter}
              onClick={() => setChapterIndex(index)}>{t(chapter.name)}</button>;
          })}
        </div>
        <div className="orchard-space-choices" role="group" aria-label={t("과수원 배경")}>
          {destinations?.map(item => <button type="button" key={item.id} disabled={saving}
            aria-pressed={item.id === data.active?.id} onClick={() => void choose(item.id)}>
            <SpacePicture item={item} />
            <span>{destinationName(item, language)}{item.id === data.active?.id && <Check size={15} aria-hidden="true" />}</span>
          </button>)}
        </div>
      </>}
  </section>;
}
