import { acceptLabels } from "../labels";
import { glm, randomIntercept } from "./advanced";
import { crossedIntercept } from "./crossed";
self.onmessage = (e) => {
  if (acceptLabels(e.data)) return;
  const { x, y, model, reml, g, g2, level, exposure } = e.data;
  try {
    const result =
      model === "mixed"
        ? {
            type: "mixed",
            value: g2?.length
              ? crossedIntercept(x, y, g, g2, reml, level)
              : randomIntercept(x, y, g, reml, level),
          }
        : { type: "glm", value: glm(x, y, model, exposure, level) };
    self.postMessage({ result });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : String(e) });
  }
};
