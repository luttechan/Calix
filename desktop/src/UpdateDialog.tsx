import { t, useLanguage } from "./i18n";
import { useEffect, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpRight,
  Check,
  LoaderCircle,
  RefreshCw,
  X,
} from "lucide-react";
import { Modal, useCalix } from "./App";
import { rpc } from "./bridge";
import { watchUpdates, type UpdateState as State, type CompanionUpdate } from "./updateFeed";
import { useHost } from "./companion/host";
import companionLogo from "../../asset/icons/companion.svg";
import "./companion-update.css";

export function UpdateStatus({ onInstall, onError, onOpen }: { onInstall: () => void; onError: (message: string) => void; onOpen: () => void }) {
  useLanguage();
  const [state, setState] = useState<State | null>(null);
  const [working, setWorking] = useState(false);
  useEffect(() => watchUpdates(setState), []);
  async function request(method: string, params?: Record<string, unknown>) {
    setWorking(true);
    try { await rpc(method, params); }
    catch (error) { onError(t(error instanceof Error ? error.message : String(error))); }
    finally { setWorking(false); }
  }
  if (!state) return null;
  const pack = state.companion?.phase === "available" ? state.companion : null;
  const aurora = ["available", "downloading", "ready", "manual"].includes(state.phase) ||
    (state.phase === "error" && !!state.latest);
  if (!aurora && !pack) return null;
  if (pack && (!aurora || state.phase === "available" || state.phase === "manual")) {
    return <div className="status-update">
      <button type="button" onClick={onOpen}>
        <ArrowDownToLine size={13}/>{aurora ? "Aurora · Companion" : "Companion"} {t("업데이트")}
        {!aurora && <bdi>{pack.latest}</bdi>}
      </button>
    </div>;
  }
  const version = state.latest?.replace(/^v/, "");
  return <div className="status-update">
    {state.phase === "downloading" ? <>
      <span>{t("다운로드 중")}</span>
      <progress aria-label={t("업데이트 다운로드")} max={100} value={state.progress ?? 0} />
      <span className="status-update-percent">{state.progress ?? 0}%</span>
      <button className="quiet" disabled={working} aria-label={t("다운로드 취소")} title={t("다운로드 취소")}
        onClick={() => void request("update.cancel")}><X size={13} /></button>
    </> : <>
      <span title={version}>{t(state.message || "업데이트")}{version && ` · ${version}`}</span>
      {state.phase === "available" && <button disabled={working} onClick={() => void request("update.download")}>
        <ArrowDownToLine size={13} />{t("다운로드")}
      </button>}
      {state.phase === "ready" && <button onClick={onInstall}>{t("설치하고 종료")}</button>}
      {state.phase === "manual" && <button disabled={working} onClick={() => void request("app.open", { page: "releases" })}>{t("릴리즈")}</button>}
      {state.phase === "error" && <button disabled={working} onClick={() => void request("update.download")}>{t("다시 시도")}</button>}
    </>}
    {pack && <button type="button" aria-label={t("Companion 업데이트")} title={t("Companion 업데이트")} onClick={onOpen}>
      <img src={companionLogo} alt="" width={15} height={15}/>
    </button>}
  </div>;
}

