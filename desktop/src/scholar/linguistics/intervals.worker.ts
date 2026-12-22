import { measureIntervals } from "./intervals";
self.onmessage = (e) => {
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
