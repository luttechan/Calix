import { useState } from "react";
import { Check, Frame, Image, Lock, Orbit, Sparkles, Sprout, Star } from "lucide-react";
import { Modal } from "./App";
import { OrchardSpaceBackground } from "./OrchardSpaceBackground";
import type { Destination } from "./AssistantSpaceMap";
import { focusScenes, hyperRewards, inventoryScenes, oathScenes, readFocusInventory, saveFocusInventory } from "./FocusScenery";
import { t } from "./i18n";

export const oathTitles = ["Custos Arcani", "Viator Stellarum", "Heres Aeternitatis"] as const;
export const growthFrames = [
  { id: "summit", level: 8, name: "소요산 테두리", tint: "#64bf9e" },
  { id: "nectar", level: 12, name: "신들의 테두리", tint: "#fbb477" },
  { id: "quintessence", level: 16, name: "제5원소 테두리", tint: "#c7a4f8" },
  { id: "chalice", level: 20, name: "성배 테두리", tint: "#ffe497" },
] as const;

const tabs = [
  { id: "orchard", name: "과수원 배경", icon: Sprout },
  { id: "profile", name: "프로필 배경", icon: Image },
  { id: "card", name: "Hyper", icon: Sparkles },
  { id: "seal", name: "기록의 성좌", icon: Star },
  { id: "frame", name: "성장 테두리", icon: Frame },
] as const;

export function FocusInventory({ sceneryDays, hyperDays, hyperRank, oathRank, orchard, onOrchard, spaceBackground, onSpaceBackground, card, onCard, level, frame, onFrame, seal, claimed, onSeal, onClose }: {
  sceneryDays: number;
  hyperDays: number;
  hyperRank: number;
  oathRank?: number;
  orchard: string;
  onOrchard: (value: string) => void;
  spaceBackground?: Destination | null;
  onSpaceBackground: (value: Destination | null) => void;
  card: string;
  onCard: (value: string) => void;
  level: number;
  frame: string;
  onFrame: (id: string) => void;
  seal: number;
  claimed: readonly number[];
  onSeal: (rank: number) => void;
  onClose: () => void;
}) {
  const [slot, setSlot] = useState<typeof tabs[number]["id"]>("orchard");
  const [profile, setProfile] = useState(() => readFocusInventory("profile"));
  const [showSpace, setShowSpace] = useState(Boolean(spaceBackground));
  const isCard = slot === "card";
  const selected = isCard ? card : slot === "orchard" ? orchard : profile;
  const label = isCard ? "성장 카드" : slot === "orchard" ? "과수원 배경" : "프로필 배경";
  const items = isCard ? hyperRewards : oathRank === undefined ? focusScenes : inventoryScenes;
  function equip(value: string) {
    if (isCard) onCard(value);
    else if (slot === "orchard") onOrchard(value);
    else {
      setProfile(value);
      saveFocusInventory("profile", value);
    }
  }

  return <Modal title={t("인벤토리")} className="focus-inventory-dialog" onClose={onClose} windowDrag>
    <div className="focus-inventory-body">
      <div className="focus-mode segmented focus-inventory-tabs" aria-label={t("인벤토리")}>
        {tabs.map(({ id, name, icon: Icon }) => <button type="button" key={id} aria-pressed={slot === id} onClick={() => setSlot(id)}>
          <Icon size={15} aria-hidden="true" />{t(name)}
        </button>)}
      </div>
      {slot === "orchard" && <div className="focus-mode segmented orchard-background-tabs" role="group" aria-label={t("과수원 배경")}>
        <button type="button" aria-pressed={!showSpace} onClick={() => setShowSpace(false)}>
          <Sprout size={14} aria-hidden="true" />{t("기존 과수원 배경")}
        </button>
        <button type="button" aria-pressed={showSpace} onClick={() => setShowSpace(true)}>
          <Orbit size={14} aria-hidden="true" />{t("별의 항로")}
        </button>
      </div>}
      {slot === "orchard" && showSpace ? <OrchardSpaceBackground onChange={onSpaceBackground} />
      : slot === "seal" ? <ul className="focus-scene-list" aria-label={t("기록의 성좌")}>
        <li><button type="button" aria-pressed={seal === 0} onClick={() => onSeal(0)}><Star size={15} /><span>{t("기본")}</span></button></li>
        {oathScenes.map(({rank, name, tint}) => {
          const locked = rank > (oathRank ?? 0);
          const owned = claimed.includes(rank);
          return <li key={rank}><button type="button" disabled={locked} aria-pressed={seal === rank} onClick={() => onSeal(rank)}>
            <Star size={15} style={{color: tint}} aria-hidden="true" />
            <span>{t(name)} <small lang="la">{oathTitles[rank - 1]}</small></span>
            {locked ? <Lock size={14} aria-label={t("잠김")} /> : seal === rank
              ? <Check size={15} className="inventory-equipped" aria-label={t("장착 중")} />
              : !owned && <small>{t("받기")}</small>}
          </button></li>;
        })}
      </ul> : slot === "frame" ? <ul className="focus-scene-list" aria-label={t("성장 테두리")}>
        <li><button type="button" aria-pressed={!frame} onClick={() => onFrame("")}><Frame size={15} /><span>{t("기본")}</span></button></li>
        {growthFrames.map(item => <li key={item.id}><button type="button" disabled={level < item.level} aria-pressed={frame === item.id} onClick={() => onFrame(item.id)}>
          <Frame size={16} style={{color: item.tint}} aria-hidden="true" /><span>{t(item.name)}</span>
          <small>{level < item.level && <Lock size={12} aria-hidden="true" />}Lv. {item.level}</small>
        </button></li>)}
      </ul> : <>
      <p>{isCard ? t("하루 4시간 집중 {0}일", [hyperDays]) : t("공부한 날 {0}일", [sceneryDays])}</p>
      <ul className="focus-scene-list" aria-label={t(label)}>
        <li><button type="button" aria-pressed={(slot !== "orchard" || !spaceBackground) && selected === (isCard ? "0" : "")} onClick={() => equip(isCard ? "0" : "")}>
          <Frame size={15} aria-hidden="true" /><span>{t("기본")}</span>
        </button></li>
        {isCard && <li><button type="button" aria-pressed={selected === "auto"} onClick={() => equip("auto")}>
          <Sparkles size={15} aria-hidden="true" /><span>{t("자동")}</span>
        </button></li>}
        {items.map(item => {
          const locked = "rank" in item ? (oathRank ?? 0) < item.rank
            : isCard ? Number(item.id) > hyperRank : sceneryDays < item.days;
          return <li key={item.id}>
          <button type="button" disabled={locked} aria-pressed={(slot !== "orchard" || !spaceBackground) && selected === String(item.id)}
            onClick={() => equip(String(item.id))}>
            <i aria-hidden="true" style={{ backgroundColor: item.tint }} />
            <span>{isCard ? item.name : t(item.name)}</span>
            <small>{locked && <Lock size={12} aria-hidden="true" />}{isCard ? (locked ? t("잠김") : t("해금됨")) : "rank" in item ? t("서약") : t("{0}일", [item.days])}</small>
          </button>
        </li>;
        })}
      </ul></>}
    </div>
  </Modal>;
}
