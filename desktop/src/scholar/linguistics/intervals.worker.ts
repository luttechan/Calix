import { acceptLabels } from "../labels";
import { measureIntervals } from "./intervals";
self.onmessage = (e) => {
  if (acceptLabels(e.data)) return;
  const { signal, rate, settings, segments } = e.data;
  try {
    const rows = measureIntervals(segments, signal, rate, settings, (done) =>
      self.postMessage({ done }),
    );
    self.postMessage({ rows });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
