const { core, event, window: tauriWindow } = globalThis.__TAURI__;
const panel = document.querySelector(".install");
const title = document.querySelector("#title");
const status = document.querySelector("#status");
const close = document.querySelector("#close");
const confirm = document.querySelector("#confirm");
const progress = document.querySelector(".progress");
const phases = {
  runtime: "실행 환경을 확인하는 중",
  checking: "기존 설치를 확인하는 중",
  installing: "설치 파일을 복사하는 중",
  finishing: "설치를 마무리하는 중",
  removing: "Calix Aurora를 제거하는 중",
};

close.addEventListener("click", () => core.invoke("close_setup"));
document.querySelector("footer").addEventListener("mousedown", event => {
  if (event.button === 0) void tauriWindow.getCurrentWindow().startDragging();
});

async function perform(removing) {
  let unlisten;
  confirm.hidden = true;
  close.hidden = true;
  progress.hidden = false;
  progress.removeAttribute("aria-valuenow");
  delete panel.dataset.result;
  panel.setAttribute("aria-busy", "true");
  title.textContent = removing ? "Calix Aurora 제거 중" : "Calix Aurora 설치";
  status.textContent = removing ? "제거를 준비하는 중" : "설치를 준비하는 중";
  try {
    unlisten = await event.listen("setup-phase", ({ payload }) => {
      if (phases[payload]) status.textContent = phases[payload];
    });
    await document.fonts.ready;
    await core.invoke("perform_setup");
    panel.dataset.result = "success";
    title.textContent = removing ? "제거 완료" : "설치 완료";
    status.textContent = removing ? "일정, 학습 기록 및 설정은 보관했습니다." : "Calix Aurora를 사용할 수 있습니다.";
    progress.setAttribute("aria-valuenow", "100");
    if (!removing) setTimeout(() => void core.invoke("close_setup"), 1400);
  } catch (error) {
    panel.dataset.result = "error";
    title.textContent = removing ? "제거를 완료할 수 없습니다" : "설치를 완료할 수 없습니다";
    status.textContent = String(error);
    if (removing) {
      confirm.textContent = "다시 시도";
      confirm.hidden = false;
    }
  } finally {
    if (unlisten) unlisten();
    panel.setAttribute("aria-busy", "false");
    close.textContent = "닫기";
    close.hidden = false;
    close.focus();
  }
}

async function start() {
  const removing = await core.invoke("setup_mode") === "remove";
  if (!removing) return perform(false);
  document.title = "Calix Aurora 제거";
  title.textContent = "Calix Aurora를 제거할까요?";
  status.textContent = "일정, 학습 기록 및 설정은 보관됩니다.";
  progress.hidden = true;
  progress.setAttribute("aria-label", "제거 진행");
  panel.dataset.mode = "remove";
  panel.setAttribute("aria-busy", "false");
  close.textContent = "취소";
  close.hidden = false;
  confirm.hidden = false;
  confirm.addEventListener("click", () => void perform(true));
  close.focus();
}

void start();
