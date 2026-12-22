type Growth = { growth: number; stageGrowth?: number; tierCredit?: number; current?: number; next: number | null };

export function stageProgress(reward: Growth | null) {
  if (!reward || reward.next === null) {
    return { earned: 0, required: null, remaining: 0, ratio: reward ? 1 : 0 };
  }
  // Use the engine's hundredths so the label and bar agree at every boundary.
  const start = Math.round((reward.current ?? 0) * 100);
  const span = Math.max(0, Math.round(reward.next * 100) - start);
  const earned = Math.min(span, Math.max(0, Math.round((reward.stageGrowth ?? reward.growth) * 100) - start));
  return { earned: earned / 100, required: span / 100,
    remaining: (span - earned) / 100, ratio: span ? earned / span : 0 };
}

type FeedState = Growth & {
  balance: number; free: number; foodGrowth?: number; growth_penalty?: number;
  earnedTier: number; tier: number;
};

export function feedPreview(state: FeedState, count: number) {
  const free = Math.min(count, state.free);
  const cost = count - free;
  const growth = Math.round((state.foodGrowth ?? 2) * 100);
  // Unlock checks use gross growth in hundredths, before the daily stress deduction.
  const levelScore = Math.round(state.growth * 100) + Math.round((state.tierCredit ?? 0) * 100);
  const current = levelScore + Math.round((state.growth_penalty ?? 0) * 100);
  const normal = state.earnedTier === state.tier && Math.round((state.stageGrowth ?? state.growth) * 100) === levelScore;
  const toNext = normal && state.next !== null && growth > 0
    ? Math.max(1, Math.ceil((Math.round(state.next * 100) - current) / growth)) : 0;
  return { free, cost, gain: count * growth / 100, left: state.balance - state.free - cost, toNext };
}
