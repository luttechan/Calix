// Slot numbers are persistent reward IDs. Chapters inside a slot share that
// entry check, but have separate titles, art and replay positions.
export const sections = [
  [1], [2], [3], [4], [5, 6], [7], [8, 9], [10, 11],
] as const;
export const chapterNames = [
  "", "천구의 끝에서", "귀환", "왕좌의 주인", "결전", "가나", "클로네",
  "낙일", "마지막 선택", "천지개벽", "창세", "귀향", "에필로그", "내일 또 만나자.",
] as const;
export const translations = [
  "", "THE EDGE OF HEAVEN", "RETURN", "THE EMPTY THRONE", "THE LAST BATTLE",
  "GANA", "CLONÉ", "SUNDOWN", "THE LAST CHOICE", "THE RIFT", "GENESIS", "HOME",
  "EPILOGUE", "TOMORROW",
] as const;

export const chapterTitle = (chapter:number, unlocked=false) =>
  chapter===5 && !unlocked ? "재점화" : chapterNames[chapter];
export const chapterSubtitle = (chapter:number, unlocked=false) =>
  chapter===5 && !unlocked ? "REIGNITION" : translations[chapter];

export const gateFor = (chapter: number) =>
  sections.findIndex(list => list.some(n => n === chapter));
export const chapterCode = (n: number) => String(n).padStart(2, "0");