function CompanionRelease({ release }: { release: CompanionUpdate }) {
  const { install, busy, progress, ready } = useHost();
  const phase = progress?.phase;
  const running = phase === "checking" || phase === "installing" || phase === "downloading";
  const failed = phase === "network" || phase === "invalid" || phase === "failed";
  const summary = phase === "checking" ? "설치 파일 확인 중" : phase === "installing" ? "설치 중" :
    phase === "downloading" ? "다운로드 중" : phase === "network" ? "다운로드 실패" :
    phase === "invalid" ? "설치 파일 확인 필요" : phase === "failed" ? "설치 실패" :
    release.phase === "error" ? "업데이트 서버에 연결하지 못했습니다." :
    release.phase === "checking" ? "업데이트 확인 중" :
    release.phase === "current" ? "최신 버전 사용 중" : "업데이트 가능";
  const available = release.phase === "available";
  return <section className="companion-release" aria-label="Calix Companion">
    <img src={companionLogo} alt="" width={38} height={38}/>
    <div><strong>Calix Companion</strong>
      <div className="muted" role="status">
        <bdi dir="ltr">{release.current}{available && release.latest && " → " + release.latest}</bdi>
        <span>{t(summary)}</span>
      </div>
    </div>
    {running || release.phase === "checking" ? <LoaderCircle className="spin" size={18}/> :
      available ? <button type="button" onClick={install} disabled={busy || !ready}>
        <ArrowDownToLine size={15}/>{t(failed ? "다시 시도" : "업데이트")}
      </button> : release.phase === "error" ? <button type="button"
        onClick={() => void rpc("update.companion.check").catch(() => {})}>
        <RefreshCw size={14}/>{t("다시 확인")}
      </button> : <Check size={18}/>}
    {running && <progress aria-label={t(summary)} max={progress?.total || 1}
      value={phase === "downloading" && progress?.total ? progress.received : undefined}/>}
  </section>;
}

export function UpdateDialog({
  onClose,
  onInstall,
}: {
  onClose: () => void;
  onInstall: () => void;
}) {
  useLanguage();
  const { busy: packBusy, progress: packProgress } = useHost();
  const { notify, data, soundError } = useCalix(),
    [state, setState] = useState<State>({
      phase: "checking",
      current: data.version,
      message: "업데이트 확인 중",
    });
  const updateError = state.phase === "error" ? state.message : "";
  useEffect(() => {
    if (updateError) soundError();
  }, [updateError, soundError]);
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => watchUpdates(setState, error => {
    setState({phase: "error", current: data.version, message: error.message});
  }), [data.version]);
  async function submit(operation: "update.check" | "update.download") {
    if (submitting) return;
    setSubmitting(true);
    try {
      await rpc(operation);
      if (operation === "update.download") onClose();
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), true);
    } finally {
      setSubmitting(false);
    }
  }
  const working = state.phase === "checking" || state.phase === "downloading";
  return (
    <Modal title={t("업데이트")} onClose={onClose}>
      <div className="update-summary">
        <div className={`update-symbol ${working ? "working" : ""}`}>
          {working ? (
            <LoaderCircle size={28} className="spin" />
          ) : state.phase === "current" ? (
            <Check size={28} />
          ) : (
            <ArrowDownToLine size={28} />
          )}
        </div>
        <p className="eyebrow">Calix Aurora <bdi>{state.current}</bdi></p>
        <h2>{t(state.message ?? "")}</h2>
        {state.latest && (
          <p className="muted">{state.latest.replace(/^v/, "")}</p>
        )}
      </div>
      {state.phase === "downloading" && (
        <div className="update-progress">
          <progress aria-label={t("업데이트 다운로드")} max={100} value={state.progress || 0} />
          <span>{state.progress || 0}%</span>
        </div>
      )}
      {state.companion && <CompanionRelease release={state.companion}/>}
      <div className="dialog-actions">
        <button
          className="quiet"
          onClick={() =>
            void rpc("app.open", { page: "releases" }).catch((error) =>
              notify(error.message, true),
            )
          }
        >{t("릴리즈")}{" "}<ArrowUpRight size={15} />
        </button>
        <span />
        {state.phase === "downloading" && (
          <button onClick={onClose}>{t("백그라운드에서 계속")}</button>
        )}
        {!working && state.phase !== "ready" && (
          <button
            disabled={submitting || (packBusy && !!packProgress)}
            onClick={() => void submit("update.check")}
          >
            <RefreshCw size={15} />{t("다시 확인")}{" "}</button>
        )}
        {state.phase === "available" && (
          <button
            className="primary"
            disabled={submitting}
            onClick={() => void submit("update.download")}
          >
            <ArrowDownToLine size={16} />{t("다운로드")}{" "}</button>
        )}
        {state.phase === "ready" && (
          <button
            className="primary"
            disabled={packBusy && !!packProgress}
            onClick={onInstall}
          >{t("설치하고 종료")}{" "}</button>
        )}
      </div>
    </Modal>
  );
}
