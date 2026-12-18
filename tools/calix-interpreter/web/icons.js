// Stroke icons are local paths. Never insert document text into SVG markup.
const shapes = {
  branch: "M9 3h6v5H9zM4 16h5v5H4zm11 0h5v5h-5zM12 8v4m-5.5 4v-4h11v4",
  translate: "M2 5h12M8 2v3M4 8q2 5 8 8M12 5q-1 8-10 13m10 3 5-13 5 13m-8-4h6",
  note: "M4 3h16v12l-6 6H4zM14 21v-6h6M8 8h8M8 12h5",
  underline: "M5 3v7a7 7 0 0 0 14 0V3M3 21h18",
  pencil: "M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  swap: "M3 7h17l-4-4m5 14H4l4 4",
  check: "M4 12l5 5L20 6",
  file: "M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h4",
  spark: "M10 4c-1 7-2 8-8 9 6 1 7 2 8 9 1-7 2-8 8-9-6-1-7-2-8-9zm8-3v7m-3-3.5h6",
  scan: "M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M2 12h20M8 8h8m-8 8h8",
  edit: "M3 3h8v8H3zM3 14h8v7H3zM14 3h7v8h-7zM14 18l5-5 2 2-5 5-3 1z",
  play: "M6 3l14 9-14 9z",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zm-9-5v5l4 2",
  folder: "M3 7V5q0-1 1-1h5l2 2h8q2 0 2 2v2M3 20l3-10h16l-3 10H3L2 6",
  book: "M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14",
  sidebar: "M3 4h18v16H3zM9 4v16M5.5 8h1M5.5 11h1",
  useturn: "M9 4L3 10l6 6M3 10h12c4 0 6 2 6 5s-2 5-6 5h-2",
  min: "M5 12h14",
  max: "M5 5h14v14H5z",
  restore: "M8 8h12v12H8zM5 16H4V4h12v1",
  add: "M5 12h14M12 5v14",
  minus: "M5 12h14",
  x: "M6 6l12 12M18 6L6 18",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  up: "M5 15l7-7 7 7",
  down: "M5 9l7 7 7-7",
  width: "M3 4v16M21 4v16M6 12h12M9 9l-3 3 3 3M15 9l3 3-3 3",
  fit: "M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M9 7h6v10H9z",
  rotate: "M20 11a8 8 0 1 0-2.3 6.7M20 5v6h-6",
  bookmark: "M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4z",
  pen: "M4 14L15 3l6 6-11 11zM7 17l-4 4h5l2-2M12 6l6 6",
  expand: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  collapse: "M9 3v6H3m12-6v6h6m0 6h-6v6M3 15h6v6",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  list: "M4 6h1M4 12h1M4 18h1M9 6h11M9 12h11M9 18h11",
  print: "M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1",
  copy: "M8 8h12v13H8zM4 16H3V3h12v1",
  quote: "M3 7h7v6l-3 5H4l2-5H3zM14 7h7v6l-3 5h-3l2-5h-3z",
  moon: "M21 13a9 9 0 0 1-10-10 9 9 0 1 0 10 10z",
  sun: "M16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0zM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  dots: "M4 12h.1m7.8 0h.2m7.8 0h.1",
  keyboard: "M2 5h20v14H2zM6 9h.1m4 0h.1m4 0h.1m4 0h.1M6 12h.1m4 0h.1m4 0h.1m4 0h.1M9 15h6",
};
export function icon(el, name) {
  el.dataset.icon = name;
  el.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="' +
    (name === "dots" ? 3.2 : 1.75) +
    '" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    shapes[name] +
    '"/></svg>';
}
export function icons() {
  document.querySelectorAll("[data-icon]").forEach((el) => icon(el, el.dataset.icon));
  document
    .querySelectorAll("button[title]")
    .forEach((b) => b.setAttribute("aria-label", b.title.split("  ")[0]));
}
