import { acceptLabels } from "../labels";
import { analyse } from "./acoustics";
self.onmessage = (e) => {
  if (acceptLabels(e.data)) return;
  const { samples, rate, settings, origin } = e.data;
  try {
    const result = analyse(samples, rate, settings, origin);
    self.postMessage({ result }, { transfer: [result.image.buffer] });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
