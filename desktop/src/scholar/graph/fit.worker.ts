import { acceptLabels } from "../labels";
import { curveFit } from "./fit";
self.onmessage = ({ data: a }) => {
  if (acceptLabels(a)) return;
  try {
    self.postMessage({
      result: curveFit(a.formula, a, a.raw, a.absolute === "yes"),
    });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : String(e) });
  }
};
