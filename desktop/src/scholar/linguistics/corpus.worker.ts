import { tx, acceptLabels } from "../labels";
import { indexCorpus, study, type Dataset } from "./corpus";
let data: Dataset | undefined;
self.onmessage = (e) => {
  if (acceptLabels(e.data)) return;
  const { docs, options, kind, id } = e.data;
  try {
    if (docs) {
      data = undefined;
      data = indexCorpus(docs, options);
    }
    if (!data) throw Error(tx("자료를 다시 선택하세요."));
    self.postMessage({ id, result: study(data, kind, options) });
  } catch (e) {
    self.postMessage({ id, error: e instanceof Error ? e.message : String(e) });
  }
};
