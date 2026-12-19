import Screen from "./main";
import math from "katex/dist/katex.min.css?inline";
import common from "./style.css?inline";
import language from "./linguistics/language.css?inline";
import calculator from "./calculator/style.css?inline";
import graph from "./graph/graph.css?inline";

// WebView2 resolves shadow-tree font families through the owner document.
const sheets = [math, common, language, calculator, graph].join("\n");
const faces = /@font-face\s*\{[^{}]*\}/g;
export const surface = {
  Screen,
  fonts: (sheets.match(faces) ?? []).join("\n"),
  css: sheets.replace(faces, ""),
};
