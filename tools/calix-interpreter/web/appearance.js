// Aurora exports appearance tokens only. Reader-local night mode stays
// independent of the opt-in and is restored when the preview ends.
const accents = {
  peach: ["#ffdaae","#964113","#ffa3b2"], rose: ["#ffbbd4","#a12356","#ffb498"],
  iris: ["#d4c2ff","#6041a4","#f1a9df"], blue: ["#b0daff","#1a56a0","#99c4ff"],
  mint: ["#95f3db","#07695d","#83c5ff"], lime: ["#dff899","#446408","#91e7b0"],
  apricot: ["#ffe39e","#835309","#ffbd6e"],
  lake: ["#a4ebff","#0a5b79","#75d7dd"],
  lilac: ["#ebb5ff","#732e8e","#b49aff"],
  cherry: ["#ffb9b9","#9e323c","#ff8a96"],
  tea: ["#bde8ab","#315f42","#70bb8d"],
  silver: ["#ecebfa","#474657","#acbde9"],
};
let lighting, stop, cancelEntrance;
export function readerLight(target, key) {
  if (!stop) return;
  cancelEntrance?.();
  cancelEntrance = lighting.entrance(target, key);
}
export function minimizeReader(action) {
  return stop ? lighting.leaveWindow(action) : action();
}

export function connectAppearance(invoke, theme) {
  const root = document.documentElement;
  let original = false, active = null, serial = 0, lightOverride = null;
  try { original = localStorage.getItem("appearance") === "dark"; } catch {}
  async function refreshLight() {
    if (!active || active.reduced) {
      cancelEntrance?.();
      stop?.();
      stop = cancelEntrance = undefined;
      return;
    }
    if (stop) return;
    try {
      lighting ??= await import("./calix-light.js");
      if (active && !active.reduced && !stop) stop = lighting.listenForLight(true);
    } catch { /* The editor also runs from an unpacked development tree. */ }
  }
  function paint() {
    const controls = document.querySelector(".reader-controls");
    controls?.classList.toggle("calix-lights", !!active);
    if (!active) {
      delete root.dataset.glassLook;
      delete root.dataset.glassLight;
      delete root.dataset.glassArt;
      delete root.dataset.conserve;
      delete root.dataset.noMotion;
      for (const key of ["blur","light","shade","alpha","accent","second"]) root.style.removeProperty("--lens-" + key);
      theme(original);
      void refreshLight();
      return;
    }
    const p = active;
    const day = ["air","dawn"].includes(p.look);
    const light = lightOverride ?? day;
    root.dataset.glassLook = light === day ? p.look : light ? "air" : "polar";
    root.dataset.glassLight = String(light);
    root.dataset.glassArt = p.art;
    root.toggleAttribute("data-conserve", !!p.conserve);
    root.toggleAttribute("data-no-motion", !!p.reduced);
    const colors = accents[p.palette] ?? accents.peach;
    root.style.setProperty("--lens-blur", p.blur + "px");
    root.style.setProperty("--lens-light", p.brightness + "%");
    root.style.setProperty("--lens-shade", p.shade + "%");
    root.style.setProperty("--lens-alpha", (p.opacity * .57 + 30).toFixed(1) + "%");
    root.style.setProperty("--lens-accent", colors[light ? 1 : 0]);
    root.style.setProperty("--lens-second", colors[2]);
    theme(!light);
    void refreshLight();
  }
  async function refresh() {
    if (!globalThis.__TAURI_INTERNALS__) return;
    const id = ++serial;
    try {
      const view = await invoke("window_theme");
      if (id !== serial || JSON.stringify(view) === JSON.stringify(active)) return;
      active = view;
      lightOverride = null;
      paint();
    } catch { /* Classic hosts do not export appearance settings. */ }
  }
  paint();
  void refresh();
  window.addEventListener("focus", refresh);
  return () => {
    if (active) lightOverride = root.classList.contains("dark");
    else {
      original = !original;
      try { localStorage.setItem("appearance", original ? "dark" : "light"); } catch {}
    }
    paint();
  };
}
