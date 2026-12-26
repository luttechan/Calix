import frames from "./frameIndex.json";
import sheet from "./assets/orchard-home-items-frames.png";

export function RoomFrame({ kind, mini = false }: { kind: string; mini?: boolean }) {
  const index = frames.indexOf(kind);
  if (index < 0) return null;
  return <span aria-hidden="true" className={mini ? "printed-frame sample" : "printed-frame"}
    style={{ backgroundImage: 'url("' + sheet + '")', backgroundSize: "300% 500%",
      backgroundPosition: (index % 3) * 50 + "% " + Math.floor(index / 3) * 25 + "%" }} />;
}
