import { menuClips, type MenuCue } from "./menuClips";

// Navigation never relies on visible button text or its position. Explicit
// cues on shared views are only consumed under the Companion shell.
const quiet = [
  ".window-controls", ".co-public", "[data-co-quiet]", "[inert]", "[data-motion-closing]",
  "[aria-disabled=true]", ".lr-body", ".lr-step", ".lr-sound", ".gn", ".memo-cinema",
  ".home-departure-dialog", ".focus-ending", ".graduation-screen", ".story-studio",
].join(",");

export function acceptsMenuInput(target: EventTarget | null): target is Element {
  return target instanceof Element && !!target.closest(".co-frame") && !target.closest(quiet);
}

const panelCues = new Map<string, MenuCue>([
  ["studio", "edit"], ["book", "collection"], ["box", "chest"], ["fusion", "forge"],
  ["stars", "stars"], ["journal", "notebook"], ["drawer", "archive"],
]);

export function menuAction(target: EventTarget | null): MenuCue | undefined {
  if (!acceptsMenuInput(target)) return;
  const button = target.closest<HTMLElement>("button, summary, [role=button]");
  if (!button || button.matches(":disabled, [aria-busy=true]")) return;
  if (button.tagName === "SUMMARY") return button.parentElement?.hasAttribute("open") ? "fold" : "open";

  const cue = button.dataset.coCue;
  const selected = button.getAttribute("aria-pressed") === "true";
  if (cue === "silent") return;
  if (cue === "toggle" || button.matches(".lr-speed, .lr-auto, [role=switch]")) {
    return selected || button.getAttribute("aria-checked") === "true" ? "off" : "on";
  }
  if (cue && Object.hasOwn(menuClips, cue)) return cue as MenuCue;

  if (button.matches(".lr-cover")) return "episode";
  if (button.matches(".lr-restart")) return "launch";
  if (button.matches(".lr-close, dialog > header > button.icon-button:last-child")) return "close";
  if (button.matches(".home-map-tab")) return selected ? "room" : "map";
  if (button.matches(".focus-assistant-cheek")) return "cheek";
  if (button.matches(".home-treasure-open,.home-treasure-open-all")) return "draw";
  if (button.matches(".home-item-thumb,.home-collection-card")) return "place";
  if (button.matches(".wardrobe-toggle, .room-enlarge, .story-open")) return "expand";
  if (button.matches(".home-wallpaper-choice, .wardrobe-auto, .wardrobe-follow")) return "wear";
  if (button.matches(".route-launch, .focus-stage-replay")) return "launch";
  if (button.matches(".memo-feature, .memo-episode")) return "notebook";
  if (button.matches(".memo-launch, .memo-shelf, .memo-shortcut")) return "archive";
  if (button.matches(".rb-entry")) return "edit";
  if (button.matches(".craft-link")) return "forge";
  if (button.matches(".star-shortcut, .star-orbit")) return "stars";
  if (button.matches(".primary")) return "apply";
  if (button.matches("[aria-haspopup=dialog]")) return "open";
  if (button.matches("[aria-selected=true]")) return;
  if (button.matches("[data-panel], [data-hud], .co-scenes [data-option], [data-terminal], .route-tab, .route-chart-mark, .memo-items button, .orchard-food-options button, .studio-picker button")) {
    if (selected) return;
    if (button.dataset.panel) return panelCues.get(button.dataset.panel) ?? "tab";
    if (button.dataset.hud) return button.dataset.hud === "levels" ? "growth" : button.dataset.hud === "bond" ? "bond" : "produce";
    if (button.dataset.option) return button.dataset.option === "orchard" ? "orchard" : "room";
    if (button.matches("[data-terminal], .route-chart-mark")) return "station";
    if (button.matches(".route-tab")) return "sector";
    if (button.matches(".memo-items button")) return "memory";
    if (button.matches(".orchard-food-options button")) return "produce";
    return "tab";
  }
  if (button.closest(".focus-scene-list")) return selected ? undefined : "wear";
  if (button.closest(".meal-stepper, .meal-amounts")) return "amount";
  if (button.closest(".dialog-actions")) return "cancel";
  if (button.matches("[role=tab], [aria-pressed]")) return "tab";
  return "tap";
}
