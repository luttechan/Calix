import { useEffect, useState } from "react";
import { rpc } from "./bridge";
import { readMenu } from "./menuReads";
import { useRewards } from "./Study";
import { ClockHarvest } from "./ClockLandscape";
import { SpacePicture, type Destination } from "./AssistantSpaceMap";
import {
  canEquipScene,
  FocusScenery,
  inventoryScenes,
  readFocusInventory,
} from "./FocusScenery";
import { atlasStyle, transcendenceStages } from "./transcendencePreview";

type Summary = { scenery_days: number; oath?: { rank: number } };
type Place = { active: Destination | null };

// No catalog download or inventory changes from the dashboard. A visit to the
// orchard remounts this view, picking up the field's selected, unlocked region.
export function OrchardVista({ thumbnail = false }: { thumbnail?: boolean }) {
  const reward = useRewards();
  const [selected] = useState(() => readFocusInventory("orchard"));
  const [info, setInfo] = useState<Summary>();
  const [place, setPlace] = useState<Destination | null>();
  useEffect(() => {
    if (thumbnail) return;
    let mounted = true;
    void rpc<Place>("focus.home.background", { catalog: false }).then(
      (value) => {
        if (mounted) setPlace(value?.active ?? null);
      },
      () => {
        if (mounted) setPlace(null);
      },
    );
    if (selected)
      void readMenu<Summary>("focus.achievements").then(
        (value) => {
          if (mounted) setInfo(value);
        },
        () => {},
      );
    return () => {
      mounted = false;
    };
  }, [selected, thumbnail, reward?.tier]);
  const unlocked = inventoryScenes.find(
    (v) =>
      v.id === selected && canEquipScene(v, info?.scenery_days ?? 0, info?.oath?.rank ?? 0),
  );
  const tier = reward?.tier ?? 0;
  const special = transcendenceStages[tier - 20];
  return (
    <div
      className="garden-orchard"
      aria-hidden
      data-garden-place={
        place?.id ?? unlocked?.id ?? (special ? "tier-" + (tier + 1) : "campus")
      }
    >
      {place ? (
        <SpacePicture item={place} />
      ) : !unlocked && special ? (
        <div className="garden-level-art">
          <span style={atlasStyle(special.background)} />
        </div>
      ) : (
        <FocusScenery scene={unlocked?.id} />
      )}
      {!thumbnail && <ClockHarvest />}
    </div>
  );
}
