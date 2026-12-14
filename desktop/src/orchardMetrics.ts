export const goals = {
  meals: ["먹이 {0}개 주기", 1],
  biggest_meal_day: ["하루에 먹이 {0}개 주기", 1],
  pets: ["쓰다듬기 {0}회", 1],
  pet_days: ["쓰다듬은 날 {0}일", 1],
  study_days: ["하루 10분 이상 집중 {0}일", 1],
  review_days: ["하루 10분 이상 복습 {0}일", 1],
  activities: ["서로 다른 학습 항목 {0}개 기록", 1],
  focused_seconds: ["누적 집중 {0}시간", 3600],
  best_day_seconds: ["하루에 {0}시간 집중", 3600],
  hyper_days: ["하루 4시간 이상 집중 {0}일", 1],
  level: ["성장 Lv. {0} 도달", 1],
  rest_days: ["하루 1분 이상 휴식 {0}일", 1],
  shared_days: ["10분 이상 집중하고 과일을 돌본 날 {0}일", 1],
  longest_streak: ["하루 10분 이상 집중 {0}일 연속", 1],
  longest_endurance_streak: ["하루 4시간 이상 집중 {0}일 연속", 1],
  deep_days: ["하루 6시간 이상 집중 {0}일", 1],
  steady_days: ["하루 2시간 이상 집중 {0}일", 1],
  longest_hyper_weeks: ["주 3일 이상, 12시간 집중 {0}주 연속", 1],
} as const;

export type Metric = keyof typeof goals;
