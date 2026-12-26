import { symbols, tiles, type Face, type Tile } from "./pixelFruitTiles.ts";

type Run = [x: number, y: number, width: number, color: string];
const strips = new WeakMap<Tile, Run[]>();

// Keep repeated avatar paints cheap, including in the mini timer.
function spriteRows(tile: Tile) {
  const cached = strips.get(tile);
  if (cached) return cached;
  const palette = tile.palette.split(" ");
  const runs: Run[] = [];
  tile.rows.forEach((row, y) => {
    for (let i = 0; i < row.length;) {
      let j = i + 1;
      while (row[j] === row[i]) ++j;
      if (row[i] !== ".") runs.push([tile.left + i, tile.top + y, j - i, "#" + palette[symbols.indexOf(row[i])]]);
      i = j;
    }
  });
  strips.set(tile, runs);
  return runs;
}

function tileFor(tier: number, grape: boolean) {
  return (tier === 0 && grape ? tiles[30] : tier >= 0 && tier < 30 ? tiles[tier] : null) ?? tiles[0];
}

export function fruitFace(tier: number, grape: boolean): Face {
  return tileFor(tier, grape).face;
}

// A glint at the edge of a row must not carry a weapon. Find a contiguous
// section of the silhouette first, then use the colour two pixels inside it.
export function fruitGrip(tier: number, grape: boolean, side: -1 | 1) {
  const tile = tileFor(tier, grape);
  const [cx, eye] = tile.face;
  const edge = side > 0 ? 35 : 4;
  const bottom = Math.min(25, eye + (side > 0 ? 4 : 6));
  for (let y = bottom; y >= bottom - 5; y--) {
    const row = tile.rows[y - tile.top] ?? "";
    for (let x = edge; side * (x - cx) > 5; x -= side) {
      const index = x - tile.left;
      const interior = index - side * 2;
      if ([index, index - side, interior, interior - side].every(i => row[i] && row[i] !== ".")) {
        return { x: x + side * 0.9, y: y + .5, color: "#" + tile.palette.split(" ")[symbols.indexOf(row[interior])] };
      }
    }
  }
  return { x: cx + side * 8, y: eye + 4, color: "#ffc38b" };
}

// Keep small emotes in the emptier corner, even for asymmetric costumes.
function badgeX(tile: Tile, preferRight: boolean) {
  const coverage = (start: number) => {
    let count = 0;
    for (const [x, y, width] of spriteRows(tile)) {
      if (y > 9) continue;
      count += Math.max(0, Math.min(x + width, start + 8) - Math.max(start, x));
    }
    return count;
  };
  const left = coverage(0), right = coverage(32);
  return (preferRight ? left >= right : left > right) ? 32 : 0;
}

