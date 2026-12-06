import { useEffect, useRef, useState, type CSSProperties } from "react";
import { X } from "lucide-react";
import { PixelScene } from "./PixelScene";
import { t } from "./i18n";
import garden from "./assets/growth-myth-garden.png";
import forge from "./assets/growth-myth-forge.png";
import sky from "./assets/growth-myth-sky.png";

const stages = [
  { original: "月下白蓮", script: "han", effect: "ripple", tone: "#c4e0fa" },
  { effect: "crown", tone: "#ffd276" },
  { effect: "comet", tone: "#baa5ff" },
  { original: "Ambrosia", script: "latin", effect: "ember", tone: "#ff9e81" },
  { original: "Elixir", script: "latin", effect: "vapour", tone: "#80ffde" },
  { original: "Yggdrasil", script: "latin", effect: "branch", tone: "#a0e284" },
  { effect: "mirror", tone: "#d5e8ff" },
  { original: "Quintessence", script: "latin", effect: "prism", tone: "#e4bbff" },
  { original: "Astrum", script: "latin", effect: "orbit", tone: "#9eb7ff" },
  { original: "Empyreum", script: "latin", effect: "gate", tone: "#ffe6ac" },
  { original: "Aeternitas", script: "latin", effect: "hourglass", tone: "#b894fc" },
  { original: "Calix", script: "latin", effect: "chalice", tone: "#ffd084" },
] as const;

export function GrowthArtwork({ tier, onReady }: { tier: number; onReady?: () => void }) {
  const index = tier - 8;
  return <PixelScene src={[garden, forge, sky][Math.floor(index / 4)]}
    tile={index % 4} className="growth-stage-art" onReady={onReady} />;
}

export function GrowthTitle({ tier, name }: { tier: number; name: string }) {
  const stage = stages[tier - 8];
  const original = "original" in stage ? stage.original : null;
  const script = "script" in stage ? stage.script : undefined;
  return <div className="growth-stage-title">
    <strong data-script={script} lang={script === "latin" ? "en" : "ko"}>{original ?? name}</strong>
    {original && <span>{name}</span>}
  </div>;
}

export function GrowthStageScene({ tier, name, onClose }: { tier: number; name: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [ready, setReady] = useState(false);
  const stage = stages[tier - 8];
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => close.current(), 6900);
    return () => clearTimeout(timer);
  }, [ready]);
  return <dialog ref={dialog} className="growth-stage-scene" aria-label={name}
    onCancel={event => { event.preventDefault(); onClose(); }}
    data-effect={stage.effect} data-ready={ready} style={{ "--growth-light": stage.tone } as CSSProperties}>
    <GrowthArtwork tier={tier} onReady={() => setReady(true)} />
    <div className="growth-stage-effects" aria-hidden="true">
      <i /><i /><i />
      {Array.from({ length: 12 }, (_, index) => <span key={index}
        style={{ "--spark-x": `${9 + (index * 37) % 83}%`, "--spark-y": `${17 + (index * 23) % 64}%`,
          "--spark-delay": `${.18 + index * .13}s`, "--spark-travel": `${index % 2 ? 22 : -22}px` } as CSSProperties} />)}
    </div>
    <GrowthTitle tier={tier} name={name} />
    <button className="icon-button soyosan-close" type="button" aria-label={t("닫기")} onClick={onClose}><X size={19} /></button>
  </dialog>;
}
