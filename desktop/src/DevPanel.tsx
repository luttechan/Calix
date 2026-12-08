import { t, useLanguage } from "./i18n";
import { useEffect, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { ArrowUpRight, FlaskConical, Terminal, TriangleAlert } from "lucide-react";
import { Modal, useCalix } from "./App";
import { rpc } from "./bridge";
import { DeveloperLab } from "./DeveloperLab";
import { FocusAdmin } from "./FocusAdmin";

type Metrics = { rss_mb: number; uptime_seconds: number };
export function DevPanel({ active }: { active: boolean }) {
  useLanguage();
  const { data, mutate } = useCalix();
  const [monitoring, setMonitoring] = useState(false);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [report, setReport] = useState<object | null>(null);
  const [force, setForce] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [fps, setFps] = useState(0);
  const [enableWarning, setEnableWarning] = useState(false);
  const [operation, setOperation] = useState<string | null>(null);
  const [maintenance, setMaintenance] = useState(false);
  const unlocked = Boolean(data.preferences.developer_mode);
  const betaEnabled = Boolean(data.preferences.beta_updates);
  const [developerMode, setDeveloperMode] = useState(
    Boolean(data.preferences.developer_mode),
  );
  useEffect(
    () => setDeveloperMode(Boolean(data.preferences.developer_mode)),
    [data.preferences.developer_mode],
  );
  useEffect(() => {
    if (!active || !unlocked) {
      setMonitoring(false);
      setReport(null);
      setForce(false);
      setOperation(null);
      setEnableWarning(false);
    }
  }, [active, unlocked]);
  useEffect(() => {
    if (!active || !unlocked || !monitoring) return;
    let cancelled = false,
      timer: ReturnType<typeof setTimeout>,
      frame = 0;
    let start = performance.now(),
      frames = 0;
    const tick = (now: number) => {
      frames++;
      if (now - start >= 1000) {
        setFps(Math.round((frames * 1000) / (now - start)));
        frames = 0;
        start = now;
      }
      frame = requestAnimationFrame(tick);
    };
    const poll = async () => {
      try {
        const value = await rpc<Metrics>("diagnostics.metrics");
        if (!cancelled) setMetrics(value);
      } catch {
        if (!cancelled) setMessage("성능 정보를 가져오지 못했습니다.");
      }
      if (!cancelled) timer = setTimeout(poll, 2000);
    };
    frame = requestAnimationFrame(tick);
    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [active, unlocked, monitoring]);
  useEffect(() => {
    if (!active || !unlocked) return;
    let cancelled = false,
      timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const state = await rpc<{
          phase: string;
          report?: object;
          message?: string;
        }>("developer.maintenance.state");
        if (cancelled) return;
        setMaintenance(state.phase === "working");
        if (state.phase === "working") timer = setTimeout(poll, 400);
        else if (state.phase === "complete" && state.report && maintenance) {
          setReport(state.report);
          setMessage("데이터베이스 정리가 완료되었습니다. 결과를 확인하세요.");
        } else if (state.phase === "error")
          setMessage(state.message || t("데이터베이스 정리에 실패했습니다."));
      } catch {
        if (!cancelled) setMaintenance(false);
      }
    };
    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, unlocked, maintenance]);
  const applyMode = async (value: boolean) => {
    setPending(true);
    setMessage("");
    try {
      await mutate("preferences.save", {
        developer_mode: value,
        developer_acknowledged: value,
      });
      setDeveloperMode(value);
      setEnableWarning(false);
    } catch {
      setMessage("개발자 모드를 변경하지 못했습니다.");
    } finally {
      setPending(false);
    }
  };
  const run = async (action: () => Promise<void>) => {
    if (pending || maintenance || !unlocked) return;
    setPending(true);
    setMessage("");
    try {
      await action();
    } catch {
      setMessage("작업에 실패했습니다. Calix Console에서 자세한 정보를 확인하세요.");
    } finally {
      setPending(false);
    }
  };
  const tools = [
    [
      "Calix Console",
      "실행 기록, 오류, 동기화 로그를 별도 창에서 봅니다.",
      () => window.dispatchEvent(new Event("calix:developer-console")),
    ],
    [
      "WebView DevTools",
      "화면, 네트워크, JavaScript 콘솔을 검사합니다.",
      () =>
        void run(async () => {
          if (!isTauri()) {
            setMessage("Windows 앱에서 이용할 수 있습니다.");
            return;
          }
          await invoke("developer_devtools");
        }),
    ],
    [
      "동기화 진단",
      "네트워크 요청 없이 기기의 동기화 상태를 확인합니다.",
      () =>
        void run(async () =>
          setReport(await rpc<object>("diagnostics.snapshot")),
        ),
    ],
    [
      "동기화 다시 시작",
      "진행 중인 동기화를 중단하고 다시 시작합니다.",
      () => setForce(true),
    ],
    [
      "성능 모니터",
      "엔진 메모리와 화면 프레임률을 측정합니다.",
      () => setMonitoring((value) => !value),
    ],
    [
      "진단 정보 내보내기",
      "실행 상태와 로그를 저장합니다. 로그인 정보는 제외합니다.",
      () =>
        void run(async () => {
          const result = await rpc<object>("diagnostics.snapshot");
          if (!isTauri()) {
            setMessage("Windows 앱에서 이용할 수 있습니다.");
            return;
          }
          const saved = await invoke<boolean>("developer_export", {
            report: result,
          });
          if (saved) setMessage("진단 정보를 내보냈습니다.");
        }),
    ],
    [
      "데이터베이스 검사",
      "SQLite의 무결성과 데이터 참조를 검사합니다.",
      () => setOperation("integrity"),
    ],
    [
      "동기화 캐시 초기화",
      "동기화 캐시를 비우고 다음 동기화에서 과목을 다시 확인합니다.",
      () => setOperation("clear_sync_cache"),
    ],
    [
      "데이터베이스 최적화",
      "복구용 사본을 저장한 뒤 SQLite 쿼리 계획을 갱신합니다.",
      () => setOperation("optimize"),
    ],
  ] as const;
  return (
    <section className="dev-panel">
      <section className="glass settings-panel dev-access">
        <div className="settings-heading dev-heading">
          <Terminal aria-hidden="true" />
          <h2>{t("개발자 모드")}</h2>
          <button
            type="button"
            role="switch"
            aria-checked={developerMode}
            aria-label={t("개발자 모드")}
            className={`switch${developerMode ? " on" : ""}`}
            disabled={pending || maintenance}
            onClick={() => {
              if (developerMode) void applyMode(false);
              else setEnableWarning(true);
            }}
          ><i aria-hidden="true" /></button>
        </div>
        <p className="dev-warning dev-access-warning">
          <TriangleAlert size={17} aria-hidden="true" />
          <span>{t("개발자 도구 사용 중 데이터가 손실되거나 Calix를 사용할 수 없게 될 수 있습니다.")}</span>
        </p>
      </section>
      {unlocked && (
        <section className="glass settings-panel dev-access">
          <div className="settings-heading dev-heading dev-beta-heading">
            <FlaskConical aria-hidden="true" />
            <div>
              <h2>{t("베타 업데이트")}</h2>
              <p>{t("업데이트를 확인할 때 베타 버전도 포함합니다.")}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={betaEnabled}
              aria-label={t("베타 업데이트")}
              className={`switch${betaEnabled ? " on" : ""}`}
              disabled={pending || maintenance}
              onClick={() => void run(async () => {
                await mutate("preferences.save", { beta_updates: !betaEnabled });
              })}
            ><i aria-hidden="true" /></button>
          </div>
        </section>
      )}
      {unlocked && (
        <div className="dev-tools">
          {tools.map(([name, description, action]) => (
            <button
              key={name}
              disabled={pending || maintenance}
              onClick={action}
              aria-pressed={
                name === "성능 모니터" ? monitoring : undefined
              }
            >
              <strong>
                {t(name)}
                {name === "성능 모니터" && monitoring ? ` (${t("실행 중")})` : ""}
              </strong>
              <span>{t(description)}</span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      {unlocked && maintenance && (
        <p role="status">{t("데이터베이스를 정리하는 중입니다.")}</p>
      )}
      {unlocked && monitoring && (
        <output className="dev-metrics">
          <span>
            {t("엔진 메모리")}{" "}
            <b>{metrics ? `${metrics.rss_mb.toFixed(1)} MB` : t("측정 중")}</b>
          </span>
          <span>
            {t("화면 프레임률")} <b>{fps} FPS</b>
          </span>
          <span>
            {t("엔진 가동 시간")}{" "}
            <b>{metrics ? `${Math.floor(metrics.uptime_seconds)} s` : "—"}</b>
          </span>
        </output>
      )}
      {message && <p role="status">{t(message)}</p>}
      {unlocked && active && <div className="developer-sections">
        <FocusAdmin />
        <DeveloperLab />
      </div>}
      {unlocked && report && active && (
        <Modal
          title={"action" in report ? t("정리 결과") : t("동기화 진단")}
          closeLabel={t("닫기")}
          wide
          onClose={() => setReport(null)}
        >
          <pre className="dev-report">{JSON.stringify(report, null, 2)}</pre>
        </Modal>
      )}
      {unlocked && force && active && (
        <Modal
          title={t("동기화를 다시 시작할까요?")}
          closeLabel={t("닫기")}
          onClose={() => setForce(false)}
        >
          <p>
            {t("진행 중인 동기화를 중단하고 새로 시작합니다.")}
          </p>
          <div className="dialog-actions">
            <span />
            <button onClick={() => setForce(false)}>{t("취소")}</button>
            <button
              className="primary"
              disabled={pending}
              onClick={() =>
                void run(async () => {
                  await rpc("sync.force");
                  setForce(false);
                  setMessage("동기화 재시작을 요청했습니다.");
                })
              }
            >
              {t("동기화 다시 시작")}
            </button>
          </div>
        </Modal>
      )}
      {enableWarning && active && (
        <Modal
          title={t("개발자 모드를 켤까요?")}
          closeLabel={t("닫기")}
          onClose={() => setEnableWarning(false)}
        >
          <p>
            {t("개발자 도구 사용 중 데이터가 손실되거나 Calix를 사용할 수 없게 될 수 있습니다.")}
          </p>
          <p className="muted">Enable only if you understand these risks.</p>
          <div className="dialog-actions">
            <span />
            <button disabled={pending} onClick={() => setEnableWarning(false)}>
              {t("취소")}
            </button>
            <button
              className="primary"
              disabled={pending}
              onClick={() => void applyMode(true)}
            >
              {t("개발자 모드 켜기")}
            </button>
          </div>
        </Modal>
      )}
      {unlocked && operation && active && (
        <Modal
          title={t("데이터베이스를 정리할까요?")}
          closeLabel={t("닫기")}
          onClose={() => setOperation(null)}
        >
          <p>
            {operation === "integrity"
              ? t("사용 중인 학습 데이터베이스를 읽기 전용으로 검사합니다.")
              : operation === "clear_sync_cache"
                ? t("동기화 캐시를 초기화하면 다음 동기화에서 과목을 다시 확인합니다.")
                : t("사용 중인 데이터베이스의 SQLite 쿼리 계획을 갱신합니다.")}
          </p>
          {operation !== "integrity" && (
            <p className="dev-warning">
              {t("복구용 사본을 저장한 뒤 내부 데이터가 변경됩니다. 작업을 중단하지 마세요.")}
            </p>
          )}
          <div className="dialog-actions">
            <span />
            <button disabled={pending} onClick={() => setOperation(null)}>
              {t("취소")}
            </button>
            <button
              className="primary"
              disabled={pending}
              onClick={() =>
                void run(async () => {
                  await rpc("developer.maintenance.start", {
                    action: operation,
                    confirmed: true,
                  });
                  setReport(null);
                  setOperation(null);
                  setMaintenance(true);
                })
              }
            >
              {t("정리 실행")}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
