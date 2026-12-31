import Screen from "./main";
export { selectLabels } from "./labels";
import math from "katex/dist/katex.min.css?inline";
import common from "./style.css?inline";
import language from "./linguistics/language.css?inline";
import calculator from "./calculator/style.css?inline";
import calculus from "./mathematics/calculus.css?inline";
import graph from "./graph/graph.css?inline";
import glass from "./glass.css?inline";
import board from "./graph/board.css?inline";
import locale from "./locale.css?inline";
import windowLights from "../window-lights.css?inline";

// WebView2 resolves shadow-tree font families through the owner document.
const sheets = [math, common, language, calculator, calculus, graph, glass, board, windowLights, locale].join("\n");
const faces = /@font-face\s*\{[^{}]*\}/g;
export const surface = {
  Screen,
  fonts: (sheets.match(faces) ?? []).join("\n"),
  css: sheets.replace(faces, ""),
};
