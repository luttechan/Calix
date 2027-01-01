import { transcendenceStages } from "./transcendencePreview";

export const produce = [
  "토마토", "바나나", "망고", "키위", "파인애플", "마라탕", "과일 탕후루", "소요산",
  "월하백련", "황금사과", "별의 열매", "암브로시아", "엘릭서", "이그드라실", "천상의 이슬", "퀸테센스", "아스트룸", "엠피레움", "아에테르니타스", "캘릭스",
  ...transcendenceStages.map(stage => stage.name),
] as const;

export type PetAppearance = {
  tier: number;
  grape: boolean;
  appearance?: string | null;
  earnedTier?: number;
  appearanceTier?: number;
};

// Older engines can report the lifetime maximum while previewing a lower level.
export function wardrobeTier(reward: PetAppearance) {
  const cap = Math.min(reward.tier, reward.appearanceTier ?? reward.earnedTier ?? reward.tier, produce.length - 1);
  return Number.isInteger(cap) && cap >= 0 ? cap : 0;
}

export function wardrobeSelection(reward: PetAppearance, choice = reward.appearance): string | null {
  if (choice === "grape") return reward.grape ? choice : null;
  return typeof choice === "string" && /^(0|[1-9][0-9]?)$/.test(choice)
    && Number(choice) <= wardrobeTier(reward) ? choice : null;
}

export function equippedPet(reward: PetAppearance | null) {
  const choice = reward ? wardrobeSelection(reward) : null;
  const current = reward?.tier ?? 0;
  const grape = choice === "grape" || (choice === null && current === 0 && !!reward?.grape);
  const tier = grape ? 0 : choice !== null ? Number(choice) : current;
  return { tier, grape, name: grape ? "포도" : (produce[tier] ?? produce[0]) };
}
