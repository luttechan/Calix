import React from "react";
import { createRoot } from "react-dom/client";
import { mockWindows, mockIPC } from "@tauri-apps/api/mocks";
import ScholarHost from "../../src/ScholarHost";
import { setLanguage } from "../../src/i18n";

Object.assign(window, { isTauri: true });
mockWindows("main");
mockIPC((command, payload) => {
  switch (command) {
    case "read_scholar":
      return {
        data: sessionStorage.getItem("test.data"),
        revision: sessionStorage.getItem("test.revision") ?? "0",
      };
    case "save_scholar": {
      const { data, revision } = payload as { data: string; revision: string };
      if (revision !== (sessionStorage.getItem("test.revision") ?? "0")) throw Error("revision mismatch");
      const next = String(Number(revision) + 1);
      sessionStorage.setItem("test.data", data);
      sessionStorage.setItem("test.revision", next);
      return next;
    }
    case "plugin:window|is_maximized":
      return false;
    default:
      throw Error(command);
  }
});
setLanguage(new URLSearchParams(location.search).get("lang") ?? "ko");
createRoot(document.querySelector("#root")!).render(<ScholarHost closeDesk={() => {}} />);
