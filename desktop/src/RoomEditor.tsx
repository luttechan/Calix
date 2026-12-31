import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Check,
  ChevronRight,
  Eye,
  Frame,
  House,
  Move,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Undo2,
  X,
} from "lucide-react";
import { Modal } from "./App";
import { t, useLanguage } from "./i18n";
import { ComponentArt } from "./RoomConstruction";
import { roomSlotAt } from "./RoomFixtures";
import { colors } from "./RoomInk";
import { preloadRoom } from "./RoomSheets";
import defaultRoomPreview from "./assets/room-default-preview.png";
import {
  adjustment,
  adjusted,
  buildingParts,
  canReverse,
  kits,
  palettes,
  partName,
  partSlot,
  roomGeometry,
  samePlan,
  setPart,
  slotKind,
  type Building,
  type BuildingSlot,
  type Dimension,
  type Palette,
  type Plan,
  type Remodel,
} from "./roomBlueprint";
import "./room-editor.css";

const groups = [
  { title: "골조", icon: "plan-gable", slots: ["plan", "ceiling", "column", "panel"] },
  { title: "창가", icon: "window-arch", slots: ["window", "curtain"] },
  { title: "붙박이", icon: "bay-books", slots: ["left", "right"] },
  { title: "공간 분리", icon: "screen-folding", slots: ["platform", "screen", "lamp"] },
] as const;
const labels: Record<BuildingSlot, string> = {
  plan: "방 형태",
  ceiling: "천장",
  column: "기둥",
  panel: "벽 하단",
  window: "창문",
  curtain: "커튼",
  left: "왼쪽 벽",
  right: "오른쪽 벽",
  platform: "단차",
  screen: "칸막이",
  lamp: "매달린 등",
};
const stains: Record<Palette, string> = {
  rose: "장밋빛 자작나무",
  walnut: "호두나무",
  eucalyptus: "유칼립투스",
  marine: "바다 유리",
  honey: "꿀단풍",
  lilac: "라일락",
};
const sliders: Partial<Record<BuildingSlot, Dimension[]>> = {
  plan: ["width", "depth", "shift"],
  window: ["wx", "wy", "zoom"],
  lamp: ["lx", "ly"],
  screen: ["sx", "sy"],
};
const dimensions: Record<Dimension, string> = {
  width: "벽 너비",
  depth: "마루 깊이",
  shift: "좌우 균형",
  wx: "좌우",
  wy: "높이",
  zoom: "크기",
  sx: "좌우",
  sy: "앞뒤",
  lx: "좌우",
  ly: "줄 길이",
};
const kitNames = ["리본 다락방", "항구의 서재", "숲속 찻집"];
const zoneFor = (slot: BuildingSlot) => groups.find((group) => group.slots.some((k) => k === slot))!;

export function RenovateButton({ data, open, busy }: { data: Building; open: () => void; busy: boolean }) {
  return (
    <button
      type="button"
      className="rb-entry"
      onClick={open}
      onMouseEnter={preloadRoom}
      onFocus={preloadRoom}
      disabled={busy}
      aria-haspopup="dialog"
      aria-label={t("방 개조")}
    >
      <span className="rb-entry-icon">
        {data.selected ? (
          <ComponentArt id={data.selected.plan} tone={data.selected.palette} kit={data.selected} />
        ) : (
          // The unmodified room always shows the same 232 × 174 rendering of kits[0].
          <span className="rb-motif" style={colors("rose")} aria-hidden="true">
            <img src={defaultRoomPreview} width="232" height="174" alt="" decoding="async" />
          </span>
        )}
      </span>
      <span>
        <strong>{t("방 개조")}</strong>
        <small>{data.selected ? partName(data.selected.plan) : t("기본 방")}</small>
      </span>
      <span>
        {data.owned.length} / {data.total}
      </span>
      <ChevronRight size={16} aria-hidden="true" />
    </button>
  );
}

