import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronRight, Sparkles } from "lucide-react";
import { Modal } from "./App";
import { t } from "./i18n";
import { produce, equippedPet, wardrobeTier, wardrobeSelection, type PetAppearance } from "./orchardPets";
import { paintPixelFruit } from "./pixelFruitArt";
import "./pet-wardrobe.css";

type State = PetAppearance & { earnedTier: number };
function Portrait({ tier, grape = false }: { tier: number; grape?: boolean }) {
  const art = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = art.current?.getContext("2d");
    if (ctx) paintPixelFruit(ctx, tier, grape, false);
  }, [tier, grape]);
  return <canvas aria-hidden="true" ref={art} width={40} height={32} />;
}

export function PetWardrobe({
  reward,
  disabled,
  choose,
}: {
  reward: State;
  disabled: boolean;
  choose: (choice: string | null) => void;
}) {
  const [visible, show] = useState(false);
  const current = equippedPet(reward);
  const cap = wardrobeTier(reward);
  const applied = wardrobeSelection(reward);
  const follow = useRef<HTMLButtonElement>(null);
  const previousCap = useRef(cap);
  useLayoutEffect(() => {
    // A level change may remove the keyboard-focused option from an open dialog.
    if (visible && cap < previousCap.current && document.activeElement === document.body)
      follow.current?.focus({ preventScroll: true });
    previousCap.current = cap;
  }, [visible, cap]);
  const bands = [
    [0, 7],
    [8, 19],
    [20, produce.length - 1],
  ].filter(([start]) => start <= cap);
  const auto = t("최신 단계 자동 적용");
  function apply(choice: string | null) {
    if (disabled || wardrobeSelection(reward, choice) !== choice) return;
    show(false);
    if (choice !== applied) choose(choice);
  }
  function option(tier: number, special = false) {
    const id = special ? "grape" : String(tier);
    const selected = applied === id;
    const name = t(special ? "포도" : produce[tier]);
    return (
      <button data-co-cue="wear"
        type="button"
        key={id}
        aria-pressed={selected}
        aria-label={"Lv. " + (tier + 1) + " " + name}
        disabled={disabled}
        onClick={() => apply(id)}
      >
        <Portrait tier={tier} grape={special} />
        <span>
          <small>Lv. {tier + 1}</small>
          <strong>{name}</strong>
        </span>
        {selected && <Check size={14} aria-hidden="true" />}
      </button>
    );
  }
  return (
    <div className="focus-assistant-picker focus-appearance-picker">
      <div className="wardrobe-caption">
        <span>{t("펫 외형")}</span>
        {applied != null && (
          current.tier !== reward.tier || current.grape !== (reward.tier === 0 && reward.grape)
        ) ? (
          <button type="button" className="wardrobe-follow" disabled={disabled} onClick={() => apply(null)}>
            <Sparkles size={12} aria-hidden="true" />
            {auto}
          </button>
        ) : (
          <span>Lv. {cap > 0 ? "1–" + (cap + 1) : "1"}</span>
        )}
      </div>
      <button
        type="button"
        className="wardrobe-toggle"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-label={
          t("펫 외형") +
          " / " +
          (applied == null ? auto : t(current.name))
        }
        onClick={() => show(true)}
      >
        <Portrait tier={current.tier} grape={current.grape} />
        <span>
          {applied == null
            ? auto
            : "Lv. " + (current.tier + 1) + " " + t(current.name)}
        </span>
        <ChevronRight size={15} aria-hidden="true" />
      </button>
      {visible &&
        createPortal(
          <Modal
            wide
            className="pet-wardrobe"
            title={t("펫 외형")}
            onClose={() => show(false)}
            beforeClose={() => !disabled}
          >
            <button
              type="button"
              ref={follow}
              className="wardrobe-auto"
              aria-pressed={applied == null}
              disabled={disabled}
              onClick={() => apply(null)}
            >
              <Sparkles size={17} aria-hidden="true" />
              {auto}
              <span>
                Lv. {reward.tier + 1}{" "}
                {t(
                  reward.tier === 0 && reward.grape
                    ? "포도"
                    : produce[reward.tier],
                )}
              </span>
              {applied == null && (
                <Check size={16} aria-hidden="true" />
              )}
            </button>
            <div className="wardrobe-rows">
              {bands.map(([start, last]) => {
                const end = Math.min(last, cap);
                return (
                  <section
                    key={start}
                    aria-label={"Lv. " + (start + 1) + "–" + (end + 1)}
                  >
                    <h3>
                      <span>
                        {t(
                          start === 0
                            ? "성장 단계"
                            : start === 8
                              ? "소요산 너머"
                              : "창세의 장",
                        )}
                      </span>
                      <small>
                        Lv. {start + 1}
                        {end > start && "–" + (end + 1)}
                      </small>
                    </h3>
                    <div className="wardrobe-grid">
                      {produce
                        .slice(start, end + 1)
                        .map((_, i) => option(i + start))}
                      {start === 0 && reward.grape && option(0, true)}
                    </div>
                  </section>
                );
              })}
            </div>
          </Modal>,
          document.body,
        )}
    </div>
  );
}
