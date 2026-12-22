import { useLayoutEffect, type RefObject } from "react";

// WebView2 can become active a frame later than its host HWND. Only restore
// an idle field. In particular, never redirect typing from a recovery dialog.
export function useCredentialFocus(
  ref: RefObject<HTMLInputElement | null>, enabled: boolean, retry = false,
) {
  useLayoutEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const focus = (force = false) => {
      const input = ref.current;
      if (!input || !input.isConnected || input.disabled || document.hidden ||
          input.closest("[inert], [hidden]") || !input.getClientRects().length) return;
      const owner = input.closest("dialog");
      const dialogs = document.querySelectorAll("dialog[open]");
      if ((owner && !owner.open) || (dialogs.length && dialogs[dialogs.length - 1] !== owner)) return;
      const active = document.activeElement;
      if (active === input) return;
      if (active && active !== document.body && active !== document.documentElement) {
        if (!force || !input.form?.contains(active) || active.matches("input,textarea,select,[contenteditable]")) return;
      }
      input.focus({ preventScroll: true });
    };
    const regain = () => {
      focus();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => focus());
    };
    // Wait until focus has settled before deciding whether the user tabbed
    // to another control or simply clicked the backdrop.
    const afterBlur = (e: FocusEvent) => {
      if (e.target !== ref.current || e.relatedTarget || !document.hasFocus()) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { if (document.hasFocus()) focus(); });
    };
    focus(retry);
    frame = requestAnimationFrame(() => focus());
    document.addEventListener("calix:startup-interactive", regain);
    document.addEventListener("calix:startup-ready", regain);
    document.addEventListener("visibilitychange", regain);
    document.addEventListener("close", regain, true);
    document.addEventListener("focusout", afterBlur);
    window.addEventListener("focus", regain);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("calix:startup-interactive", regain);
      document.removeEventListener("calix:startup-ready", regain);
      document.removeEventListener("visibilitychange", regain);
      document.removeEventListener("close", regain, true);
      document.removeEventListener("focusout", afterBlur);
      window.removeEventListener("focus", regain);
    };
  }, [enabled, retry, ref]);
}
