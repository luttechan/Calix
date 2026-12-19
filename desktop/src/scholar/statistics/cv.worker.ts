import { validateModel } from "./cv";
self.onmessage = (e) => {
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
