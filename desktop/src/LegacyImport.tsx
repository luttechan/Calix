import { finishStartup } from "./startup";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, FolderOpen, RotateCcw } from "lucide-react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCalix } from "./App";
import { CredentialPrompt } from "./Security";
import { rpc, stopEngine } from "./bridge";
import { t, useLanguage } from "./i18n";
import type { Snapshot } from "./types";
import { legacyLabel } from "./legacyLabel";
import { dragWindow } from "./windowDrag";
import { motionReduced } from "./motion";
import "./legacy-import.css";

type Info = NonNullable<Snapshot["legacyImport"]>;
type Step = {
  state: "idle" | "copying" | "checking" | "sealing" | "verified" | "error" | "restart";
  done?: number;
  total?: number;
  transfer?: boolean;
  message?: string;
};

export default function LegacyImport({ info, finish, close, windowBar }: {
  info: Info;
  finish: () => Promise<void>;
  close: () => void;
  windowBar?: ReactNode;
}) {
  useLanguage();
  const { refresh, data } = useCalix();
  const modal = useRef<HTMLDialogElement>(null);
  const current = useRef(true);
  const pending = useRef(false);
  const [step, setStep] = useState<Step>({ state: "idle" });
  const [busy, setBusy] = useState(false);
  const [entering, setEntering] = useState(false);
  const [message, setMessage] = useState("");
  const [switchPrompt, setSwitchPrompt] = useState(false);
  const lastTop = useRef<number | null>(null);
  const switching = info.mode === "copy" || info.mode === "local";
  const warning = info.offer && info.cleanupPending;
  const recoveryView = info.recovery && switching && !warning && !switchPrompt;
  const transfer = !switching && info.transferable === true;
  const unavailable = info.error && !switching;
  const opening = step.state === "restart";
  const progress = ["copying", "checking", "sealing", "verified"].includes(step.state);
  const pin = info.credential === "pin4" || info.credential === "pin6";
  const action = transfer ? "이관 시작" : "기존 기록 가져오기";

  useLayoutEffect(() => {
    current.current = true;
    const dialog = modal.current!;
    const show = () => {
      if (!dialog.open) dialog.showModal();
      // The first Enter key must not authorize removal of a previous profile.
      dialog.focus({ preventScroll: true });
    };
    if (document.getElementById("root")?.inert) {
      document.addEventListener("calix:startup-interactive", show, { once: true });
      void finishStartup();
    } else show();
    return () => {
      current.current = false;
      document.removeEventListener("calix:startup-interactive", show);
      dialog.close();
    };
  }, []);

  async function perform(task: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      await task();
    } catch (error) {
      if (!current.current) return;
      setStep(value => value.state === "restart" ? value : { state: "error" });
      const detail = error instanceof Error ? error.message : String(error);
      setMessage(pin && detail === "1.x 앱 잠금 비밀번호를 확인하세요."
        ? "1.x 앱 잠금 PIN을 확인하세요." : detail);
    } finally {
      pending.current = false;
      if (current.current) setBusy(false);
    }
  }

  function dismiss(choice: "later" | "fresh" = "later") {
    if (pending.current || opening) return;
    if (switchPrompt) {
      setSwitchPrompt(false);
      setMessage("");
      return;
    }
    if (entering) {
      setEntering(false);
      setMessage("");
      return;
    }
    void perform(async () => {
      if (info.offer || !switching) await rpc("legacy." + choice);
      if (info.offer) await refresh();
      close();
    });
  }

  async function restart() {
    if (isTauri()) {
      await stopEngine(false);
      await invoke("restart_app");
    } else {
      window.location.reload();
    }
  }

  async function activate() {
    await finish();
    if (!current.current) return;
    const result = await rpc<Step>("legacy.switch", { confirm: true, transfer });
    if (result.state !== "restart") throw new Error(t("가져오기에 실패했습니다."));
    setStep({ state: "restart" });
    setEntering(false);
    // Let the final state paint while the native engine drains its requests.
    await new Promise(resolve => window.setTimeout(resolve, 480));
    await restart();
  }

  async function copy(password = "") {
    setStep({ state: "copying" });
    let value = await rpc<Step>("legacy.begin", { password, transfer });
    while (current.current && ["copying", "checking", "sealing"].includes(value.state)) {
      setStep(value);
      await new Promise(resolve => window.setTimeout(resolve, 160));
      if (!current.current) return;
      value = await rpc<Step>("legacy.poll");
    }
    if (!current.current) return;
    if (value.state !== "verified" || (transfer && !value.transfer))
      throw new Error(value.message || t("가져오기에 실패했습니다."));
    setStep(value);
    await activate();
  }

  const heading = opening ? "Calix 재시작" : warning ? "1.x 기록을 일부 정리하지 못했습니다"
    : unavailable ? "이전 기록을 확인할 수 없습니다"
    : step.state === "copying" ? "기록 복사 중"
    : step.state === "checking" ? "2.0에서 기록 확인 중"
    : step.state === "sealing" ? "복구본 대조 중"
    : step.state === "verified" ? transfer ? "1.x 원본 정리 중" : "복사 및 검사 완료"
    : switching ? legacyLabel(info.mode, recoveryView)
    : entering ? "1.x 앱 잠금 해제"
    : transfer ? "1.x 기록을 2.0으로 옮길까요?" : "이 PC에서 Calix 1.x 기록을 찾았습니다";
  const description = opening ? "다시 시작하면 선택한 기록이 열립니다."
    : warning ? "이관은 완료됐습니다. 2.0 기록과 복구본은 모두 안전합니다."
    : unavailable ? "폴더와 잠금 설정을 확인한 뒤 설정에서 다시 시도하세요."
    : recoveryView ? "복구본에는 이관 시점의 1.x 기록이 들어 있습니다."
    : switching ? "두 기록은 따로 보관하며 설정에서 전환할 수 있습니다."
    : entering ? (pin ? "2.0에서도 같은 PIN으로 잠금을 풉니다." : "2.0에서도 같은 비밀번호로 잠금을 풉니다.")
    : transfer ? "2.0에 기록과 복구본 한 벌을 저장합니다. 검증이 끝나면 1.x에서 원본을 삭제하고 Calix를 다시 시작합니다."
    : "학습 기록과 설정을 별도 공간에 복사합니다. 학교와 클라우드에는 다시 로그인해 주세요.";
  const canCount = (step.state === "copying" || step.state === "sealing") && !!step.total;
  const value = canCount ? (step.done ?? 0) / (step.total || 1) : undefined;
  const showCredential = entering && !progress && !opening;

  useLayoutEffect(() => {
    const body = modal.current?.querySelector<HTMLElement>(".legacy-content");
    if (!body || !modal.current?.open) return;
    const before = lastTop.current;
    const top = body.offsetTop;
    lastTop.current = top;
    if (before === null || Math.abs(before - top) <= 1 || motionReduced()
        || document.documentElement.matches("[data-no-motion],[data-performance=low]")) return;
    const shift = body.animate(
      [{ transform: "translateY(" + (before - top) + "px)" }, { transform: "none" }],
      { duration: 340, easing: "cubic-bezier(.18,.82,.25,1)" },
    );
    return () => shift.cancel();
  }, [showCredential, opening, progress, message, switchPrompt]);

  return <dialog ref={modal} className="legacy-transfer" aria-labelledby="legacy-title"
    data-phase={step.state} data-entry={showCredential} tabIndex={-1}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); dismiss(); }}>
    <header className="legacy-bar" onMouseDown={dragWindow}>
      {!opening && !progress && windowBar}
    </header>
    <div className="legacy-content" aria-busy={busy}>
      <div className="legacy-brand" aria-label="Calix">
        <img src="/assets/icons/calix.svg" alt="" width="76" height="76" />
        <span className="calix-wordmark">Calix</span>
      </div>
      <div className="legacy-content-detail">
        <h1 id="legacy-title" aria-live="polite">{t(heading)}</h1>
        {progress ? <div className="legacy-meter">
          <progress className="legacy-progress" aria-label={t("진행률")} max={1} value={value}/>
          <span>{canCount && t("{0} / {1}개 파일", [step.done ?? 0, step.total ?? 0])}</span>
        </div> : <>
          <p className="legacy-description">{t(description)}</p>
          {!warning && info.cleanupPending && <p className="legacy-fine">{t("1.x 기록을 일부 정리하지 못했습니다")}</p>}
          {!unavailable && !switching && !entering && transfer && <>
            <p className="legacy-fine">{info.locked && <>{t("앱 잠금은 그대로 유지됩니다.")} </>}{t("학교와 CalixCloud는 다시 로그인해야 합니다.")}</p>
            {data.preferences.onboarding_complete && <p className="legacy-fine">{t("두 기록은 따로 보관하며 설정에서 전환할 수 있습니다.")}</p>}
          </>}
          {showCredential && <CredentialPrompt label={pin ? "1.x 앱 잠금 PIN" : "1.x 앱 잠금 비밀번호"}
            mode={info.credential || "legacy"} nextLabel={action} pending={busy}
            error={message} onSubmit={password => void perform(() => copy(password))} />}
          {!showCredential && message && <p role="alert" className="legacy-error">{t(opening
            ? "Calix를 다시 시작하지 못했습니다. 이관한 기록은 저장됐습니다." : message)}</p>}
          {opening ? !!message && <div className="legacy-actions">
            <button type="button" disabled={busy} className="legacy-go" onClick={() => void perform(restart)}>
              <RotateCcw size={17}/>{t("다시 시작하여 열기")}
            </button>
          </div> : <>
            <div className="legacy-actions">
              <button type="button" disabled={busy} className="legacy-stay" onClick={() => dismiss()}>
                {t(warning ? "확인" : entering || switchPrompt ? "이전" : info.offer ? "나중에" : recoveryView ? "닫기" : "취소")}
              </button>
              {recoveryView && <button className="legacy-go" type="button" disabled={busy}
                onClick={() => void perform(async () => { await rpc("legacy.recovery"); })}>
                <FolderOpen size={16}/>{t("1.x 복구본 열기")}
              </button>}
              {!entering && !unavailable && !warning && !recoveryView &&
                <button type="button" className="legacy-go" disabled={busy} onClick={() => {
                  if (switching) void perform(activate);
                  else if (info.locked) setEntering(true);
                  else void perform(() => copy());
                }}>{t(switching ? "다시 시작하여 열기" : action)}<ArrowRight size={17}/></button>}
            </div>
            {info.offer && !entering && !switching && <button type="button" disabled={busy}
              className="legacy-alt" onClick={() => dismiss("fresh")}>
              {t(data.preferences.onboarding_complete ? "현재 기록 계속 사용" : "새로 시작")}</button>}
            {recoveryView && <button className="legacy-alt" type="button" disabled={busy}
              onClick={() => { setMessage(""); setSwitchPrompt(true); }}>
              {t(legacyLabel(info.mode))}
            </button>}
            {warning && info.recovery && <button className="legacy-alt" type="button" disabled={busy}
              onClick={() => void perform(async () => { await rpc("legacy.recovery"); })}>
              <FolderOpen size={15}/>{t("1.x 복구본 열기")}
            </button>}
          </>}
        </>}
      </div>
    </div>
  </dialog>;
}
