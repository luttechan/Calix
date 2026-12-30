import { useEffect, useState, useSyncExternalStore, type ButtonHTMLAttributes } from "react";
import { Minus, Square, X } from "lucide-react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { t, useLanguage } from "./i18n";
import { leaveWindow } from "./glassScenes";
import "./window-lights.css";

export function sendToTray() {
  if (!window.dispatchEvent(new Event("calix:close-main", {cancelable:true}))) return;
  if (isTauri()) void leaveWindow(() => getCurrentWindow().close()).catch(() => {});
}

// Follow the rendered appearance. Login windows receive tokens from Aurora
// and don't persist the host's settings or background.
function watchTheme(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributeFilter: ["data-glass-look"] });
  return () => observer.disconnect();
}
const activeTheme = () => document.documentElement.hasAttribute("data-glass-look");
export function useWindowLights() {
  return useSyncExternalStore(watchTheme, activeTheme, () => false);
}

// Maximizing via a double click, a keyboard shortcut, or Windows snap must
// update the label too. Coalesce resize events, ignore stale asynchronous reads.
function useMaximized(active: boolean) {
  const [maximized, set] = useState(false);
  useEffect(() => {
    if (!active) return;
    const win = getCurrentWindow();
    let generation = 0;
    let frame = 0;
    const refresh = () => {
      cancelAnimationFrame(frame);
      const id = ++generation;
      frame = requestAnimationFrame(() => {
        void win.isMaximized().then(value => {
          if (generation === id) set(value);
        }).catch(() => {});
      });
    };
    refresh();
    window.addEventListener("resize", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      ++generation;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [active]);
  return maximized;
}

type Controls = {
  closeDesk?: () => void;
  closeLogin?: () => void;
  closeMenu?: Pick<ButtonHTMLAttributes<HTMLButtonElement>,
    "aria-haspopup"|"aria-expanded"|"aria-keyshortcuts"|"onContextMenu"|"onKeyDown">;
};

export function WindowControls({ closeDesk, closeLogin, closeMenu }: Controls = {}) {
  useLanguage();
  const enabled = useWindowLights();
  const desktop = isTauri();
  const canRestore = enabled || !!closeDesk;
  const maximized = useMaximized(desktop && canRestore);
  if (!desktop) return null;
  const win = getCurrentWindow();
  const minimize = () => void leaveWindow(async () => {
    await win.minimize();
    if (win.label === "main") window.dispatchEvent(new Event("calix:window-minimized"));
  }).catch(() => {});
  const actions = {
    close: { name: closeDesk || closeLogin ? t("닫기") : t("트레이로 이동"), icon: <X size={17}/>, run: closeDesk ?? closeLogin ?? sendToTray },
    minimize: { name: t("최소화"), icon: <Minus size={15}/>, run: minimize },
    zoom: { name: t(maximized && canRestore ? "복원" : "최대화"),
      icon: <Square size={12}/>, run: () => void win.toggleMaximize().catch(() => {}) },
  };
  // Both themes follow Windows' visual and keyboard order on the right.
  const order = ["minimize", "zoom", "close"] as const;
  return <div className={(closeDesk ? "winctl" : "window-controls")+(enabled ? " calix-lights" : "")}
    dir="ltr" data-menu-visible={enabled && closeMenu?.["aria-expanded"] === true || undefined}
    data-no-window-drag={enabled ? "" : undefined}>
    {order.map(id => {
      const action = actions[id];
      return <button key={id} type="button" className={closeDesk ? "btn flat icon" : undefined}
        data-light={enabled ? (id==="zoom" && maximized ? "restore" : id) : undefined}
        title={action.name} aria-label={action.name} onClick={action.run}
        {...(enabled && id==="close" ? closeMenu : undefined)}>
        {enabled && <i className="light-glyph" aria-hidden="true"/>}
        {action.icon}
      </button>;
    })}
  </div>;
}
