import { transcendenceStages } from "./transcendencePreview";

export const produce = [
  "토마토", "바나나", "망고", "키위", "파인애플", "마라탕", "과일 탕후루", "소요산",
  "월하백련", "황금사과", "별의 열매", "암브로시아", "엘릭서", "이그드라실", "천상의 이슬", "퀸테센스", "아스트룸", "엠피레움", "아에테르니타스", "캘릭스",
  ...transcendenceStages.map(stage => stage.name),
] as const;

export type PetAppearance = { tier: number; grape: boolean; appearance?: string | null };

export function equippedPet(reward: PetAppearance | null) {
  const choice = reward?.appearance;
  const tier = choice === "grape" ? 0 : choice == null ? reward?.tier ?? 0 : Number(choice);
  const grape = choice === "grape" || (choice == null && tier === 0 && Boolean(reward?.grape));
  return { tier, grape, name: grape ? "포도" : (produce[tier] ?? produce[0]) };
}
