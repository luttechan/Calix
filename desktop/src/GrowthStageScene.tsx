import { useEffect, useRef, useState, type CSSProperties } from "react";
import { X } from "lucide-react";
import { GrowthPixelBackdrop } from "./GrowthPixelBackdrop";
import { GenesisMotion } from "./GenesisMotion";
import { transcendenceStages } from "./transcendencePreview";
import { t } from "./i18n";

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
  { effect: "prism", tone: "#e7f7ff" },
  { effect: "orbit", tone: "#ffce82" },
  { effect: "branch", tone: "#aee6ff" },
  { effect: "ripple", tone: "#9bf1e9" },
  { effect: "ember", tone: "#ffc0a1" },
  { effect: "hourglass", tone: "#ffe6a9" },
  { effect: "mirror", tone: "#d5beff" },
  { effect: "gate", tone: "#aab3ff" },
  { effect: "crown", tone: "#f5ce8b" },
  { effect: "chalice", tone: "#ffe5af" },
] as const;

const endingTitles = import.meta.glob<string>("./assets/ending-titles/*.svg", {
  query: "?url", import: "default", eager: true,
});

export function EndingLettering({ index, name, className = "" }: { index: number; name: string; className?: string }) {
  return <img className={`ending-lettering ${className}`}
    src={endingTitles[`./assets/ending-titles/title-${index}.svg`]} alt={name} draggable={false} />;
}

export function GrowthTitle({ tier, name }: { tier: number; name: string }) {
  const stage = stages[tier - 8];
  const newStage = transcendenceStages[tier - 20];
  if (!newStage) {
    const original = "original" in stage ? stage.original : null;
    return <div className="growth-stage-title">
      <EndingLettering index={tier - 8} name={name} />
      {(original || document.documentElement.lang !== "ko") && <span>{name}</span>}
    </div>;
  }
  const latinTitle = tier !== 22 && newStage.originalName !== name;
  return <div className="growth-stage-title">
    <div className="ending-lettering growth-pixel-lettering" lang={latinTitle ? "la" : undefined}>
      {latinTitle ? newStage.originalName : name}
    </div>
    {latinTitle && <span>{name}</span>}
  </div>;
}

export function GrowthStageScene({ tier, name, onClose }: { tier: number; name: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [ready, setReady] = useState(false);
  const markReady = useRef(() => setReady(true)).current;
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
    <GrowthPixelBackdrop tier={tier} onReady={markReady} />
    {tier >= 20 ? <GenesisMotion tier={tier} /> : <div className="growth-stage-effects" aria-hidden="true">
      <i /><i /><i />
      {Array.from({ length: 12 }, (_, index) => <span key={index}
        style={{ "--spark-x": `${9 + (index * 37) % 83}%`, "--spark-y": `${17 + (index * 23) % 64}%`,
          "--spark-delay": `${.18 + index * .13}s`, "--spark-travel": `${index % 2 ? 22 : -22}px` } as CSSProperties} />)}
    </div>}
    <GrowthTitle tier={tier} name={name} />
    <button className="icon-button soyosan-close" type="button" aria-label={t("닫기")} onClick={onClose}><X size={19} /></button>
  </dialog>;
}
