// Native artwork coordinates for the two consecutive shots in the white sanctuary.
// Keep the SVG thread, keyboard target and 960 × 540 particles on the same anchor.
const width = 1672, height = 941;
export const thread = { x:838, knot:611, end:778 };
const cut = { x:thread.x, y:(thread.knot + thread.end) / 2 };
const seed = { x:842, y:619 };
export const fateViewport = `0 0 ${width} ${height}`;
export const threadStyle = {
  "--knot": thread.knot / height * 100 + "%",
  "--thread-height": (thread.end - thread.knot) / height * 100 + "%",
};

function register(point:{x:number;y:number}) {
  return {
    style: {
      "--axis": point.x / width * 100 + "%",
      "--origin": point.y / height * 100 + "%",
    },
    x: point.x / width * 960,
    y: point.y / height * 540,
  };
}

export const cutAnchor = register(cut);
export const seedAnchor = register(seed);
