import { dayDiff, type Block } from "./plannerData";

export const countDone = (items: Block[]) => items.filter((b) => b.done).length;
export const titleOf = (b: Block) => [b.subject, b.title].filter(Boolean).join(" / ");
export const examText = (today: string, day: string) => (day === today ? "D-Day" : "D−" + dayDiff(today, day));
