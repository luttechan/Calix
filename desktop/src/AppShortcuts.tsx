import { useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import memoria from "../../asset/icons/memoria.svg";
import { rpc } from "./bridge";
import { enterCompanion } from "./companion/host";
import { entryPaint } from "./entryLoading";
import { t } from "./i18n";
import interpreter from "../../asset/icons/interpreter.svg";
import scholar from "../../asset/icons/scholar.svg";
import companion from "../../asset/icons/companion.svg";
import "./app-shortcuts.css";

type LauncherProps = {
  scope: string;
  canLaunch: () => boolean;
  openScholar: () => void;
  report: (message: string, error: boolean) => void;
};

const tools = [
  ["Interpreter", interpreter],
  ["Scholar", scholar],
  ["Memoria", memoria],
  ["Companion", companion],
] as const;

export function AppShortcuts({ scope, canLaunch, openScholar, report }: LauncherProps) {
  const inFlight = useRef(false);
  const bar = useRef<HTMLDivElement>(null);
  const [waiting, setWaiting] = useState<string | null>(null);

  async function launch(name: (typeof tools)[number][0]) {
    if (inFlight.current || !canLaunch()) return;
    inFlight.current = true;
    setWaiting(name);
    try {
      await entryPaint();
      if (!bar.current || !canLaunch()) return;
      if (name === "Scholar") return openScholar();
      if (name === "Companion") return enterCompanion("home");
      if (name === "Memoria") {
        if (!isTauri()) throw new Error("Calix Memoria는 Windows 앱에서 열 수 있습니다.");
        await invoke("memoria_open");
      } else {
        await rpc("research.interpreter", {context: scope});
      }
    } catch (error) {
      if (bar.current && canLaunch()) report(error instanceof Error ? error.message :
        typeof error === "string" ? error : `Calix ${name}를 열 수 없습니다.`, true);
    } finally {
      inFlight.current = false;
      setWaiting(null);
    }
  }

  return <div ref={bar} className="app-shortcuts" dir="ltr" role="group" aria-label="Calix">
    {tools.map(([name, icon]) => {
      const busy = waiting === name;
      return <span key={name} className="workspace-action-hint" data-label={"Calix " + name}>
        <button type="button" aria-label={"Calix " + name} aria-busy={busy} aria-disabled={!!waiting}
          onClick={() => void launch(name)}>
          <img src={icon} alt="" width={21} height={21} draggable={false}/>
          {busy && <span role="status" className="shortcut-wait" aria-label={t("불러오는 중")} />}
        </button>
      </span>;
    })}
  </div>;
}
