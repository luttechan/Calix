const { core, event, window: tauriWindow } = globalThis.__TAURI__;
const panel = document.querySelector(".install");
const title = document.querySelector("#title");
const status = document.querySelector("#status");
const close = document.querySelector("#close");
const confirm = document.querySelector("#confirm");
const progress = document.querySelector(".progress");
const amount = document.querySelector("#amount");
const rights = document.querySelector("#rights");
if (rights) {
  const copy = document.querySelector("#copy-url");
  const address = document.querySelector("#source-url");
  document.querySelector("#show-rights").addEventListener("click", () => {
    copy.textContent = "주소 복사";
    rights.showModal();
  });
  address.addEventListener("focus", () => address.select());
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(address.value);
      copy.textContent = "복사 완료";
    } catch {
      address.focus();
      address.select();
      copy.textContent = "Ctrl+C";
    }
  });
}
let product = "Calix Aurora";
const phases = {
  runtime: "실행 환경 확인 중",
  checking: "기존 설치 확인 중",
  installing: "설치 파일 복사 중",
  finishing: "설치 마무리 중",
  removing: "프로그램 파일 제거 중",
};

close.addEventListener("click", () => core.invoke("close_setup"));
document.querySelector("main").addEventListener("mousedown", event => {
  if (event.button === 0 && !event.target.closest("button")) {
    void tauriWindow.getCurrentWindow().startDragging();
  }
});

function updateCopy(percent) {
  if (!amount) return;
  progress.style.setProperty("--copied", String(percent / 100));
  progress.setAttribute("aria-valuenow", String(percent));
  amount.textContent = percent + "%";
}

function showPhase(payload, removing) {
  if (/^copy:(?:[0-9]{1,2}|100)$/.test(payload) && !removing) {
    status.textContent = phases.installing;
    updateCopy(Number(payload.slice(5)));
  } else if (payload === "finishing" || payload === "complete") {
    status.textContent = removing ? "제거 마무리 중" : phases.finishing;
    if (!removing) updateCopy(100);
  } else if (phases[payload]) {
    status.textContent = phases[payload];
  }
}

function closeAfterSuccess() {
  setTimeout(() => {
    // Don't interrupt someone reading the licence.
    if (!rights?.open) void core.invoke("close_setup");
  }, 1400);
}

async function openInstalled(cleaning = false) {
  if (confirm.disabled) return;
  confirm.disabled = true;
  confirm.hidden = true;
  close.disabled = true;
  status.textContent = cleaning ? "1.x 실행 파일 정리 중" : "Calix 여는 중";
  try {
    const result = await core.invoke("launch_installed");
    if (result === "pending") {
      status.textContent = "1.x 정리 보류. 기존 Calix를 종료한 뒤 다시 시도하세요.";
      confirm.textContent = "정리 재시도";
      confirm.disabled = false;
      confirm.hidden = false;
      confirm.onclick = () => void openInstalled(true);
      if (!rights?.open) confirm.focus();
      return;
    }
    if (result === "unverified") {
      status.textContent = "설치 파일 확인 실패. 1.x 실행 파일은 보존했습니다.";
      return;
    }
    status.textContent = result === "retired"
      ? "1.x 실행 파일과 작업 표시줄 고정을 정리했습니다. 기존 기록은 보관했습니다."
      : "Calix를 열었습니다.";
    closeAfterSuccess();
  } catch (error) {
    // The payload already committed. Retry only the verified app launch.
    status.textContent = String(error);
    confirm.textContent = cleaning ? "정리 재시도" : "다시 열기";
    confirm.disabled = false;
    confirm.hidden = false;
    confirm.onclick = () => void openInstalled(cleaning);
    if (!rights?.open) confirm.focus();
  } finally {
    close.disabled = false;
  }
}

async function perform(removing) {
  let unlisten;
  let launch = false;
  if (confirm.disabled) return;
  confirm.disabled = true;
  confirm.hidden = true;
  close.hidden = true;
  progress.hidden = false;
  progress.removeAttribute("aria-valuenow");
  if (amount) amount.textContent = "";
  delete panel.dataset.result;
  panel.setAttribute("aria-busy", "true");
  title.textContent = document.title;
  status.textContent = removing ? "제거 준비 중" : "설치 준비 중";
  try {
    unlisten = await event.listen("setup-phase", ({ payload }) => showPhase(payload, removing));
    await document.fonts.ready;
    launch = (await core.invoke("perform_setup")) === true && !removing;
    panel.dataset.result = "success";
    title.textContent = removing ? "제거 완료" : "설치 완료";
    status.textContent = removing ? "일정, 학습 기록과 설정은 이 PC에 보관했습니다." : product + " 설치를 마쳤습니다.";
    progress.setAttribute("aria-valuenow", "100");
    if (!launch) closeAfterSuccess();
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
    if (panel.dataset.result !== "success") close.focus();
  }
  if (launch) await openInstalled();
}

async function start() {
  const [mode, name] = await core.invoke("setup_mode");
  const removing = mode === "remove";
  product = name;
  document.title = product + (removing ? " 제거" : " 설치");
  progress.setAttribute("aria-label", removing ? "제거 진행" : "설치 진행");
  if (!removing) return perform(false);
  title.textContent = product + "를 제거할까요?";
  status.textContent = "일정, 학습 기록과 설정은 이 PC에 보관합니다.";
  panel.setAttribute("aria-busy", "false");
  close.textContent = "취소";
  close.hidden = false;
  confirm.hidden = false;
  confirm.addEventListener("click", () => void perform(true));
  close.focus();
}

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !rights?.open && !close.hidden && !close.disabled) close.click();
});
void start().catch(() => {
  panel.setAttribute("aria-busy", "false");
  panel.dataset.result = "error";
  status.textContent = "프로그램을 다시 실행하세요.";
  close.hidden = false;
});
