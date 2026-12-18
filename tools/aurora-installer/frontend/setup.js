const { core, event, window: tauriWindow } = globalThis.__TAURI__;
const panel = document.querySelector(".install");
const title = document.querySelector("#title");
const status = document.querySelector("#status");
const close = document.querySelector("#close");
const confirm = document.querySelector("#confirm");
const progress = document.querySelector(".progress");
const phases = {
  runtime: "실행 환경 확인 중",
  checking: "기존 설치 확인 중",
  installing: "설치 파일 복사 중",
  finishing: "설치 마무리 중",
  removing: "프로그램 파일 제거 중",
};

close.addEventListener("click", () => core.invoke("close_setup"));
document.querySelector("footer").addEventListener("mousedown", event => {
  if (event.button === 0) void tauriWindow.getCurrentWindow().startDragging();
});

async function perform(removing) {
  let unlisten;
  if (confirm.disabled) return;
  confirm.disabled = true;
  confirm.hidden = true;
  close.hidden = true;
  progress.hidden = false;
  progress.removeAttribute("aria-valuenow");
  delete panel.dataset.result;
  panel.setAttribute("aria-busy", "true");
  title.textContent = removing ? "Calix Aurora 제거" : "Calix Aurora 설치";
  status.textContent = removing ? "제거 준비 중" : "설치 준비 중";
  try {
    unlisten = await event.listen("setup-phase", ({ payload }) => {
      if (payload === "complete") status.textContent = removing ? "제거 마무리 중" : "설치 마무리 중";
      else if (phases[payload]) status.textContent = phases[payload];
    });
    await document.fonts.ready;
    await core.invoke("perform_setup");
    panel.dataset.result = "success";
    title.textContent = removing ? "제거 완료" : "설치 완료";
    status.textContent = removing ? "일정, 학습 기록과 설정은 이 PC에 남아 있습니다." : "Windows 시작 메뉴에서 Calix Aurora를 실행하세요.";
    progress.setAttribute("aria-valuenow", "100");
    setTimeout(() => void core.invoke("close_setup"), 1400);
  } catch (error) {
    panel.dataset.result = "error";
    title.textContent = removing ? "제거 실패" : "설치 실패";
    status.textContent = String(error);
    if (removing) {
      confirm.textContent = "다시 시도";
      confirm.hidden = false;
    }
  } finally {
    if (unlisten) unlisten();
    confirm.disabled = false;
    panel.setAttribute("aria-busy", "false");
    close.textContent = "닫기";
    close.hidden = false;
    close.focus();
  }
}

async function start() {
  const removing = await core.invoke("setup_mode") === "remove";
  document.title = removing ? "Calix Aurora 제거" : "Calix Aurora 설치";
  progress.setAttribute("aria-label", removing ? "제거 진행" : "설치 진행");
  if (!removing) return perform(false);
  title.textContent = "Calix Aurora를 제거할까요?";
  status.textContent = "일정, 학습 기록과 설정은 이 PC에 남습니다.";
  panel.setAttribute("aria-busy", "false");
  close.textContent = "취소";
  close.hidden = false;
  confirm.hidden = false;
  confirm.addEventListener("click", () => void perform(true));
  close.focus();
}

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !close.hidden) close.click();
});
void start().catch(() => {
  panel.setAttribute("aria-busy", "false");
  panel.dataset.result = "error";
  status.textContent = "프로그램을 다시 실행해 주세요.";
  close.hidden = false;
});