type History = { past: (Plan | null)[]; current: Plan | null; future: (Plan | null)[]; merge?: string };
function change(state: History, next: Plan | null, merge?: string): History {
  if (samePlan(next, state.current)) return state;
  const past =
    merge !== undefined && state.merge === merge ? state.past : [...state.past.slice(-39), state.current];
  return { past, current: next, future: [], merge };
}
function offsetHandle(p: Plan, slot: BuildingSlot) {
  const g = roomGeometry(p);
  if (slot === "window") return { x: g.x, y: g.cy, dx: g.driftX / 100, dy: g.driftY / 100 };
  if (slot === "screen") return { x: g.screenX, y: g.screenY - 25, dx: 1.48, dy: 1 };
  return { x: g.lampX, y: g.lampY, dx: 1.58, dy: 1 };
}
function Handle({
  plan,
  slot,
  onEdit,
}: {
  plan: Plan;
  slot: BuildingSlot;
  onEdit: (next: Plan, merge: string) => void;
}) {
  const active = useRef<{ x: number; y: number; start: Plan; width: number; key: string } | null>(null);
  if (!["window", "lamp", "screen"].includes(slot) || !plan[slot]) return null;
  const { x, y, dx, dy } = offsetHandle(plan, slot);
  const [horizontal, vertical] = sliders[slot]!;
  const hint = t("{0} 위치 조정", [t(labels[slot])]);
  return (
    <button
      type="button"
      className="rb-handle"
      aria-label={hint}
      title={hint}
      style={{ left: x / 4 + "%", top: y / 3 + "%" }}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        const rect = e.currentTarget.parentElement!.getBoundingClientRect();
        e.currentTarget.setPointerCapture(e.pointerId);
        active.current = {
          x: e.clientX,
          y: e.clientY,
          width: rect.width,
          start: plan,
          key: "drag" + e.timeStamp,
        };
      }}
      onPointerMove={(e) => {
        const drag = active.current;
        if (!drag || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const scale = 400 / drag.width;
        let next = drag.start;
        if (dx > 0)
          next = adjusted(
            next,
            horizontal,
            (drag.start[horizontal] ?? 0) + ((e.clientX - drag.x) * scale) / dx,
          );
        if (dy > 0)
          next = adjusted(
            next,
            vertical,
            (drag.start[vertical] ?? 0) + ((e.clientY - drag.y) * scale) / dy,
          );
        onEdit(next, drag.key);
      }}
      onLostPointerCapture={() => {
        active.current = null;
      }}
      onKeyDown={(e) => {
        const key =
          e.key === "ArrowLeft" || e.key === "ArrowRight"
            ? horizontal
            : e.key === "ArrowUp" || e.key === "ArrowDown"
              ? vertical
              : null;
        if (!key) return;
        e.preventDefault();
        const delta = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
        const distance = key === horizontal ? dx : dy;
        const step = Math.max(e.shiftKey ? 10 : 2, Math.ceil(1 / distance));
        onEdit(adjusted(plan, key, (plan[key] ?? 0) + delta * step), "key" + key);
      }}
    >
      <Move size={17} />
    </button>
  );
}

