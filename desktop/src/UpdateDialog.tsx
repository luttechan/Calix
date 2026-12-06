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
import { rpc, subscribe } from "./bridge";
import { isTauri } from "@tauri-apps/api/core";
type State = {
  phase:
    | "idle"
    | "checking"
    | "current"
    | "available"
    | "downloading"
    | "ready"
    | "error"
    | "manual";
  current: string;
  latest?: string;
  message?: string;
  progress?: number;
};
export function UpdateStatus({ onInstall, onError }: { onInstall: () => void; onError: (message: string) => void }) {
  useLanguage();
  const [state, setState] = useState<State | null>(null);
  const [working, setWorking] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = () => void rpc<State>("update.state").then(value => {
      if (active && value?.phase) setState(value);
    }).catch(() => {});
    const unsubscribe = subscribe(message => {
      if (message.event === "update-state") setState(message as unknown as State);
    });
    refresh();
    const poll = isTauri() ? null : window.setInterval(refresh, 500);
    return () => {
      active = false;
      unsubscribe();
      if (poll !== null) window.clearInterval(poll);
    };
  }, []);
  async function request(method: string, params?: Record<string, unknown>) {
    setWorking(true);
    try { await rpc(method, params); }
    catch (error) { onError(t(error instanceof Error ? error.message : String(error))); }
    finally { setWorking(false); }
  }
  if (!state || !["available", "downloading", "ready", "manual", "error"].includes(state.phase)) return null;
  if (state.phase === "error" && !state.latest) return null;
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
  </div>;
}
export function UpdateDialog({
  onClose,
  onInstall,
}: {
  onClose: () => void;
  onInstall: () => void;
}) {
  useLanguage();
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
  useEffect(() => {
    let active = true;
    const unsubscribe = subscribe((message) => {
      if (active && message.event === "update-state")
        setState(message as unknown as State);
    });
    const poll = !isTauri()
      ? setInterval(() => {
          void rpc<State>("update.state")
            .then((value) => {
              if (active) setState(value);
            })
            .catch(() => {});
        }, 300)
      : null;
    void rpc<State>("update.state")
      .then((value) => {
        if (!active) return;
        if (
          ["ready", "available", "manual", "checking", "downloading"].includes(
            value.phase,
          )
        )
          setState(value);
        else return rpc("update.check");
      })
      .catch((error) => {
        if (active)
          setState({
            phase: "error",
            current: data.version,
            message: error.message,
          });
      });
    return () => {
      active = false;
      if (poll) clearInterval(poll);
      unsubscribe();
    };
  }, []);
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
        <p className="eyebrow">Calix {state.current}</p>
        <h2>{t(state.message ?? "")}</h2>
        {state.latest && (
          <p className="muted">{state.latest.replace(/^v/, "")}</p>
        )}
      </div>
      {state.phase === "downloading" && (
        <div className="update-progress">
          <progress max={100} value={state.progress || 0} />
          <span>{state.progress || 0}%</span>
        </div>
      )}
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
            onClick={() =>
              void rpc("update.check").catch((error) => notify(error.message, true))
            }
          >
            <RefreshCw size={15} />{t("다시 확인")}{" "}</button>
        )}
        {state.phase === "available" && (
          <button
            className="primary"
            onClick={() => void rpc("update.download").then(onClose).catch(error => notify(error.message, true))}
          >
            <ArrowDownToLine size={16} />{t("다운로드")}{" "}</button>
        )}
        {state.phase === "ready" && (
          <button
            className="primary"
            onClick={onInstall}
          >{t("설치하고 종료")}{" "}</button>
        )}
      </div>
    </Modal>
  );
}
