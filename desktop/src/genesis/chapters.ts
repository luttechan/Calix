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


// The epilogue follows the 12-second blackout in the last reading. It doesn't
// inherit the original script's exit-time scene or its after-credits flags.
export const lisetteSections = [
  [1,2], [3,4], [5,6], [7,8], [9,10], [11,12], [13,14], [15,16,17],
] as const;
export const lisetteNames = [
  "", "마지막 정기교신", "선배한테는 비밀이에요", "섭정의 유언", "428일",
  "두 사람의 왕", "내가 사랑했던 사람", "항법사 리제트 로셰", "청출어람",
  "제429차 교신", "약속", "두 사람을 위한 귀환 항로", "최후의 항법",
  "좋아했습니다", "그날의 나에게", "세상에서 제일 멋있는 선배님", "귀향", "제430차 교신",
] as const;
const lisetteSubtitles = [
  "", "THE LAST SCHEDULED CALL", "DON’T TELL HER", "THE REGENT’S LAST WORDS", "428 DAYS",
  "THE KING OF TWO", "THE ONE I LOVED", "NAVIGATOR LISETTE ROCHER", "THE STUDENT SURPASSES THE MASTER",
  "CALL NO. 429", "A PROMISE", "A COURSE HOME FOR TWO", "THE LAST MANOEUVRE",
  "I WAS IN LOVE WITH YOU", "TO MYSELF THAT DAY", "THE BEST MENTOR IN THE WORLD", "HOMECOMING", "EPILOGUE",
] as const;
export const sectionsFor=(original:boolean):readonly (readonly number[])[]=>
  original ? sections : lisetteSections;
export const chapterTitle=(chapter:number, original=false)=>
  (original ? chapterNames : lisetteNames)[chapter];
export const chapterSubtitle=(chapter:number, original=false)=>
  (original ? translations : lisetteSubtitles)[chapter];
export const gateFor=(chapter:number, original=true)=>
  sectionsFor(original).findIndex(list=>list.includes(chapter));
export const chapterCode=(n:number)=>String(n).padStart(2,"0");
