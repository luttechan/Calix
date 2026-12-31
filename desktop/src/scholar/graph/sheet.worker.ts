import { tx, acceptLabels } from "../labels";
import { geometry, type Request } from "./geometry";
self.onmessage = ({ data }: MessageEvent<Request>) => {
  if (acceptLabels(data)) return;
  try {
    self.postMessage({ frame: geometry(data) });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : tx("그래프 계산 실패") });
  }
};