export function paintPixelFruit(ctx: CanvasRenderingContext2D, tier: number, grape: boolean, fire: boolean,
  studyFrame?: 0 | 1, scene = false, angry = false, sleeping = false, perched = false, afterBody?: () => void, crying = false, pull = 0) {
  ctx.clearRect(0, 0, 40, 32);
  const tile = tileFor(tier, grape);
  // Shape, mouth, particle placement and expression must agree on stale saves.
  tier = tile === tiles[0] || tile === tiles[30] ? 0 : tier;
  grape = tile === tiles[30];
  const [cx, y, gap] = tile.face;
  const ink = tile.lit ? "#fff9cd" : "#321d38";
  const box = (x: number, top: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, top, w, h);
  };
  const dot = (x: number, top: number, c: string) => box(x, top, 1, 1, c);

  if (!perched && studyFrame === undefined) {
    box(10, 28, 21, 3, "#10163168");
    box(7, 29, 3, 1, "#10163158");
    box(31, 29, 3, 1, "#10163158");
    box(13, 29, 15, 1, "#16132a9c");
  }
  if (tier === 8 && !scene) {
    for (const [line, left, width] of [[0, 3, 6], [1, 1, 5], [2, 0, 5], [3, -1, 5],
      [4, -1, 5], [5, -1, 6], [6, 0, 6], [7, 1, 7], [8, 3, 6]]) {
      box(15 + left, line + 1, width, 1, "#ffecaf");
      box(16 + left, line + 1, width - 2, 1, "#ffffeb");
    }
  }
  for (const [x, top, width, color] of spriteRows(tile)) box(x, top, width, 1, color);
  afterBody?.();

  const side = Math.sign(pull);
  const dist = Math.max(0, Math.min(6, Math.round(Math.abs(pull))));
  if (dist) {
    const outline = tile.lit ? "#b2578e" : "#632741";
    const shade = tile.lit ? "#ff957d" : "#ff8d8a";
    const x = cx + side * (gap + 1);
    const length = Math.min(dist + 3, side === -1 ? x : 39 - x);
    const cheek = (dy: number, n: number, color: string) => box(side < 0 ? x - n + 1 : x, y + dy, n, 1, color);
    cheek(1, length - 2, outline);
    cheek(2, length, outline);
    cheek(3, length + 1, outline);
    cheek(4, length, outline);
    cheek(5, length - 2, outline);
    cheek(2, length - 2, shade);
    cheek(3, length, shade);
    cheek(4, length - 2, "#ffb595");
    cheek(3, Math.max(2, length - 3), "#ffe6bf");
  }
  for (const dir of [-1, 1]) {
    const eye = cx + dir * gap;
    const left = eye - (dir === 1 ? 1 : 0);
    const cheek = eye + (dir === 1 ? 0 : -2);
    if (crying || (dist && side === dir)) {
      const center = left + (dir === 1 ? 0 : 1);
      dot(center + dir, y, ink);
      dot(center, y + 1, ink);
      dot(center + dir, y + 2, ink);
      dot(center + 2 * dir, y, ink);
      dot(center + 2 * dir, y + 2, ink);
      if (crying) {
        box(eye - 1, y + 3, 3, 1, "#ecfeff");
        box(eye, y + 4, 2, 3, "#4c9adb");
        box(eye, y + 4, 1, 2, "#bffaff");
        dot(eye + 1, y + 7, "#a2f6ff");
      }
    } else {
      if (angry) {
        box(left, y + 1, 2, 2, ink);
        box(left - dir, y, 2, 1, ink);
        box(left + dir, y - 1, 2, 1, ink);
      } else if (studyFrame === 1 || sleeping) {
        box(left - 1, y + 1, 4, 1, ink);
        dot(eye + dir, y, ink);
      } else {
        box(left, y, 2, 3, ink);
        dot(left, y, tile.lit ? "#ffffff" : "#fff6df");
      }
      box(cheek, y + 3, 3, 1, tile.lit ? "#ff9586" : "#ff7e83");
      dot(cheek + 1, y + 3, "#ffb194");
    }
  }
  const badge = fire ? badgeX(tile, false) : -1;
  const reactionX = fire ? 32 - badge : angry || sleeping ? badgeX(tile, true) : 32;
  if (crying) {
    box(cx - 1, y + 3, 3, 3, ink);
    box(cx - 2, y + 4, 5, 2, ink);
    box(cx - 1, y + 5, 3, 1, "#fa7d92");
  } else if (dist) {
    box(cx - 1, y + 3, 3, 2, ink);
    dot(cx, y + 4, "#ff96a2");
  } else if (angry) {
    box(cx - 1, y + 3, 3, 1, ink);
    dot(cx - 2, y + 4, ink);
    dot(cx + 2, y + 4, ink);
    const px = reactionX + 1, py = 1;
    for (const [dx, dy] of [[0,2],[1,2],[2,1],[2,0],[4,0],[4,1],[5,2],[4,5],[4,4],[5,4],[1,4],[2,5]]) {
      dot(px + dx, py + dy, "#ff4463");
    }
  } else if (sleeping) {
    box(cx, y + 3, 2, 2, ink);
  } else if ((tier === 0 && !grape) || [6, 9, 11, 16, 18, 23].includes(tier)) {
    dot(cx, y + 3, ink);
    dot(cx - 2, y + 3, ink);
    dot(cx + 2, y + 3, ink);
    dot(cx - 1, y + 4, ink);
    dot(cx + 1, y + 4, ink);
  } else {
    dot(cx - 2, y + 3, ink);
    box(cx - 1, y + 4, 3, 1, ink);
    dot(cx + 2, y + 3, ink);
  }
  if (fire) {
    const x = badge;
    const flame = ["....x..", ".x.xx..", ".xxxox.", ".xxoxx.", "xxooxxx", "xooyyox", "xoyyyox", ".xooox.", "..xxx.."];
    flame.forEach((line, dy) => [...line].forEach((key, dx) => {
      if (key !== ".") dot(x + dx, dy, key === "x" ? "#dc3c4c" : key === "o" ? "#ff9734" : "#fff3ad");
    }));
  }
  if (studyFrame === undefined && !sleeping) return;
  box(3, 29, 34, 2, "#5a3444");
  box(5, 31, 30, 1, "#442a41");
  box(4, 29, 32, 1, "#ce805c");
  if (sleeping) {
    const top = Math.max(24, y + 5);
    box(6, top + 1, 28, 29 - top, "#423565");
    box(7, top, 26, 1, "#423565");
    box(8, top, 24, 29 - top, "#7685c9");
    box(9, top, 22, 1, "#c1e2ff");
    box(10, top + 1, 5, 1, "#92baee");
    box(25, top + 1, 5, 1, "#92baee");
    box(9, 28, 22, 1, "#5463aa");
    for (let x = 10; x < 30; x += 4) dot(x, 27, "#b6caff");
    const z = (x: number, v: number) => {
      box(x, v, 4, 1, "#effaff"); dot(x + 2, v + 1, "#effaff"); dot(x + 1, v + 2, "#effaff");
      box(x, v + 3, 4, 1, "#effaff");
    };
    z(reactionX + (reactionX ? 0 : 3), 6);
    if (studyFrame === 1) z(reactionX + (reactionX ? 4 : 0), 1);
  } else {
    const top = Math.max(23, y + 5);
    box(8, top + 1, 24, 30 - top, "#453567");
    box(9, top, 10, 29 - top, "#a6784e");
    box(21, top, 10, 29 - top, "#a6784e");
    box(10, top, 8, 5, "#ffedba");
    box(22, top, 8, 5, "#fff6d8");
    box(18, top + 1, 4, 4, "#ebc993");
    box(19, top + 2, 2, 28 - top, "#976050");
    for (const x of [11, 23]) {
      box(x, top + 1, 6, 1, "#c8926c");
      box(x, top + 3, 4, 1, "#d7ab7c");
    }
    if (studyFrame === 1) {
      box(20, top, 4, 4, "#fff6d8");
      const edge = Math.max(top - 2, y + 5);
      box(22, edge + 1, 3, 3, "#efce92");
      box(23, edge, 2, 3, "#fffaeb");
    }
  }
}
