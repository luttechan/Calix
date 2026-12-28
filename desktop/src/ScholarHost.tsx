import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { t } from "./i18n";
import { replayGuide } from "./MenuGuide";
import "./scholar-frame.css";

export function scholarAvailable() {
  return isTauri() && getCurrentWindow().label === "main";
}

type Mounted = typeof import("./scholar/surface").surface;

// A modal in the existing WebView inherits Calix lock, focus, tray and exit handling.
// Isolate the two design systems without an iframe or a second app entry point.
export default function ScholarHost({ closeDesk }: { closeDesk: () => void }) {
  const frame = useRef<HTMLDialogElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const [mount, setMount] = useState<ShadowRoot>();
  const [loaded, setLoaded] = useState<Mounted>();
  const [failed, setFailed] = useState(false);

  useLayoutEffect(() => {
    const modal = frame.current!;
    const element = slot.current!;
    setMount(element.shadowRoot ?? element.attachShadow({mode: "open"}));
    modal.showModal();
    return () => modal.close();
  }, []);
  useEffect(() => {
    let live = true;
    if (!scholarAvailable()) { setFailed(true); return; }
    void import("./scholar/surface").then(module => {
      if (live) setLoaded(module.surface);
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  // Tauri authenticates styles in the initial HTML. Use the bundled stylesheets
  // directly in the shadow tree and register their font faces in its document.
  useLayoutEffect(() => {
    if (!loaded || !mount) return;
    const sheet = new CSSStyleSheet();
    const fonts = new CSSStyleSheet();
    try {
      sheet.replaceSync(loaded.css);
      fonts.replaceSync(loaded.fonts);
      mount.adoptedStyleSheets = [sheet];
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, fonts];
    } catch {
      setLoaded(undefined);
      setFailed(true);
    }
    return () => {
      mount.adoptedStyleSheets = [];
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(item => item !== fonts);
    };
  }, [loaded, mount]);
  return createPortal(
    <><dialog className="scholar-frame" aria-label="Calix Scholar" ref={frame}
      onCancel={event => { event.preventDefault(); if (!loaded) closeDesk(); }}>
      <div ref={slot} className="scholar-slot" lang="ko"/>
      {loaded && mount ? createPortal(<loaded.Screen closeDesk={closeDesk} onGuide={replayGuide} />, mount) :
        <section aria-busy={!failed} className="scholar-progress">
          <strong>Calix Scholar</strong>
          {failed ? <span role="alert">{t("연구실을 다시 여세요.")}</span> : <progress aria-label="Calix Scholar" />}
          <button type="button" onClick={closeDesk}>{t("연구실")}</button>
        </section>
      }
    </dialog>

    </>, document.body
  );
}
