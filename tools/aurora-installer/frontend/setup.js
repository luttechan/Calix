const { core, event, window: tauriWindow } = globalThis.__TAURI__;
const panel = document.querySelector(".install");
const title = document.querySelector("#title");
const status = document.querySelector("#status");
const close = document.querySelector("#close");
const progress = document.querySelector(".progress");
const phases = {
  runtime: "실행 환경을 확인하는 중",
  checking: "기존 설치를 확인하는 중",
  installing: "설치 파일을 복사하는 중",
  finishing: "설치를 마무리하는 중",
};

close.addEventListener("click", () => core.invoke("close_setup"));
document.querySelector("footer").addEventListener("mousedown", event => {
  if (event.button === 0) void tauriWindow.getCurrentWindow().startDragging();
});

async function install() {
  let unlisten;
  try {
    unlisten = await event.listen("setup-phase", ({ payload }) => {
      if (phases[payload]) status.textContent = phases[payload];
    });
    await document.fonts.ready;
    await core.invoke("install");
    panel.dataset.result = "success";
    title.textContent = "설치 완료";
    status.textContent = "Calix Aurora를 사용할 수 있습니다.";
    progress.setAttribute("aria-valuenow", "100");
    setTimeout(() => void core.invoke("close_setup"), 1400);
  } catch (error) {
    panel.dataset.result = "error";
    title.textContent = "설치를 완료할 수 없습니다";
    status.textContent = String(error);
  } finally {
    if (unlisten) unlisten();
    panel.setAttribute("aria-busy", "false");
    close.hidden = false;
    close.focus();
  }
}

void install();
