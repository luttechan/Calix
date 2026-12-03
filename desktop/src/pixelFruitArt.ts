const colors = {
  ink: "#242138", blush: "#ffad9e", leaf: "#50a779", leafLight: "#93db92",
  tomato: ["#91364e", "#eb5365", "#ff877e"],
  banana: ["#ae7629", "#f9c953", "#fff09a"],
  mango: ["#a75a30", "#f39d4a", "#ffcb74"],
  kiwi: ["#805236", "#91b75b", "#d8eaa2"],
  pineapple: ["#a86b32", "#e8ad4a", "#f9d979"],
  grape: ["#614c97", "#a484d9", "#c5b0ef"],
} as const;

export function paintPixelFruit(ctx: CanvasRenderingContext2D, tier: number, grape: boolean, fire: boolean, studyFrame?: 0 | 1) {
  ctx.clearRect(0, 0, 40, 32);
  const box = (x: number, y: number, width: number, height: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  };
  const rows = (top: number, spans: readonly (readonly [number, number])[], color: string) =>
    spans.forEach(([left, right], index) => box(left, top + index, right - left + 1, 1, color));
  const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
    for (let dy = -ry; dy <= ry; dy++) {
      const span = Math.floor(rx * Math.sqrt(1 - (dy / (ry + 0.5)) ** 2));
      box(x - span, y + dy, span * 2 + 1, 1, color);
    }
  };
  const fruit = (x: number, y: number, rx: number, ry: number, palette: readonly string[]) => {
    oval(x, y, rx, ry, palette[0]);
    oval(x, y - 1, rx - 1, ry - 1, palette[1]);
    box(x - Math.floor(rx / 2), y - Math.floor(ry / 2) - 1, Math.max(2, Math.floor(rx / 2)), 2, palette[2]);
  };
  const face = (x: number, y: number, spacing = 4) => {
    const blink = studyFrame === 1;
    box(x - spacing, y + (blink ? 1 : 0), 2, blink ? 1 : 3, colors.ink);
    box(x + spacing - 1, y + (blink ? 1 : 0), 2, blink ? 1 : 3, colors.ink);
    box(x - spacing - 2, y + 3, 3, 1, colors.blush);
    box(x + spacing, y + 3, 3, 1, colors.blush);
    box(x - 1, y + 3, 3, 1, colors.ink);
    box(x, y + 4, 1, 1, colors.ink);
  };
  const crown = (x: number, y: number) => {
    box(x - 1, y - 4, 2, 6, colors.leafLight);
    box(x - 5, y - 1, 4, 2, colors.leaf);
    box(x + 1, y - 2, 5, 2, colors.leaf);
    box(x - 3, y + 1, 7, 2, colors.leafLight);
  };
  const bowl = (x: number, y: number, halfWidth: number) => {
    box(x - halfWidth, y, halfWidth * 2 + 1, 2, "#f8b99a");
    box(x - halfWidth + 1, y + 2, halfWidth * 2 - 1, 3, "#b45d6b");
    box(x - halfWidth + 3, y + 5, halfWidth * 2 - 5, 2, "#814358");
  };
  oval(20, 29, 13, 2, "#121f36");
  switch (tier) {
    case 0:
      if (grape) {
        crown(20, 7);
        for (const [x, y] of [[13, 12], [21, 10], [28, 13], [14, 19], [25, 19], [19, 24], [23, 25]]) {
          fruit(x, y, 5, 5, colors.grape);
        }
        face(20, 18, 3);
      } else {
        fruit(20, 18, 12, 10, colors.tomato);
        crown(20, 9);
        face(20, 17);
      }
      break;
    case 1:
      // One curved banana with a clear inner arc and brown tips.
      rows(8, [[29,32],[28,33],[28,33],[27,33],[27,33],[26,33],[25,33],[23,33],[20,33],[9,33],[6,32],[5,32],[5,31],[6,30],[7,29],[9,28],[11,26],[14,24]],
        colors.banana[0]);
      rows(9, [[29,31],[29,32],[28,32],[28,32],[27,32],[26,32],[24,32],[21,32],[10,32],[7,31],[6,31],[6,30],[7,29],[8,28],[10,27],[13,24],[15,22]],
        colors.banana[1]);
      rows(16, [[25,28],[22,26],[15,24],[9,20]], colors.banana[2]);
      box(30, 7, 3, 2, "#815b3b");
      box(5, 19, 2, 3, "#815b3b");
      face(20, 20, 3);
      break;
    case 2:
      // One asymmetrical mango with a blush on the skin and a tapered lower tip.
      rows(6, [[18,24],[15,27],[13,29],[12,30],[11,31],[10,31],[10,32],[9,32],[9,32],[8,32],[8,31],[8,31],[8,30],[8,29],[9,28],[9,27],[10,26],[10,24],[11,22],[12,20],[13,18],[14,16]],
        colors.mango[0]);
      rows(7, [[18,24],[15,27],[13,28],[12,29],[11,30],[11,30],[10,31],[10,31],[9,31],[9,30],[9,30],[9,29],[9,28],[10,27],[10,26],[11,25],[11,23],[12,21],[13,19],[14,17]],
        "#f6b84f");
      rows(8, [[22,26],[23,28],[25,29],[26,30],[27,30],[27,31],[28,31],[28,31],[28,30],[27,30],[27,29],[26,28]], "#ee8158");
      rows(10, [[15,19],[14,19],[13,17],[13,15]], "#ffdc85");
      rows(2, [[23,28],[22,29],[20,27],[19,24]], colors.leaf);
      box(21, 5, 2, 2, "#875b3a");
      face(19, 17);
      break;
    case 3:
      fruit(20, 18, 12, 10, ["#6d4537", "#85573d", "#c28b58"]);
      oval(20, 17, 10, 8, "#c1d88b");
      oval(20, 17, 9, 7, colors.kiwi[1]);
      oval(20, 17, 4, 5, colors.kiwi[2]);
      for (const [x, y] of [[15, 13], [18, 11], [23, 12], [26, 14], [14, 19], [25, 20], [17, 23], [22, 23]]) {
        box(x, y, 1, 1, colors.ink);
      }
      face(20, 16);
      break;
    case 4:
      fruit(20, 18, 9, 10, colors.pineapple);
      rows(1, [[19,20],[19,21],[16,22],[15,24],[13,26],[14,25],[15,24],[17,22]], colors.leaf);
      rows(2, [[20,20],[19,21],[16,22],[17,22],[18,21]], colors.leafLight);
      for (const [x, y] of [[15, 12], [20, 11], [24, 13], [14, 23], [20, 25], [25, 23]]) {
        box(x, y, 2, 2, colors.pineapple[0]);
      }
      face(20, 17);
      break;
    case 5:
      bowl(20, 20, 13);
      fruit(13, 18, 4, 3, colors.tomato);
      fruit(20, 17, 4, 4, colors.kiwi);
      fruit(27, 18, 4, 3, colors.mango);
      rows(18, [[19,21],[20,24],[22,24]], "#f6ca8c");
      rows(10, [[29,30],[28,29],[27,28],[26,27],[25,26],[24,25],[23,24]], "#bf805e");
      rows(9, [[27,28],[26,27],[25,26],[24,25],[23,24],[22,23],[21,22]], "#e0a87b");
      box(16, 8, 1, 4, "#f9d6be");
      box(24, 6, 1, 5, "#f9d6be");
      box(17, 7, 1, 2, "#f9d6be");
      face(20, 21, 3);
      break;
    case 6:
      rows(3, [[21,22],[21,22],[20,21],[20,21],[20,21],[19,20],[19,20],[19,20],
        [18,19],[18,19],[18,19],[18,19],[17,18],[17,18],[17,18],[16,17],[16,17],[16,17],
        [15,16],[15,16],[15,16],[14,15],[14,15],[14,15],[13,14],[13,14],[13,14]], "#dcb693");
      fruit(22, 7, 5, 4, colors.tomato);
      fruit(25, 11, 5, 3, colors.banana);
      fruit(18, 13, 5, 4, colors.mango);
      fruit(22, 17, 5, 4, colors.kiwi);
      fruit(16, 20, 5, 4, colors.pineapple);
      bowl(16, 21, 4);
      box(13, 28, 2, 3, "#dcb693");
      face(21, 15, 3);
      break;
    default:
      for (let y = 0; y < 18; y++) {
        const half = Math.floor(y * 0.76) + 1;
        box(22 - half, 8 + y, half * 2 + 1, 1, y < 5 ? "#dce2ff" : "#7189c7");
        box(22, 8 + y, half + 1, 1, y < 5 ? "#b6c3f0" : "#566fa9");
      }
      for (let y = 0; y < 13; y++) {
        const half = Math.floor(y * 0.69) + 1;
        box(13 - half, 15 + y, half * 2 + 1, 1, y < 3 ? "#cbdfff" : "#86a4d8");
      }
      rows(13, [[18,19],[18,20],[19,21],[21,23]], "#a6b9e7");
      face(22, 19);
      break;
  }
  if (fire) {
    box(34, 11, 2, 7, "#eb785b");
    box(32, 15, 6, 4, "#eb785b");
    box(34, 15, 2, 4, "#facc66");
  }
  if (studyFrame !== undefined) {
    box(3, 29, 34, 3, "#62485d");
    box(8, 28, 24, 2, "#986b69");
    box(11, 25, 8, 4, "#405c99");
    box(20, 25, 9, 4, "#405c99");
    box(12, 24, 7, 4, "#e5cfaa");
    box(20, 24, 8, 4, "#f4e2be");
    box(19, 25, 1, 4, "#9a795f");
    if (studyFrame === 1) {
      box(20, 22, 3, 4, "#fff1d2");
      box(23, 23, 3, 2, "#fff1d2");
    } else {
      box(13, 26, 4, 1, "#ac8c78");
      box(21, 26, 5, 1, "#ba9b7a");
    }
  }
}
