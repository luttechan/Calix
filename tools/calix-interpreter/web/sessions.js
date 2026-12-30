import { trn } from "./language-ui.js";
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
      btn.title = trn("Aurora 타이머로 문서 학습 시작");
      readout.textContent = trn("학습 시작");
    } else {
      const name =
        current.status === "locked"
          ? trn("잠김")
          : current.status === "paused"
            ? trn("일시정지")
            : current.owned
              ? trn("학습")
              : current.mode === "pomodoro"
                ? trn("뽀모도로")
                : trn("개인 학습");
      const action = current.owned ? trn("학습 종료") : trn("연결 해제");
      btn.title = action + (current.owned ? "" : "   " + trn("Aurora 타이머 유지"));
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
      ctx.hint(trn("문서 연동 실패. 학습 시간은 Aurora에서 확인하세요."));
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
            busy: trn("진행 중인 휴식이나 시험을 마치거나 일시정지한 타이머를 재개하세요."),
            locked: trn("Calix와 Windows 잠금을 해제하세요."),
          }[response.status] || trn("Aurora 타이머를 확인하세요."),
        );
      }
      const ended = action === "stop" || response.status === "ended";
      if (link && link.sessionId === response.session)
        link.endSecond = Math.max(link.endSecond, response.elapsed);
      if (ended) {
        current = null;
        await saveLink(true);
        link = null;
        if (!closing) ctx.hint(trn("문서 학습 종료"));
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
              ? trn("문서 학습 시작")
              : trn("Aurora 타이머 연동 완료"),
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
      if (!closing) ctx.hint(reason(e, trn("Calix Aurora를 실행한 뒤 다시 시도하세요.")), 4500);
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
      ctx.hint(trn("문서 확인 중"));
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
