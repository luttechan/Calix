import { geometry, type Request } from "./geometry";
self.onmessage = ({ data }: MessageEvent<Request>) => {
  try {
    self.postMessage({ frame: geometry(data) });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : "그래프 계산 실패" });
  }
};
