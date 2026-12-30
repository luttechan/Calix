import { Suspense, useState, type ComponentProps } from "react";
import { Modal } from "./App";
import { deferredPage } from "./deferredPage";
import { t } from "./i18n";
import { useRealmLabel } from "./OmniumRealm";
import { OrchardIcon } from "./OrchardIcon";
import "./orchard-help.css";

const Help = deferredPage(() => import("./OrchardHelp").then(m => m.OrchardHelp));
const Memories = deferredPage(() => import("./MemoryDrawer").then(m => m.OrchardMemories));
const warmHelp = () => { void Help.prepare().catch(() => {}); };

export function OrchardHelpButton({ earnedTier = 0 }: { earnedTier?: number }) {
  const [open, setOpen] = useState(false);
  const label = useRealmLabel()("과수원 도움말");
  return <>
    <button data-co-cue="help" className="icon-button focus-tooltip" type="button" aria-label={label} data-tooltip={label}
      onPointerEnter={warmHelp} onFocus={warmHelp} onClick={() => setOpen(true)}>
      <OrchardIcon name="help" size={26} />
    </button>
    {open && <Modal title={label} className="orchard-help-dialog" onClose={() => setOpen(false)}>
      <Suspense fallback={<p className="orchard-help-status" role="status">{t("불러오는 중")}</p>}>
        <Help earnedTier={earnedTier} />
      </Suspense>
    </Modal>}
  </>;
}

export function OrchardMemories(props: ComponentProps<typeof Memories>) {
  const pending = <button type="button" className="icon-button focus-tooltip" disabled
    aria-label={t("추억 서랍")} aria-busy="true"><OrchardIcon name="drawer" size={26} /></button>;
  return <Suspense fallback={pending}><Memories {...props} /></Suspense>;
}
