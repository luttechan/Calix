import { $, invoke, reason } from "./ui.js";
const fmt = (seconds) => {
  const fill = (n) => String(n).padStart(2, "0");
  const h = Math.floor(seconds / 3600);
  return (h ? h + ":" : "") + fill(Math.floor(seconds / 60) % 60) + ":" + fill(seconds % 60);
};
export function sessions(ctx) {
  const btn = $("session-toggle"),
    readout = $("session-title"),
    shelf = ctx.view.shelf;
  let current = null,
    timer,
    link,
    pending,
    closing = false;
  function draw() {
    btn.classList.toggle("linked", !!current);
    if (!current) {
      btn.title = "Aurora 타이머로 문서 학습 시작";
      readout.textContent = "학습 시작";
    } else {
      const name =
        current.status === "locked"
          ? "잠김"
          : current.status === "paused"
            ? "일시정지"
            : current.owned
              ? "학습"
              : current.mode === "pomodoro"
                ? "뽀모도로"
                : "개인 학습";
      const action = current.owned ? "학습 종료" : "연결 해제";
      btn.title = action + (current.owned ? "" : "   Aurora 타이머 유지");
      readout.textContent = name + "  " + fmt(current.elapsed) + "   " + action;
    }
  }
  async function saveLink(final = false) {
    if (!link) return;
    const record = { ...link, closed: final, updatedAt: Date.now() };
    try {
      await shelf.update((data) => {
        const sessions = (Array.isArray(data.sessions) ? data.sessions : []).filter(
          (v) => v.id !== record.id,
        );
        return { ...data, sessions: [record, ...sessions].slice(0, 1000) };
      });
    } catch {
      ctx.hint("문서 연결을 저장하지 못했습니다. 학습 시간은 Aurora에서 확인하세요.");
    }
  }
  async function execute(action) {
    clearTimeout(timer);
    if (action !== "status") btn.disabled = true;
    try {
      const response = await invoke("study_session", { action });
      if (response.status === "locked" && current) {
        current.status = "locked";
        return;
      }
      if (!["running", "paused", "ended"].includes(response.status)) {
        throw Error(
          {
            busy: "진행 중인 휴식이나 시험을 마치거나 일시정지한 타이머를 재개하세요.",
            locked: "Calix와 Windows 잠금을 풀어 주세요.",
          }[response.status] || "Aurora 타이머를 확인하세요.",
        );
      }
      const ended = action === "stop" || response.status === "ended";
      if (link && link.sessionId === response.session)
        link.endSecond = Math.max(link.endSecond, response.elapsed);
      if (ended) {
        current = null;
        await saveLink(true);
        link = null;
        if (!closing) ctx.hint("문서 학습을 마쳤습니다.");
      } else {
        current = response;
        if (!link) {
          link = {
            id: crypto.randomUUID(),
            sessionId: response.session,
            startSecond: response.elapsed,
            endSecond: response.elapsed,
            startedAt: Date.now(),
          };
          await saveLink();
          ctx.hint(
            response.owned
              ? "문서 학습을 시작했습니다."
              : "실행 중인 Aurora 타이머에 연결했습니다.",
          );
        } else if (Date.now() - link.lastWrite > 20000 || !link.lastWrite) {
          link.lastWrite = Date.now();
          await saveLink();
        }
      }
    } catch (e) {
      current = null;
      if (link) await saveLink(true);
      link = null;
      if (!closing) ctx.hint(reason(e, "Calix Aurora를 실행한 뒤 다시 시도하세요."), 4500);
    } finally {
      pending = null;
      draw();
      btn.disabled = false;
      if (current && !closing) timer = setTimeout(() => run("status"), 990);
    }
  }
  async function run(action) {
    if (pending) await pending;
    if (action === "status" && !current) return;
    pending = execute(action);
    return pending;
  }
  btn.onclick = () => {
    if (!shelf.initialized) {
      ctx.hint("문서 확인 중입니다.");
      return;
    }
    if (!closing) void run(current ? "stop" : "start");
  };
  ctx.beforeClose = async () => {
    closing = true;
    clearTimeout(timer);
    if (pending) await pending;
    if (current) await run("stop");
    return true;
  };
  draw();
}
