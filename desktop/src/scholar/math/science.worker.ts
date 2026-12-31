import { acceptLabels } from "../labels";
import { run } from "./scienceJob";
self.onmessage = ({ data }) => {
  if (!acceptLabels(data)) self.postMessage(run(data));
};
