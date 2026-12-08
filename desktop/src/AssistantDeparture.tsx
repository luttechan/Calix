import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Radio } from "lucide-react";
import type { AssistantId } from "./AssistantBond";
import { SpacePicture, type Destination } from "./AssistantSpaceMap";
import { assistantArtwork, unlockAssistantAsset } from "./OrchardAssistant";
import { t } from "./i18n";
import cloneDeparture from "./assets/orchard-departure-clone.webp";
import ganaDeparture from "./assets/orchard-departure-gana.bin?url";

const sceneNames = ["탑승", "이륙", "대기권 상승", "궤도 진입"] as const;
export function AssistantDeparture({ room, atlasBytes, destination, pending, replay = false, onFinish }: {
  room: AssistantId; atlasBytes?: number; destination: Pick<Destination, "id">; pending: boolean; replay?: boolean;
  onFinish: () => void;
}) {
  const [cue, setCue] = useState(0);
  const [art, setArt] = useState<{ url?: string }>();
  useEffect(() => {
    let alive = true;
    let privateUrl: string | undefined;
    async function load() {
      let url = cloneDeparture;
      if (room === "gana") {
        const atlas = atlasBytes && await assistantArtwork(atlasBytes, "orchard", () => alive);
        if (!atlas) throw new Error("Assistant launch artwork unavailable");
        const picture = await unlockAssistantAsset(atlas, ganaDeparture);
        if (!alive) return;
        privateUrl = URL.createObjectURL(picture);
        url = privateUrl;
      }
      const image = new Image();
      image.src = url;
      await image.decode();
      if (alive) setArt({ url });
    }
    void load().catch(() => { if (alive) setArt({}); });
    return () => { alive = false; if (privateUrl) URL.revokeObjectURL(privateUrl); };
  }, [atlasBytes, room]);

  const last = cue === sceneNames.length - 1;
  function next() { if (last) onFinish(); else setCue(cue + 1); }
  return <section className="home-departure" data-room={room} aria-label={t(replay ? "첫 출항 다시 보기" : "첫 출항")}
    onKeyDown={event => {
      if (pending || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "ArrowLeft" && cue > 0) { event.preventDefault(); setCue(cue - 1); }
      if (event.key === "ArrowRight" && !last) { event.preventDefault(); setCue(cue + 1); }
    }}>
    <div className="home-departure-stage" aria-busy={!art}>
      {art?.url ? sceneNames.map((name, index) => <div className="home-departure-frame" key={name}
        data-visible={cue === index || undefined} aria-hidden="true" style={{
          backgroundImage: "url(" + art.url + ")", backgroundPosition: (index % 2) * 100 + "% " + Math.floor(index / 2) * 100 + "%",
        }} />) : art ? <SpacePicture item={destination} /> : <span className="home-departure-loading" role="status">{t("불러오는 중")}</span>}
      <div className="home-departure-hud">
        <span><Radio size={15} aria-hidden="true" />{t(sceneNames[cue])}</span>
        {!replay && <button type="button" disabled={pending} onClick={onFinish}>{t("건너뛰기")}</button>}
      </div>
    </div>
    <footer>
      <button type="button" disabled={cue === 0 || pending} aria-label={t("이전")} onClick={() => setCue(cue - 1)}>
        <ArrowLeft size={16} aria-hidden="true" />
      </button>
      <span aria-live="polite">{cue + 1} / {sceneNames.length}</span>
      <button type="button" className="primary" disabled={pending} onClick={next}>{t(last ? "항로로" : "다음 장면")}
        <ArrowRight size={16} aria-hidden="true" />
      </button>
    </footer>
  </section>;
}
