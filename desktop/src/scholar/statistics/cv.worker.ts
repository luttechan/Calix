import { acceptLabels } from "../labels";
import { validateModel } from "./cv";
self.onmessage = (e) => {
  if (acceptLabels(e.data)) return;
  try {
    self.postMessage({
      value: validateModel(e.data, (complete) =>
        self.postMessage({ complete }),
      ),
    });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
