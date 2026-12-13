import { Award, BookOpen, GraduationCap, Sparkles, Star, Trophy } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { rpc } from "./bridge";
import { hyperRewards, oathScenes } from "./FocusScenery";
import { t, useLanguage } from "./i18n";
import { earnedOrchardBadges } from "./OrchardBadges";
import type { Snapshot } from "./types";

type FocusAchievements = {
  hyper_trials?: { unlocked: boolean }[];
  oath?: { rank: number };
  route_omnium?: boolean;
};

export function RouteMemories({firstLight}: {firstLight: boolean}) {
  useLanguage();
  const panelId = useId();
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [badges, setBadges] = useState<ReturnType<typeof earnedOrchardBadges>>();
  const [incomplete, setIncomplete] = useState(false);
  const open = hovered || pinned;

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      rpc<Parameters<typeof earnedOrchardBadges>[0]>("focus.orchard.badges"),
      rpc<FocusAchievements>("focus.achievements"),
      rpc<Pick<Snapshot, "graduation">>("bootstrap"),
    ]).then(([orchard, focus, profile]) => {
      if (!active) return;
      const next = orchard.status === "fulfilled" ? earnedOrchardBadges(orchard.value) : [];
      if (focus.status === "fulfilled") {
        const progress = focus.value;
        for (const [index, trial] of (progress.hyper_trials ?? []).entries()) {
          const reward = hyperRewards[index];
          if (reward && trial.unlocked) next.push({ id: "hyper-" + reward.id, name: reward.name, icon: Sparkles });
        }
        for (const oath of oathScenes) {
          if ((progress.oath?.rank ?? 0) >= oath.rank) next.push({ id: oath.id, name: oath.name, icon: Star });
        }
        if (progress.route_omnium) next.push({ id: "omnium", name: "만물의 성배", icon: Trophy });
      }
      if (profile.status === "fulfilled" && profile.value.graduation?.state === "completed") {
        next.push({ id: "ad-astra", name: "Ad Astra", icon: GraduationCap });
      }
      if (firstLight) next.push({ id: "first-light", name: "첫 빛을 본 자", icon: Star });
      setBadges(next);
      setIncomplete([orchard, focus, profile].some(result => result.status === "rejected"));
    });
    return () => { active = false; };
  }, [firstLight]);

  return <div className="route-notebook" onPointerLeave={() => setHovered(false)}>
    <button type="button" className="route-notebook-trigger" aria-expanded={open} aria-controls={panelId}
      onPointerEnter={event => { if (event.pointerType !== "touch") setHovered(true); }}
      onClick={() => { setPinned(!pinned); if (pinned) setHovered(false); }}>
      <span><BookOpen size={16} aria-hidden />{t("기억의 노트")}</span>
    </button>
    <section className="route-notebook-panel" id={panelId} aria-label={t("획득한 업적")} hidden={!open} tabIndex={0}>
      <header><Award size={17} aria-hidden /><strong>{t("획득한 업적")}</strong>{badges && <b>{badges.length}</b>}</header>
      {badges?.length ? <ul>{badges.map(({id, name, icon: Icon}) =>
        <li key={id}><Icon size={15} aria-hidden /><span>{t(name)}</span></li>)}</ul>
        : !incomplete && <p role="status">{t(badges ? "획득한 업적이 없습니다." : "불러오는 중")}</p>}
      {incomplete && <p role="status">{t("일부 업적을 불러오지 못했습니다.")}</p>}
    </section>
  </div>;
}
