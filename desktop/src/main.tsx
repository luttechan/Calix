import "./contextMenuPolicy";
import { prepareDesktop } from "./prepareDesktop";
import { primeIntro } from "./startup";

prepareDesktop();
primeIntro();

// Let the splash paint and the engine start while the workspace modules
// and styles load. Vite loads this chunk's CSS before mounting React.
void import("./renderDesktop").catch(() => {
  const overlay = document.getElementById("calix-startup");
  const retry = document.createElement("button");
  retry.type = "button";
  retry.className = "startup-retry";
  retry.textContent = "Calix 다시 열기";
  retry.onclick = () => location.reload();
  (overlay ?? document.body).append(retry);
  retry.focus();
});