export function RoomEditor({
  building,
  seed,
  busy,
  close,
  commit,
  render,
  failed,
  assistant,
}: {
  building: Building;
  seed: string;
  busy: boolean;
  close: () => void;
  commit: (request: Remodel) => Promise<boolean>;
  render: (plan: Plan | null) => ReactNode;
  failed: string;
  assistant: string;
}) {
  useLanguage();
  const before = useRef(building.selected).current;
  const starter = kits[assistant === "gana" ? 1 : 0];
  const [slot, setSlot] = useState<BuildingSlot>(seed ? partSlot(seed) : "plan");
  const [session, set] = useState<History>(() => {
    const base = before ?? starter;
    const plan = seed && building.owned.includes(seed) ? setPart(base, partSlot(seed), seed) : base;
    return { current: plan, past: samePlan(before, plan) ? [] : [before], future: [] };
  });
  const [compare, setCompare] = useState(false);
  const [clean, setClean] = useState(false);
  const options = useRef<HTMLDivElement>(null);
  const priorSlot = useRef<BuildingSlot>(slot);
  const { current, past, future } = session;
  const p = current ?? starter;
  const dirty = !samePlan(before, current);
  const group = zoneFor(slot);
  const colorsOf = current?.palette ?? "rose";
  const ids = buildingParts[slotKind(slot)];
  const unlocked = ids.filter((key) => building.owned.includes(key));
  const controls = current?.[slot] ? (sliders[slot] ?? []) : [];
  const preview = compare ? before : current;
  useLayoutEffect(() => {
    if (!options.current) return;
    const panel = options.current;
    const chip = panel.querySelector<HTMLButtonElement>("button[aria-pressed=true]");
    const changed = priorSlot.current !== slot;
    priorSlot.current = slot;
    if (changed) panel.scrollTop = 0;
    if (
      chip &&
      (changed ||
        chip.offsetTop < panel.scrollTop ||
        chip.offsetTop + chip.offsetHeight > panel.scrollTop + panel.clientHeight)
    ) {
      panel.scrollTop = Math.max(0, chip.offsetTop - 5);
    }
  }, [slot, current?.[slot]]);
  useLayoutEffect(() => {
    const dialog = options.current?.closest("dialog");
    if (!dialog || busy) return;
    const shortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey || event.isComposing)
        return;
      const undo = event.code === "KeyZ" && !event.shiftKey;
      const redo = event.code === "KeyY" || (event.code === "KeyZ" && event.shiftKey);
      if (!undo && !redo) return;
      event.preventDefault();
      navigate(undo);
    };
    dialog.addEventListener("keydown", shortcut);
    return () => dialog.removeEventListener("keydown", shortcut);
  });
  function update(next: Plan | null, merge?: string) {
    setCompare(false);
    set((state) => change(state, next, merge));
  }
  function navigate(back: boolean) {
    setCompare(false);
    if (back && past.length)
      set({ past: past.slice(0, -1), current: past[past.length - 1], future: [current, ...future] });
    if (!back && future.length)
      set({ past: [...past, current], current: future[0], future: future.slice(1) });
  }
  function select(key: string) {
    update(setPart(p, slot, key));
  }
  function chooseSlot(s: BuildingSlot) {
    setCompare(false);
    setSlot(s);
  }
  function point(e: MouseEvent<HTMLDivElement>) {
    if (!current || compare || clean || busy || e.currentTarget !== e.target) return;
    const box = e.currentTarget.getBoundingClientRect();
    return roomSlotAt(
      current,
      (400 * (e.clientX - box.left)) / box.width,
      (300 * (e.clientY - box.top)) / box.height,
    );
  }
  function toggleFrame() {
    if (!before?.frame || !current) return;
    const next = { ...current };
    if (next.frame) delete next.frame;
    else next.frame = before.frame;
    update(next);
  }
  function undoAdjustments() {
    let reset = { ...p };
    for (const k of controls) delete reset[k];
    update(reset);
  }
  const header = (
    <div className="rb-history">
      <span className="rb-tally">
        {t("개조 부품")}{" "}
        <b>
          {building.owned.length} / {building.total}
        </b>
      </span>
      <button data-co-cue="previous"
        type="button"
        className="icon-button"
        disabled={!past.length || busy}
        title={t("실행 취소") + " (Ctrl+Z)"}
        aria-keyshortcuts="Control+Z"
        aria-label={t("실행 취소")}
        onClick={() => navigate(true)}
      >
        <Undo2 size={17} />
      </button>
      <button data-co-cue="forward"
        type="button"
        className="icon-button"
        disabled={!future.length || busy}
        title={t("다시 실행") + " (Ctrl+Shift+Z)"}
        aria-keyshortcuts="Control+Shift+Z Control+Y"
        aria-label={t("다시 실행")}
        onClick={() => navigate(false)}
      >
        <Redo2 size={17} />
      </button>
    </div>
  );
  return (
    <Modal
      title={t("방 개조")}
      className="rb-editor"
      wide
      onClose={() => {
        if (!busy) close();
      }}
      headerActions={header}
    >
      <div className="rb-editor-content">
        <div className="rb-preview">
          <div className="rb-space">
            <div
              className="rb-stage"
              data-clean={clean}
              data-edit={!!current && !compare && !clean && !busy}
              onMouseMove={(e) => {
                const target = point(e);
                if (target) e.currentTarget.dataset.part = t(labels[target]);
                else delete e.currentTarget.dataset.part;
              }}
              onMouseLeave={(e) => {
                delete e.currentTarget.dataset.part;
              }}
              onClick={(e) => {
                const target = point(e);
                if (target) chooseSlot(target);
              }}
            >
              <div className="rb-static" inert>
                {render(preview)}
              </div>
              {!!current && !compare && !clean && !busy && (
                <Handle plan={current} slot={slot} onEdit={update} />
              )}
              {compare && <span className="rb-before">{t("개조 전")}</span>}
            </div>
          </div>
          <div className="rb-look">
            <span className="rb-tones" role="group" aria-label={t("목재 색상")}>
              {palettes.map((key) => (
                <button data-co-cue="palette"
                  key={key}
                  type="button"
                  style={colors(key)}
                  disabled={busy}
                  title={t(stains[key])}
                  aria-label={t(stains[key])}
                  aria-pressed={!!current && colorsOf === key}
                  onClick={() => update({ ...p, palette: key })}
                >
                  {current && key === colorsOf && <Check size={14} />}
                </button>
              ))}
            </span>
            <div className="rb-peek">
              {before?.frame && (
                <button data-co-cue="toggle"
                  type="button"
                  className="rb-frame"
                  title={t("덧틀")}
                  aria-label={t("덧틀")}
                  aria-pressed={!!current?.frame}
                  disabled={busy || !current}
                  onClick={toggleFrame}
                >
                  <Frame size={15} />
                  <span>{t("덧틀")}</span>
                </button>
              )}
              <button data-co-cue="toggle"
                type="button"
                title={t("방만 보기")}
                aria-label={t("방만 보기")}
                aria-pressed={clean}
                onClick={() => setClean((v) => !v)}
              >
                <Eye size={15} />
                <span>{t("방만 보기")}</span>
              </button>
              <button data-co-cue="toggle"
                type="button"
                title={t("비교")}
                aria-label={t("비교")}
                aria-pressed={compare}
                disabled={!dirty || busy}
                onClick={() => setCompare((v) => !v)}
              >
                <ArrowLeftRight size={15} />
                <span>{t("비교")}</span>
              </button>
            </div>
          </div>
          <div className="rb-kits" role="group" aria-label={t("추천 배치")}>
            {kits.map((kit, i) => (
              <button data-co-cue="place"
                key={kit.plan}
                type="button"
                aria-pressed={samePlan(current, kit)}
                disabled={busy}
                onClick={() => {
                  update(kit);
                  chooseSlot("plan");
                }}
              >
                <ComponentArt id={kit.plan} tone={kit.palette} kit={kit} />
                <span>{t(kitNames[i])}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="rb-work">
          <div className="rb-groups" role="group" aria-label={t("방 개조")}>
            {groups.map((g) => (
              <button
                type="button"
                key={g.title}
                aria-pressed={group === g}
                onClick={() => chooseSlot(g.slots[0])}
              >
                <ComponentArt id={g.icon} />
                {t(g.title)}
              </button>
            ))}
          </div>
          <div className="rb-kinds" role="group" aria-label={t(group.title)}>
            {group.slots.map((k) => (
              <button key={k} type="button" aria-pressed={slot === k} onClick={() => chooseSlot(k)}>
                {t(labels[k])}
              </button>
            ))}
          </div>
          <div className="rb-caption">
            <span>{current?.[slot] ? partName(current[slot]) : current ? t("미적용") : t("기본 방")}</span>
            {slot !== "plan" && current?.[slot] && (
              <button data-co-cue="cancel" type="button" disabled={busy} onClick={() => update(setPart(p, slot))}>
                <X size={13} />
                {t("해제")}
              </button>
            )}
            <small>
              {unlocked.length} / {ids.length}
            </small>
          </div>
          <div className="rb-choices" ref={options} role="group" aria-label={t(labels[slot])}>
            {unlocked.map((id) => (
              <button data-co-cue="place"
                type="button"
                key={id}
                title={partName(id)}
                aria-pressed={current?.[slot] === id}
                data-module={id}
                disabled={busy}
                onClick={() => select(id)}
              >
                <ComponentArt id={id} tone={colorsOf} />
                <span>{partName(id)}</span>
                {current?.[slot] === id && <Check className="rb-check" size={16} strokeWidth={3} />}
              </button>
            ))}
          </div>
          {controls.length > 0 && (
            <div className="rb-adjust">
              <div>
                <SlidersHorizontal size={15} />
                <strong>{t("세부 조정")}</strong>
                <button data-co-cue="cancel"
                  type="button"
                  onClick={undoAdjustments}
                  disabled={busy || !controls.some((k) => p[k])}
                >
                  <RotateCcw size={13} />
                  {t("초기화")}
                </button>
              </div>
              {controls.map((key) => (
                <label key={key}>
                  <span>{t(dimensions[key])}</span>
                  <input
                    type="range"
                    dir={key === "shift" || key.endsWith("x") ? "ltr" : undefined}
                    min={adjustment[key][0]}
                    max={adjustment[key][1]}
                    value={p[key] ?? 0}
                    aria-label={t(dimensions[key])}
                    disabled={busy}
                    onChange={(e) => update(adjusted(p, key, e.currentTarget.valueAsNumber), "slide" + key)}
                    onBlur={() => set((state) => ({ ...state, merge: undefined }))}
                  />
                  <output dir="ltr">{key === "zoom" ? 100 + (p[key] ?? 0) + "%" : (p[key] ?? 0)}</output>
                </label>
              ))}
            </div>
          )}
          {slot === "platform" && canReverse(p.platform) && current && (
            <button data-co-cue="flip"
              type="button"
              className="rb-reflect"
              disabled={busy}
              onClick={() => {
                const next = { ...p };
                if (next.reverse) delete next.reverse;
                else next.reverse = true;
                update(next);
              }}
              aria-pressed={!!p.reverse}
            >
              <ArrowLeftRight size={16} />
              {t("좌우 반전")}
            </button>
          )}
          {slot === "curtain" && current && !p.window && (
            <small>{t("커튼 선택 시 아치창 자동 설치")}</small>
          )}
          {!!building.until && (
            <div className="rb-hint">{t("달빛 상자를 {0}개 더 열면 새 부품 획득", [building.until])}</div>
          )}
        </div>
      </div>
      <footer className="rb-footer">
        <button data-co-cue="cancel"
          type="button"
          className="rb-default"
          onClick={() => update(null)}
          disabled={!current || busy}
        >
          <House size={15} />
          {t("기본 방으로")}
        </button>
        {failed && (
          <span role="alert" className="rb-error">
            {t(failed)}
          </span>
        )}
        <button data-co-cue="close" type="button" disabled={busy} onClick={close}>
          {t("취소")}
        </button>
        <button
          type="button"
          className="primary"
          disabled={busy || !dirty || compare}
          onClick={async () => {
            if (await commit({ before, after: current })) close();
          }}
        >
          <Check size={16} />
          {t("적용")}
        </button>
      </footer>
    </Modal>
  );
}
