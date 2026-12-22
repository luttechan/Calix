import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, Trophy } from "lucide-react";
import { assistantArtwork, unlockAssistantAsset } from "./OrchardAssistant";
import { t } from "./i18n";
import clonePortrait from "./assets/orchard-memo-hello-clone.webp";
import ganaPortrait from "./assets/orchard-route-reunion-gana.bin?url";
import archivePortrait from "./assets/orchard-route-archive.webp";
import "./route-reunion.css";

export { archivePortrait };
export type RouteCompanion = { id: "clone" | "gana"; atlasBytes?: number };

export function useReunionPortrait(companion: RouteCompanion, enabled: boolean) {
  const [image, setImage] = useState<{id:RouteCompanion["id"];url:string}>();
  const { id, atlasBytes } = companion;
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let privateUrl: string | undefined;
    async function load() {
      let url = clonePortrait;
      if (id === "gana") {
        if (!atlasBytes) return;
        const atlas = await assistantArtwork(atlasBytes, "orchard", () => active);
        if (!atlas) return;
        const data = await unlockAssistantAsset(atlas, ganaPortrait);
        if (!active) return;
        privateUrl = URL.createObjectURL(data);
        url = privateUrl;
      }
      const portrait = new Image();
      portrait.src = url;
      await portrait.decode();
      if (active) setImage({id,url});
    }
    void load().catch(() => {});
    return () => {
      active = false;
      if (privateUrl) URL.revokeObjectURL(privateUrl);
    };
  }, [id, atlasBytes, enabled]);
  return image?.id===id ? image.url : undefined;
}

export function OmniumAchievement({ reveal = false }: {reveal?: boolean}) {
  return <section className={reveal ? "omnium-achievement omnium-reveal" : "omnium-achievement"}
    aria-label="CALIX OMNIUM" aria-live={reveal ? "polite" : undefined}>
    <span className="omnium-achievement-symbol" aria-hidden><Trophy size={24}/></span>
    <div>
      <small>ULTIMATE HIDDEN ACHIEVEMENT</small>
      <strong>CALIX OMNIUM</strong>
      <span>{t("만물의 성배")}</span>
      <p>{t("세계가 사라진 뒤에도 남은 것.")}</p>
    </div>
  </section>;
}

export function RouteReunion({ companion, portrait, recollection, cast, pending, failed, onFinish }: {
  companion: RouteCompanion; portrait?: string; recollection?: string; cast?: ReactNode;
  pending: boolean; failed: boolean; onFinish: () => void;
}) {
  const [line, setLine] = useState(0);
  const gana = companion.id === "gana";
  const name = gana ? "가나" : "클로네 로랑";
  const greeting = gana
    ? "안녕하세요! 오늘부터 함께 공부하게 된 가나예요."
    : "안녕하세요! 오늘부터 함께 공부하게 된 클로네 로랑이에요.";
  return <>
    {portrait ? <img className="reunion-portrait" data-familiar={line===1 || undefined} src={portrait} alt={t(name)}/>
      : <div className="route-cast" inert>{cast}</div>}
    {line===1 && recollection && <img className="reunion-portrait reunion-recognition" src={recollection} alt=""/>}
    <div className="reunion-dialogue">
      <div key={line} className="reunion-line" aria-live="polite">
        <strong>{t(name)}</strong>
        <p>{t(line===0 ? greeting : "어라…… 우리 어디서 만난 적 있나요?")}</p>
      </div>
      <button type="button" className="reunion-next" disabled={pending}
        onClick={() => line===0 ? setLine(1) : onFinish()}>
        {t(failed ? "다시 시도" : line===0 ? "계속" : "처음처럼 인사하기")} <ArrowRight size={17} aria-hidden/>
      </button>
      {failed && <span role="alert">{t("기록을 저장하지 못했습니다.")}</span>}
    </div>
  </>;
}
