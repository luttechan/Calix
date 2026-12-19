import { curveFit } from "./fit";
self.onmessage = ({ data: a }) => {
  try {
    self.postMessage({
      result: curveFit(a.formula, a, a.raw, a.absolute === "yes"),
    });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : String(e) });
  }
};
