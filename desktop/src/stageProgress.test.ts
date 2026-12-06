import { expect, test } from "vitest";
import { stageProgress } from "./stageProgress";

test("new level starts empty and carries only excess growth", () => {
  expect(stageProgress({current:0, next:24, growth:23.99}).remaining).toBe(0.01);
  expect(stageProgress({current:24, next:70, growth:24})).toEqual({earned:0,required:46,remaining:46,ratio:0});
  expect(stageProgress({current:24, next:70, growth:47}).ratio).toBe(0.5);
  expect(stageProgress({current:730, next:1800, growth:735.25})).toEqual({earned:5.25,required:1070,remaining:1064.75,ratio:525/107000});
});
test("terminal level stays full and test overrides stay bounded", () => {
  expect(stageProgress({current:78000,next:null,growth:80000}).ratio).toBe(1);
  expect(stageProgress({current:730,next:1800,growth:12}).ratio).toBe(0);
  expect(stageProgress({current:0,next:24,growth:80000}).ratio).toBe(1);
  expect(stageProgress(null).ratio).toBe(0);
});
