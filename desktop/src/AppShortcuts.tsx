import { useRef, useState } from "react";
import { rpc } from "./bridge";
import { enterCompanion } from "./companion/host";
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
  ["Companion", companion],
] as const;

export function AppShortcuts({ scope, canLaunch, openScholar, report }: LauncherProps) {
  const inFlight = useRef(false);
  const bar = useRef<HTMLDivElement>(null);
  const [waiting, setWaiting] = useState(false);

  async function launch(name: (typeof tools)[number][0]) {
    if (!canLaunch()) return;
    if (name === "Scholar") return openScholar();
    if (name === "Companion") return enterCompanion("home");
    if (inFlight.current) return;
    inFlight.current = true;
    setWaiting(true);
    try {
      await rpc("research.interpreter", {context: scope});
    } catch (error) {
      if (bar.current && canLaunch()) report(error instanceof Error ? error.message :
        "Calix Interpreter를 열 수 없습니다. 설치 파일을 확인하세요.", true);
    } finally {
      inFlight.current = false;
      setWaiting(false);
    }
  }

  return <div ref={bar} className="app-shortcuts" dir="ltr" role="group" aria-label="Calix">
    {tools.map(([name, icon]) => {
      const busy = name === "Interpreter" && waiting;
      return <span key={name} className="workspace-action-hint" data-label={"Calix " + name}>
        <button type="button" aria-label={"Calix " + name} aria-busy={busy} aria-disabled={busy}
          onClick={() => void launch(name)}>
          <img src={icon} alt="" width={21} height={21} draggable={false}/>
        </button>
      </span>;
    })}
  </div>;
}
