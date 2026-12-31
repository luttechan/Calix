import {
  Component, createContext, lazy, Suspense, useContext, useEffect, useLayoutEffect,
  useState, useSyncExternalStore, type ReactNode,
} from "react";
import { t } from "./i18n";
import { afterStartup } from "./startup";
import { available, observeGuide, progress, setGuideEnabled } from "./guideProgress";
import type { Page } from "./types";
import type { GuideId } from "./guideSteps";

const Card = lazy(() => import("./GuideCard"));
const Scope = createContext("main");
type Part = {page: Page; id: GuideId};
const Register = createContext<(part: Part | null) => void>(() => {});
const replay = "calix-guide-replay";

export function replayGuide() {
  window.dispatchEvent(new Event(replay));
}

export function useGuideSection(page: Page, id?: GuideId) {
  const register = useContext(Register);
  useLayoutEffect(() => {
    if (!id || page === id) return;
    register({page, id});
    return () => register(null);
  }, [register, page, id]);
}

export function useStartGuide() {
  const scope = useContext(Scope);
  return (enabled: boolean) => setGuideEnabled(scope, enabled);
}

export function GuidePreference() {
  const scope = useContext(Scope);
  const enabled = useSyncExternalStore(observeGuide, () => progress(scope).enabled);
  const [reset, setReset] = useState(false);
  return <div className="setting-row menu-guide-setting" data-setting="menu-guide">
    <div>
      <strong>{t("처음 여는 메뉴에 안내 표시")}</strong>
      <button type="button" className="quiet" disabled={reset}
        onClick={() => {setGuideEnabled(scope, true, true); setReset(true);}}>
        {t(reset ? "다음 방문부터 다시 표시" : "모든 메뉴 안내 다시 보기")}
      </button>
    </div>
    <button className={enabled ? "switch on" : "switch"} type="button" role="switch"
      aria-checked={enabled} aria-label={t("처음 여는 메뉴에 안내 표시")}
      onClick={() => {setReset(false); setGuideEnabled(scope, !enabled);}}><i/></button>
  </div>;
}

// A failed optional help chunk must never replace a page or its unsaved form.
class SafeGuide extends Component<{children: ReactNode; failed: () => void}, {error: boolean}> {
  state = {error:false};
  static getDerivedStateFromError() { return {error:true}; }
  componentDidCatch() { this.props.failed(); }
  render() { return this.state.error ? null : this.props.children; }
}

function Visit({scope, id, examples}: {scope:string; id:GuideId; examples:()=>void}) {
  const [run, setRun] = useState(() => available(scope, id) ? 0 : -1);
  const [ready, setReady] = useState(() => !document.querySelector("#calix-startup,.aurora-exit"));
  useEffect(() => ready ? undefined : afterStartup(() => setReady(true)), [ready]);
  useEffect(() => {
    const start = () => setRun(n => Math.max(n,0) + 1);
    window.addEventListener(replay, start);
    const unsubscribe = observeGuide(() => {
      if (!progress(scope).enabled) setRun(-1);
    });
    return () => { unsubscribe(); window.removeEventListener(replay,start); };
  }, [scope]);
  if (run < 0 || (!ready && run === 0)) return null;
  const exit = () => setRun(-1);
  return <SafeGuide key={run} failed={exit}>
    <Suspense fallback={null}>
      <Card scope={scope} id={id} manual={run > 0} exit={exit} examples={examples}/>
    </Suspense>
  </SafeGuide>;
}

export function MenuGuide({page, scope="main", ready, overlay, examples, children}: {
  page: Page; scope?: string; ready: boolean; overlay?: GuideId; examples: () => void; children: ReactNode;
}) {
  const [part, register] = useState<Part | null>(null);
  const id = overlay ?? (page === part?.page ? part.id : page);
  return <Scope.Provider value={scope}>
    <Register.Provider value={register}>
      {children}
      {ready && <Visit key={scope + ":" + id} scope={scope} id={id} examples={examples}/>}
    </Register.Provider>
  </Scope.Provider>;
}
