import { useLayoutEffect, useRef, useState } from "react";
import type { Resident } from "../companion/policy";
import { DialoguePlayer, rememberSound, soundEnabled } from "../companion/dialogueAudio";
import type { Playhead } from "./script";
import { direction } from "./effectScore";

export { soundAt } from "./effectScore";

export function useFoley(cast: Resident, head: Playhead, paused: boolean, interlude: boolean, quiet: boolean) {
  const [player] = useState(() => new DialoguePlayer());
  const [audible, setAudible] = useState(() => !quiet && soundEnabled());
  const previous = useRef<Playhead | null>(null);

  const toggle = () => {
    if (audible) player.silence();
    if (!quiet) rememberSound(!audible);
    setAudible(!audible);
  };
  const action = (name: "again" | "restore") => {
    if (audible && !paused) player.next(name);
  };

  useLayoutEffect(() => {
    if (quiet) setAudible(false);
  }, [quiet]);
  useLayoutEffect(() => () => {
    player.close();
    previous.current = null;
  }, [player]);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = head;
    // Release the banks while the long music track or album is on screen.
    if (interlude || !audible || quiet) { player.close(); return; }
    if (paused) { player.silence(); return; }
    const spot = direction(cast, head);
    if (spot === "alarm") { player.next(spot); return; }
    // Reading backward, restoring a bookmark, switching sound on and
    // unpausing must not replay a shutter, a reply, or a card flip.
    if (!before) return;
    if (head.line > before.line) {
      player.next(spot);
    } else if (head.line < before.line) {
      player.silence();
    } else if (spot === "reveal" && !before.face && before.round === head.round) {
      player.next(spot);
    }
  }, [cast, head, paused, interlude, audible, player, quiet]);

  return { audible, toggle, action, player };
}
