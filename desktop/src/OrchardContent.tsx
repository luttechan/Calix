import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Download, Sprout } from "lucide-react";
import { Modal, useCalix } from "./App";
import { rpc } from "./bridge";
import { PageHeading } from "./PageHeading";
import { PixelFruit } from "./PixelFruit";
import { OrchardParade } from "./OrchardParade";
import { equippedPet, type PetAppearance } from "./orchardPets";
import { t, useLanguage } from "./i18n";
import "./orchard-content.css";

type Pack = { version: string; sha256: string; size: number };
type Status = { enabled: boolean; installed: boolean; busy: boolean; failed: boolean; backup?: string };
const listeners = new Set<() => void>();
let status: Status | undefined = __CALIX_ORCHARD_SPLIT__ ? undefined
  : { enabled: true, installed: true, busy: false, failed: false };
let checking: Promise<Pack> | undefined;
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function command(method: string, args = {}) {
  checking ??= fetch("./orchard-pack.json").then(response => {
    if (!response.ok) throw new Error(t("과수원 설치 정보를 읽지 못했습니다."));
    return response.json() as Promise<Pack>;
  }).catch(error => { checking = undefined; throw error; });
  const next = await rpc<Status>(method, { ...args, pack: await checking });
  status = next;
  listeners.forEach(listener => listener());
  return next;
}

export function useOrchardContent() {
  return useSyncExternalStore(subscribe, () => status);
}

export function OrchardContentShortcut({ children }: { children: ReactNode }) {
  const pack = useOrchardContent();
  return pack?.enabled && pack.installed ? children : null;
}

export function OrchardPackSync({ active }: { active: boolean }) {
  const pack = useOrchardContent();
  useEffect(() => {
    if (!__CALIX_ORCHARD_SPLIT__ || !active) return;
    const handleError = () => {
      status = { enabled: status?.enabled ?? false, installed: status?.installed ?? false, busy: false, failed: true };
      listeners.forEach(listener => listener());
    };
    void command("orchard.status", { auto: true }).catch(handleError);
  }, [active]);
  useEffect(() => {
    if (!active || !pack?.busy) return;
    const timer = window.setTimeout(() => {
      void command("orchard.status").catch(() => {
        status = { ...pack, busy: false, failed: true };
        listeners.forEach(listener => listener());
      });
    }, 900);
    return () => clearTimeout(timer);
  }, [active, pack]);
  return null;
}

export function OrchardContentGate({ title, children }: { title: string; children: ReactNode }) {
  const pack = useOrchardContent();
  const { notify } = useCalix();
  if (pack?.enabled && pack.installed) return children;
  const toggle = () => void command("orchard.toggle", { enabled: true }).catch(error => notify(String(error), true));
  return <section className="learning-page">
    <PageHeading title={title} />
    <div className="glass orchard-content-gate">
      <OrchardParade />
      {!pack || pack.busy ? <p role="status">{t(pack?.busy ? "과수원 콘텐츠 설치 중" : "불러오는 중")}</p>
        : <>{pack.failed && <p role="alert">{t("과수원 콘텐츠를 내려받지 못했습니다.")}</p>}
          <button type="button" className="primary" onClick={toggle}>
            {pack.installed ? <Sprout size={16} aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
            {t(pack.failed ? "다시 시도" : pack.installed ? "과수원 켜기" : "과수원 콘텐츠 설치")}
          </button></>}
    </div>
  </section>;
}

export function OrchardContentSettings({ onBackup }: { onBackup: () => void }) {
  const pack = useOrchardContent();
  const { notify } = useCalix();
  const [step, setStep] = useState(0);
  useLanguage();
  const removalWord = t("과수원 제거");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [removalPet, setRemovalPet] = useState<ReturnType<typeof equippedPet>>();
  const confirming = step > 0;
  useEffect(() => {
    if (!confirming) return;
    let active = true;
    void rpc<PetAppearance & { earnedTier: number }>("focus.rewards")
      .then(reward => { if (active) setRemovalPet(equippedPet({ ...reward, tier: reward.earnedTier ?? reward.tier })); })
      .catch(() => {});
    return () => { active = false; };
  }, [confirming]);
  if (!__CALIX_ORCHARD_SPLIT__) return null;
  const toggle = async (enabled: boolean) => {
    setBusy(true);
    try { await command("orchard.toggle", { enabled }); }
    catch (error) { notify(String(error), true); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (busy || pack?.busy || step !== 2 || !removalWord || typed !== removalWord) return;
    setBusy(true);
    try {
      const result = await command("orchard.remove", { confirm: "과수원 제거" });
      setStep(0);
      notify(t("복구용 백업 저장 완료. {0}", [result.backup ?? ""]));
    } catch (error) { notify(String(error), true); }
    finally { setBusy(false); }
  };
  return <>
    <div className="setting-row">
      <div>
        <strong>{t("과수원 콘텐츠")}</strong>
        <small className="orchard-content-status" role="status">{t(pack?.busy ? "설치 중" : pack?.failed ? "다운로드 실패"
          : pack?.installed ? "설치됨" : pack ? "설치 안 됨" : "불러오는 중")}</small>
      </div>
      <button type="button" className={`switch ${pack?.enabled ? "on" : ""}`} role="switch" aria-checked={pack?.enabled ?? false}
        aria-label={t("과수원 콘텐츠")} disabled={!pack || pack.busy || busy} onClick={() => void toggle(!pack?.enabled)}><i aria-hidden="true" /></button>
    </div>
    {pack?.failed && <button type="button" className="settings-link" disabled={busy} onClick={() => void toggle(true)}>{t("다시 시도")}</button>}
    {pack && <button type="button" className="settings-link" disabled={pack.busy || busy}
      onClick={() => { setTyped(""); setRemovalPet(undefined); setStep(1); }}>{t("과수원 콘텐츠 제거")}</button>}
    {step > 0 && <Modal title={t("과수원 콘텐츠 제거")} onClose={() => { if (!busy) setStep(0); }}>
      <div className="orchard-remove">
        <div className="orchard-remove-fruit" aria-hidden="true">
          {removalPet && <PixelFruit {...removalPet} name={t(removalPet.name)} fire={false} crying />}
        </div>
        {step === 1 ? <><strong>{t("과수원 기록을 모두 삭제할까요?")}</strong>
          <p>{t("성장 기록, 포인트, 호감도, 수집품, 소꿉집 배치를 삭제합니다. 집중 시간과 학습 기록은 유지됩니다.")}</p>
          <p>{t("제거 전에 자동으로 백업합니다. 별도 백업도 가능합니다.")}</p>
          <div className="orchard-remove-actions">
            <button type="button" onClick={onBackup}>{t("개인 자료 백업")}</button>
            <button type="button" className="danger" onClick={() => setStep(2)}>{t("계속")}</button>
          </div></> : <>
          <p>{t("삭제한 과수원 기록은 백업으로만 복구할 수 있습니다.")}</p>
          <label>{t("‘과수원 제거’를 입력하세요.").replace("과수원 제거", removalWord)}
            <input autoFocus value={typed} disabled={busy} onChange={event => setTyped(event.target.value)} />
          </label>
          <div className="orchard-remove-actions">
            <button type="button" disabled={busy} onClick={() => setStep(0)}>{t("취소")}</button>
            <button type="button" className="danger" disabled={busy || pack?.busy || typed !== removalWord} onClick={() => void remove()}>{t("과수원 제거")}</button>
          </div>
        </>}
      </div>
    </Modal>}
  </>;
}
