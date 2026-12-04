import { useState } from "react";
import { Lock } from "lucide-react";
import { Modal } from "./App";
import { focusScenes, hyperRewards, inventoryScenes, readFocusInventory, saveFocusInventory } from "./FocusScenery";
import { t } from "./i18n";

export function FocusInventory({ sceneryDays, hyperDays, oathRank, orchard, onOrchard, card, onCard, onClose }: {
  sceneryDays: number;
  hyperDays: number;
  oathRank?: number;
  orchard: string;
  onOrchard: (value: string) => void;
  card: string;
  onCard: (value: string) => void;
  onClose: () => void;
}) {
  const [slot, setSlot] = useState<"profile" | "orchard" | "card">("profile");
  const [profile, setProfile] = useState(() => readFocusInventory("profile"));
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
      <div className="focus-mode segmented" aria-label={t("인벤토리")}>
        <button type="button" aria-pressed={slot === "profile"} onClick={() => setSlot("profile")}>{t("프로필 배경")}</button>
        <button type="button" aria-pressed={slot === "orchard"} onClick={() => setSlot("orchard")}>{t("과수원 배경")}</button>
        <button type="button" aria-pressed={isCard} onClick={() => setSlot("card")}>{t("성장 카드")}</button>
      </div>
      <p>{isCard ? t("하루 4시간 집중 {0}일", [hyperDays]) : t("공부한 날 {0}일", [sceneryDays])}</p>
      <ul className="focus-scene-list" aria-label={t(label)}>
        <li><button type="button" aria-pressed={selected === (isCard ? "0" : "")} onClick={() => equip(isCard ? "0" : "")}>
          <i aria-hidden="true" /><span>{t("기본")}</span>
        </button></li>
        {isCard && <li><button type="button" aria-pressed={selected === "auto"} onClick={() => equip("auto")}>
          <i aria-hidden="true" /><span>{t("자동")}</span>
        </button></li>}
        {items.map(item => {
          const locked = "rank" in item ? (oathRank ?? 0) < item.rank
            : (isCard ? hyperDays : sceneryDays) < item.days;
          return <li key={item.id}>
          <button type="button" disabled={locked} aria-pressed={selected === String(item.id)}
            onClick={() => equip(String(item.id))}>
            <i aria-hidden="true" style={{ backgroundColor: item.tint }} />
            <span>{isCard ? item.name : t(item.name)}</span>
            <small>{locked && <Lock size={12} aria-hidden="true" />}{"rank" in item ? t("서약") : t("{0}일", [item.days])}</small>
          </button>
        </li>;
        })}
      </ul>
    </div>
  </Modal>;
}
