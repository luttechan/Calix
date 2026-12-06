type Growth = { growth: number; stageGrowth?: number; current?: number; next: number | null };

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
