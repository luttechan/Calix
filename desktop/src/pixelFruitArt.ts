const colors = {
  ink: "#242138", blush: "#ffad9e", leaf: "#50a779", leafLight: "#93db92",
  tomato: ["#91364e", "#eb5365", "#ff877e"],
  banana: ["#ae7629", "#f9c953", "#fff09a"],
  mango: ["#a75a30", "#f39d4a", "#ffcb74"],
  kiwi: ["#805236", "#91b75b", "#d8eaa2"],
  pineapple: ["#a86b32", "#e8ad4a", "#f9d979"],
  grape: ["#614c97", "#a484d9", "#c5b0ef"],
} as const;

const fruitFaces = [
  [20, 17, 4], [20, 20, 3], [19, 17, 4], [20, 16, 4], [20, 17, 4], [20, 21, 3], [21, 15, 3], [22, 19, 4], [20, 19, 3], [20, 17, 4], [20, 16, 3], [21, 17, 3], [21, 19, 3], [20, 12, 3], [21, 19, 3], [20, 17, 3], [18, 15, 3], [20, 16, 3], [20, 17, 3], [20, 14, 3],
  [20, 16, 3], [20, 11, 3], [20, 19, 3], [23, 14, 3], [20, 14, 3],
  [20, 19, 3], [20, 14, 3], [19, 13, 3], [20, 20, 3], [20, 15, 3],
] as const;

export function fruitFace(tier: number, grape: boolean) {
  return tier === 0 && grape ? [20, 18, 3] as const : fruitFaces[tier] ?? fruitFaces[0];
}

export function paintPixelFruit(ctx: CanvasRenderingContext2D, tier: number, grape: boolean, fire: boolean,
  studyFrame?: 0 | 1, scene = false, angry = false, sleeping = false, perched = false, afterBody?: () => void, crying = false) {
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
  const face = () => {
    const ink = tier === 27 || tier === 29 ? "#fff1c7" : colors.ink;
    const [x, y, spacing] = fruitFace(tier, grape);
    if (crying) {
      const left = x - spacing;
      const right = x + spacing;
      box(left - 2, y, 2, 1, ink);
      box(left, y - 1, 2, 1, ink);
      box(right - 2, y - 1, 2, 1, ink);
      box(right, y, 2, 1, ink);
      box(x - 1, y + 3, 3, 1, ink);
      box(x - 2, y + 4, 5, 2, ink);
      box(x - 1, y + 5, 3, 1, "#ee8794");
      for (const cheek of [left - 2, right + 1]) {
        box(cheek, y + 1, 2, 4, "#91cef1");
        box(cheek, y + 1, 1, 3, "#e1f9ff");
        box(cheek - 1, y + 6, 2, 2, "#a0dbff");
      }
      return;
    }
    if (angry) {
      box(x - spacing - 1, y - 1, 2, 1, ink);
      box(x - spacing + 1, y, 2, 1, ink);
      box(x + spacing, y - 1, 2, 1, ink);
      box(x + spacing - 2, y, 2, 1, ink);
      box(x - spacing, y + 1, 2, 2, ink);
      box(x + spacing - 1, y + 1, 2, 2, ink);
      box(x - spacing - 3, y + 3, 3, 1, "#ff7e9a");
      box(x + spacing + 1, y + 3, 3, 1, "#ff7e9a");
      box(x - 1, y + 3, 3, 1, ink);
      box(x - 2, y + 4, 1, 1, ink);
      box(x + 2, y + 4, 1, 1, ink);
      return;
    }
    const blink = studyFrame === 1 || sleeping;
    box(x - spacing, y + (blink ? 1 : 0), 2, blink ? 1 : 3, ink);
    box(x + spacing - 1, y + (blink ? 1 : 0), 2, blink ? 1 : 3, ink);
    box(x - spacing - 2, y + 3, 3, 1, colors.blush);
    box(x + spacing, y + 3, 3, 1, colors.blush);
    box(x - 1, y + 3, 3, 1, ink);
    box(x, y + 4, 1, 1, ink);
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
  const polygon = (vertices: readonly (readonly [number, number])[], color: string) => {
    const top = Math.min(...vertices.map(([, y]) => y));
    const bottom = Math.max(...vertices.map(([, y]) => y));
    for (let y = top; y < bottom; y++) {
      const scan = y + 0.5;
      const intersections = vertices.flatMap(([x, start], index) => {
        const [endX, end] = vertices[(index + 1) % vertices.length];
        return (start <= scan && scan < end) || (end <= scan && scan < start)
          ? [x + (endX - x) * (scan - start) / (end - start)] : [];
      }).sort((a, b) => a - b);
      for (let index = 0; index + 1 < intersections.length; index += 2) {
        const left = Math.ceil(intersections[index] - 0.5);
        const right = Math.ceil(intersections[index + 1] - 0.5);
        box(left, y, right - left, 1, color);
      }
    }
  };
  const spark = (x: number, y: number, color: string) => {
    box(x, y - 2, 1, 5, color);
    box(x - 2, y, 5, 1, color);
  };
  if (!perched) oval(20, 29, 13, 2, "#121f36");
  switch (tier) {
    case 0:
      if (grape) {
        crown(20, 7);
        for (const [x, y] of [[13, 12], [21, 10], [28, 13], [14, 19], [25, 19], [19, 24], [23, 25]]) {
          fruit(x, y, 5, 5, colors.grape);
        }
        face();
      } else {
        fruit(20, 18, 12, 10, colors.tomato);
        crown(20, 9);
        face();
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
      face();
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
      face();
      break;
    case 3:
      fruit(20, 18, 12, 10, ["#6d4537", "#85573d", "#c28b58"]);
      oval(20, 17, 10, 8, "#c1d88b");
      oval(20, 17, 9, 7, colors.kiwi[1]);
      oval(20, 17, 4, 5, colors.kiwi[2]);
      for (const [x, y] of [[15, 13], [18, 11], [23, 12], [26, 14], [14, 19], [25, 20], [17, 23], [22, 23]]) {
        box(x, y, 1, 1, colors.ink);
      }
      face();
      break;
    case 4:
      fruit(20, 18, 9, 10, colors.pineapple);
      rows(1, [[19,20],[19,21],[16,22],[15,24],[13,26],[14,25],[15,24],[17,22]], colors.leaf);
      rows(2, [[20,20],[19,21],[16,22],[17,22],[18,21]], colors.leafLight);
      for (const [x, y] of [[15, 12], [20, 11], [24, 13], [14, 23], [20, 25], [25, 23]]) {
        box(x, y, 2, 2, colors.pineapple[0]);
      }
      face();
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
      face();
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
      face();
      break;
    case 7:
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
      face();
      break;
    case 8: // Moonlit Lotus
      if (!scene) {
        oval(21, 10, 7, 7, "#e2e7fb");
        oval(24, 8, 6, 6, "#31416f");
      }
      oval(20, 26, 13, 3, "#478685");
      polygon([[7,15],[14,17],[20,23],[26,17],[33,15],[29,24],[23,27],[16,27],[11,23]], "#b6acd8");
      polygon([[11,11],[18,16],[20,12],[22,16],[29,11],[29,19],[25,24],[16,24],[11,19]], "#fcf1fc");
      polygon([[15,18],[20,12],[25,18],[23,24],[17,24]], "#ddd8f6");
      face();
      break;
    case 9: // Golden Apple
      fruit(15, 18, 8, 9, ["#975523","#e8a734","#fff08c"]);
      fruit(24, 18, 8, 9, ["#975523","#edab37","#ffe17a"]);
      oval(20, 19, 9, 7, "#f2bb45");
      box(18, 6, 3, 5, "#805234");
      polygon([[20,9],[22,5],[28,4],[26,8]], "#85b985");
      spark(31, 9, "#fff7b7");
      face();
      break;
    case 10: // Astral fruit
      polygon([[20,3],[24,12],[35,13],[27,20],[29,28],[20,24],[11,28],[13,20],[5,13],[16,12]], "#7764b4");
      polygon([[20,5],[23,14],[31,14],[25,19],[27,25],[20,22],[13,25],[15,19],[9,14],[17,14]], "#cbb0f4");
      polygon([[20,5],[23,14],[31,14],[22,17],[17,14]], "#f1dfff");
      face();
      spark(7, 7, "#caf8ff");
      break;
    case 11: // Ambrosia
      oval(20, 23, 13, 4, "#92727e");
      oval(20, 22, 12, 3, "#e9bbad");
      polygon([[10,21],[11,15],[15,10],[22,9],[28,12],[31,20],[27,23],[14,23]], "#edc888");
      polygon([[14,14],[17,10],[25,10],[28,14],[26,17],[22,16],[19,18],[15,17]], "#fff0ce");
      fruit(22, 8, 3, 3, colors.tomato);
      spark(31, 8, "#ffdc9d");
      face();
      break;
    case 12: // Elixir
      polygon([[15,7],[25,7],[25,13],[31,21],[29,26],[11,26],[9,21],[15,13]], "#737fba");
      polygon([[17,8],[23,8],[23,14],[29,21],[27,25],[13,25],[11,21],[17,14]], "#c9e8fb");
      polygon([[12,19],[20,17],[28,19],[28,23],[25,25],[15,25],[12,23]], "#a880df");
      box(15, 4, 10, 4, "#be8766");
      box(14, 19, 2, 2, "#ebd7ff");
      face();
      break;
    case 13: // Yggdrasil
      polygon([[17,13],[22,13],[23,23],[28,27],[20,25],[13,28],[16,23]], "#9f6954");
      box(20, 14, 2, 10, "#db9f6d");
      fruit(13, 13, 7, 6, ["#376d68","#539c79","#99d399"]);
      fruit(26, 12, 7, 6, ["#376d68","#539c79","#99d399"]);
      fruit(20, 8, 8, 6, ["#3a7969","#6bb68a","#c4e4a3"]);
      face();
      break;
    case 14: // Celestial Dew
      polygon([[20,3],[24,10],[30,18],[31,22],[28,27],[23,29],[16,28],[11,25],[9,20],[12,15]], "#728bab");
      polygon([[20,5],[23,11],[28,18],[29,22],[25,27],[18,27],[13,25],[11,21],[13,16]], "#c4e7ed");
      polygon([[20,6],[18,13],[14,18],[13,23],[12,20],[14,15]], "#f6ffff");
      spark(30, 10, "#f2f6ff");
      face();
      break;
    case 15: // Quintessence
      polygon([[20,3],[31,9],[34,20],[25,27],[15,27],[6,20],[9,9]], "#56539b");
      polygon([[20,5],[29,11],[25,25],[15,25],[11,11]], "#a6b5fa");
      polygon([[20,5],[29,11],[20,16],[11,11]], "#f0dafa");
      polygon([[20,16],[29,11],[32,19],[25,25],[20,24]], "#7788d6");
      face();
      break;
    case 16: // Astrum
      oval(20, 15, 11, 11, "#456e9e");
      oval(20, 14, 9, 9, "#84d7ef");
      polygon([[21,7],[17,15],[21,13],[19,20],[26,11],[21,12]], "#e8faff");
      rows(17, [[30,34],[26,34],[23,31],[18,28],[12,24],[8,18],[5,14],[5,10]], "#8ac2e9");
      spark(8, 10, "#d2efff");
      face();
      break;
    case 17: // Empyreum
      oval(20, 23, 15, 5, "#b19cc9");
      oval(11, 22, 6, 3, "#e4d6ef");
      oval(29, 21, 6, 3, "#e4d6ef");
      polygon([[8,19],[11,15],[14,15],[14,10],[20,4],[26,10],[26,15],[29,15],[32,19],[28,23],[12,23]], "#f7e5d4");
      box(17, 11, 6, 10, "#bd99ae");
      box(18, 11, 4, 9, "#efd2c5");
      face();
      break;
    case 18: // Aeternitas
      oval(13, 17, 9, 7, "#8c70bb");
      oval(27, 17, 9, 7, "#8c70bb");
      oval(13, 16, 8, 5, "#e3b7ed");
      oval(27, 16, 8, 5, "#ccacfa");
      oval(12, 16, 4, 3, "#584170");
      oval(28, 16, 4, 3, "#584170");
      polygon([[12,12],[17,12],[27,22],[23,23]], "#f4d6fa");
      polygon([[25,12],[29,12],[17,23],[13,21]], "#b69bec");
      spark(20, 7, "#f6e5ff");
      face();
      break;
    case 19: // Calix
      polygon([[6,9],[34,9],[33,17],[27,21],[24,21],[24,24],[29,26],[29,29],[11,29],[11,26],[16,24],[16,21],[13,21],[7,17]], "#9c713d");
      polygon([[8,11],[12,11],[13,18],[10,17]], "#fff1b1");
      polygon([[28,11],[32,11],[30,17],[27,18]], "#fff1b1");
      polygon([[11,8],[29,8],[27,18],[22,22],[22,25],[27,27],[13,27],[18,25],[18,22],[13,18]], "#f8d781");
      box(12, 8, 16, 3, "#fff3bf");
      polygon([[20,2],[22,5],[20,8],[18,5]], "#a5ebea");
      spark(33, 5, "#fff4c1");
      face();
      break;
    case 20: // Lumen Prima — platinum prism with a detached, luminous shard
      polygon([[20,5],[27,10],[32,19],[30,24],[20,30],[10,24],[8,19],[13,10]], "#6777a5");
      polygon([[20,6],[26,10],[31,18],[28,23],[20,28],[11,23],[9,18],[14,10]], "#c5dcf5");
      polygon([[20,6],[17,13],[10,17],[14,10]], "#f4ffff");
      polygon([[20,6],[26,10],[31,18],[24,14]], "#9cb6e5");
      polygon([[10,17],[17,13],[24,14],[30,18],[25,23],[15,23]], "#e9f5ff");
      polygon([[15,23],[25,23],[20,28]], "#fffdf1");
      polygon([[10,19],[15,23],[20,28],[11,23]], "#a6c5e7");
      polygon([[25,23],[30,18],[28,23],[20,28]], "#91a4d7");
      polygon([[20,7],[24,14],[20,13]], "#aed1ef");
      box(17, 6, 7, 2, "#ffd586");
      box(17, 6, 3, 1, "#fffadd");
      polygon([[20,0],[24,3],[20,6],[16,3]], "#40aabf");
      box(19, 1, 3, 3, "#83f2ef");
      box(19, 1, 1, 2, "#f6ffff");
      spark(30, 7, "#fff7c5");
      face();
      break;
    case 21: // Astrolabium — globe inside a tilted brass armillary ring
      box(18, 21, 5, 6, "#a45f42");
      box(19, 22, 2, 4, "#ffca69");
      box(14, 26, 13, 3, "#985639");
      box(15, 26, 11, 2, "#ffd57c");
      box(17, 25, 7, 2, "#ffedac");
      oval(20, 13, 12, 11, "#ad6538");
      oval(20, 12, 11, 10, "#f3b354");
      oval(20, 13, 9, 9, "#584066");
      box(19, 1, 3, 3, "#ffda7e");
      box(19, 1, 2, 1, "#fff5c3");
      box(9, 7, 2, 4, "#fff0a1");
      fruit(20, 13, 8, 8, ["#406b9f","#67cce2","#bef9ef"]);
      polygon([[4,17],[10,13],[10,16],[6,19],[9,21],[18,20],[27,15],[33,10],[32,8],[29,8],[29,6],[35,6],[37,9],[34,14],[23,21],[12,24],[6,23],[4,21]], "#9a5537");
      polygon([[5,17],[9,14],[9,16],[6,19],[9,21],[18,19],[27,15],[34,9],[32,7],[35,7],[36,10],[32,14],[23,20],[13,23],[7,22],[5,20]], "#ffce69");
      box(9, 21, 6, 1, "#fff3b4");
      box(15, 20, 4, 1, "#fff3b4");
      box(10, 18, 2, 3, "#ba713b");
      box(11, 19, 3, 2, "#ffc964");
      box(19, 23, 2, 3, "#ffdf88");
      face();
      break;
    case 22: { // Sea of Stars — a spreading crown with star fruit and tidal roots
      const bark = "#84577b";
      const wood = "#e5a478";
      const sap = "#ffdaa0";
      // Leave sky between the side limbs and the trunk.
      polygon([[8,13],[13,13],[14,16],[17,17],[17,10],[23,10],[23,17],[27,15],[29,12],
        [32,13],[30,17],[26,20],[26,24],[28,26],[32,28],[26,28],[22,26],[21,30],[19,30],
        [18,26],[14,28],[8,28],[14,25],[14,21],[10,18]], bark);
      polygon([[10,14],[13,15],[13,17],[18,18],[18,12],[22,12],[22,18],[27,16],[30,13],
        [29,16],[25,19],[24,24],[28,27],[22,25],[21,29],[19,29],[18,25],[12,28],[16,24],[16,20],[12,18]], wood);
      polygon([[15,18],[20,19],[26,17],[25,24],[20,26],[15,24]], sap);
      box(19, 16, 2, 3, sap);
      box(13, 26, 3, 1, "#ffe4aa");
      box(23, 25, 2, 1, "#ffe4aa");
      box(9, 28, 4, 1, "#73dbe0");
      box(19, 29, 2, 1, "#b3ecfb");
      box(27, 28, 5, 1, "#73dbe0");

      // From the moonlit rim down to the indigo underside of the leaves.
      const leaves = ["#433c78", "#5257ad", "#397cc1", "#39b7be", "#7ce2cc", "#cbffda"];
      const canopy = [
        "..............444444...............",
        "............4555444444.............",
        "...........455444333334............",
        "..........45443333323334...........",
        "..........44333222222334..4444.....",
        ".....444..433222212222344554443....",
        "...45544443322211111222444433334...",
        "..4544433332111111111223333322234..",
        "..4433332211111444441122222111123..",
        ".4433322222114455544331222111111...",
        ".33222222111444333333321111100334..",
        ".322211111143333222222310002223334.",
        "..2111110033322222111122..22112223.",
        ".4441100...221111111111....1111111.",
        "333322......0011111000......00110..",
        ".2111..............................",
      ];
      canopy.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          if (row[x] !== ".") box(3 + x, 1 + y, 1, 1, leaves[Number(row[x])]);
        }
      });
      for (const [x, y] of [[9,10],[20,5],[30,9]]) {
        spark(x, y, "#ffde79");
        box(x, y - 1, 1, 3, "#fff5be");
        box(x, y, 1, 1, "#fffde3");
      }
      for (const [x, y] of [[6,13],[14,8],[17,12],[24,7],[26,10],[33,14]]) box(x, y, 1, 1, "#dbfbff");
      face();
      break;
    }
    case 23: // Oceanus — a breaking wave around a small pearl
      oval(21, 16, 13, 12, "#315185");
      oval(21, 15, 12, 11, "#387eb3");
      oval(21, 15, 10, 9, "#5ac1da");
      polygon([[6, 13],[8, 8],[14, 4],[20, 2],[26, 4],[30, 7],[32, 12],[26, 8],[20, 8],[22, 11],[21, 13],[17, 11],[13, 12],[10, 16],[7, 16]], "#72cfe8");
      polygon([[6, 12],[8, 8],[14, 4],[20, 2],[25, 3],[30, 7],[24, 5],[18, 6],[21, 9],[21, 11],[17, 9],[13, 10],[10, 14],[7, 14]], "#edfaff");
      box(6, 17, 2, 2, "#b3f1f6");
      box(12, 13, 2, 2, "#e3fcff");
      box(19, 10, 2, 2, "#e3fcff");
      box(20, 11, 2, 2, "#e3fcff");
      box(18, 12, 3, 1, "#e3fcff");
      box(28, 6, 2, 2, "#b3f1f6");
      fruit(12, 21, 5, 5, ["#30719c", "#9aeeea", "#f1fffc"]);
      polygon([[6, 21],[11, 24],[15, 24],[19, 21],[23, 20],[28, 22],[34, 18],[32, 24],[26, 28],[17, 29],[11, 27]], "#3279b4");
      polygon([[6, 21],[12, 24],[16, 23],[20, 20],[24, 20],[28, 22],[33, 19],[31, 23],[27, 25],[23, 22],[20, 23],[16, 27],[10, 26]], "#7ae0ee");
      polygon([[6, 20],[11, 23],[15, 23],[19, 20],[24, 20],[27, 23],[23, 22],[20, 22],[16, 25],[10, 25]], "#e6fcff");
      face();
      break;
    case 24: // Elysium — layered pink petals framing a golden bud
      for (const side of [-1, 1]) {
        const petal = (points: number[][], ink: string) =>
          polygon(points.map(([x, y]) => [20 + x * side, y] as const), ink);
        petal([[1, 22],[7, 9],[12, 6],[14, 12],[13, 20],[7, 25]], "#a06088");
        petal([[4, 21],[8, 11],[12, 8],[12, 17],[10, 21]], "#f6afbe");
      }
      polygon([[20, 3],[28, 11],[30, 17],[27, 23],[20, 28],[13, 23],[10, 17],[12, 11]], "#ce8292");
      polygon([[20, 5],[27, 12],[29, 17],[25, 23],[20, 26],[14, 22],[11, 16],[14, 10]], "#ffe4b5");
      polygon([[20, 5],[17, 14],[12, 15],[14, 11]], "#fff9d7");
      for (const side of [-1, 1]) {
        polygon([[20, 28],[20 + side * 10, 26],[20 + side * 17, 18],[20 + side * 11, 17],[20 + side * 6, 19]], "#af6a93");
        polygon([[20, 26],[20 + side * 9, 24],[20 + side * 16, 18],[20 + side * 9, 18],[20 + side * 6, 20]], "#f09fbb");
        box(side === 1 ? 30 : 6, 18, 5, 1, "#ffdbcb");
      }
      oval(20, 5, 4, 2, "#dc8b48");
      box(18, 2, 5, 4, "#ffd170");
      box(18, 3, 3, 2, "#fffac6");
      face();
      break;
    case 25: // Chronos — amber sand in an hourglass
      for (const x of [9, 29]) {
        box(x, 6, 3, 20, "#95513c");
        box(x, 7, 1, 18, "#f2b85e");
        polygon([[x + 1, 11],[x + 4, 15],[x + 1, 19],[x - 2, 15]], "#b2693b");
        box(x, 14, 2, 2, "#ffe090");
      }
      polygon([[12, 6],[29, 6],[28, 11],[23, 15],[29, 20],[29, 25],[12, 25],[12, 20],[18, 15],[13, 11]], "#8f87ae");
      polygon([[13, 6],[28, 6],[27, 11],[22, 15],[28, 20],[28, 25],[13, 25],[13, 20],[19, 15],[14, 11]], "#dae7f6");
      polygon([[15, 9],[26, 9],[21, 15],[20, 15]], "#ec9a47");
      box(16, 9, 7, 1, "#ffd777");
      box(20, 14, 1, 5, "#e09b45");
      oval(20, 22, 7, 5, "#ffca6c");
      box(16, 18, 5, 1, "#ffea99");
      for (const y of [3, 25]) {
        box(7, y, 27, 4, "#965636");
        box(8, y, 25, 3, "#e9a246");
        box(9, y, 18, 2, "#ffdf8b");
        box(10, y, 6, 1, "#fff3c2");
      }
      polygon([[20, 0],[24, 4],[20, 8],[16, 4]], "#d7813d");
      box(19, 2, 3, 3, "#fff0a3");
      face();
      break;
    case 26: // Monad — two interlocking tetrahedra
      polygon([[20, 1],[26, 9],[35, 9],[30, 16],[34, 24],[25, 24],[20, 30],[15, 24],[6, 24],[10, 16],[5, 9],[14, 9]], "#74518e");
      polygon([[20, 3],[25, 10],[33, 10],[28, 16],[32, 23],[24, 23],[20, 28],[16, 23],[8, 23],[12, 16],[7, 10],[15, 10]], "#c397e7");
      polygon([[20, 3],[25, 10],[15, 10]], "#ffdef5");
      polygon([[7, 10],[15, 10],[12, 16]], "#f5c9f5");
      polygon([[25, 10],[33, 10],[28, 16]], "#ab7ecf");
      polygon([[15, 10],[25, 10],[29, 16],[25, 22],[15, 22],[11, 16]], "#eac6f2");
      polygon([[15, 10],[25, 10],[17, 13],[12, 14]], "#fff1fe");
      polygon([[16, 22],[24, 22],[20, 28]], "#a37dcc");
      polygon([[20, 22],[24, 22],[20, 28]], "#f7c8ed");
      spark(31, 5, "#fff5bd");
      face();
      break;
    case 27: // Apeiron — a dark core and a luminous accretion arc
      oval(19, 16, 13, 12, "#512549");
      oval(19, 15, 12, 11, "#af416e");
      oval(19, 15, 11, 10, "#311d49");
      oval(19, 15, 9, 8, "#221832");
      rows(5,[[16, 22],[13, 16],[11, 13],[10, 11],[9, 10]], "#ffaf78");
      polygon([[7, 18],[3, 22],[3, 25],[7, 26],[16, 26],[27, 22],[36, 15],[37, 10],[33, 8],[29, 8],[31, 11],[34, 11],[32, 14],[24, 19],[14, 22],[6, 23]], "#bb486a");
      polygon([[6, 20],[5, 23],[12, 23],[22, 20],[31, 15],[35, 11],[32, 9],[36, 10],[35, 14],[29, 19],[20, 23],[11, 25],[5, 25],[4, 23]], "#ff9469");
      polygon([[8, 23],[15, 22],[24, 19],[31, 15],[25, 20],[16, 23],[8, 24]], "#fff0a5");
      spark(31, 5, "#ffe49f");
      face();
      break;
    case 28: // Absolutum — pearl beneath a five-point diadem
      oval(20, 22, 12, 6, "#b47962");
      oval(20, 21, 11, 6, "#fff1dc");
      polygon([[5, 9],[11, 14],[12, 7],[16, 12],[20, 3],[24, 12],[28, 7],[29, 14],[35, 9],[31, 21],[25, 19],[15, 19],[9, 21]], "#a86a40");
      polygon([[7, 12],[12, 16],[13, 10],[16, 14],[20, 6],[24, 14],[27, 10],[28, 16],[33, 12],[30, 19],[26, 17],[14, 17],[10, 19]], "#f3ba50");
      polygon([[11, 16],[17, 14],[20, 8],[23, 14],[29, 16],[24, 16],[20, 18],[16, 16]], "#fff1a3");
      polygon([[20, 10],[24, 15],[20, 20],[16, 15]], "#875390");
      polygon([[20, 12],[22, 15],[20, 18],[18, 15]], "#e4baff");
      for (const [x, y] of [[5, 9],[12, 6],[20, 3],[28, 6],[35, 9]]) {
        oval(x, y, 2, 2, "#d98d43");
        box(x - 1, y - 1, 2, 2, "#ffed9a");
      }
      box(12, 27, 17, 2, "#dc9f46");
      box(13, 27, 10, 1, "#ffdf85");
      face();
      break;
    case 29: // Calix Omnium — the first chalice filled with a spiral galaxy
      for (const x of [9, 31]) {
        oval(x, 13, 6, 6, "#ab653b");
        oval(x, 13, 5, 5, "#ffca65");
        oval(x, 13, 3, 4, "#4b3961");
        box(x - 2, 8, 4, 1, "#fff1a7");
      }
      polygon([[9, 6],[32, 6],[31, 16],[27, 21],[23, 23],[23, 25],[29, 27],[29, 29],[12, 29],[12, 27],[18, 25],[18, 23],[14, 21],[10, 16]], "#995537");
      polygon([[10, 6],[31, 6],[30, 16],[26, 20],[22, 22],[22, 25],[28, 27],[28, 28],[13, 28],[13, 27],[19, 25],[19, 22],[15, 20],[11, 16]], "#f3b84d");
      polygon([[11, 8],[30, 8],[28, 18],[24, 21],[17, 21],[13, 18]], "#493668");
      polygon([[12, 8],[28, 8],[27, 14],[20, 16],[14, 15]], "#6554a4");
      oval(20, 11, 6, 2, "#a789d6");
      box(17, 10, 7, 2, "#ffd38e");
      box(19, 10, 3, 2, "#fff6c5");
      box(14, 12, 4, 1, "#e7bcec");
      box(23, 9, 4, 1, "#e7bcec");
      box(8, 5, 25, 3, "#c98038");
      box(9, 5, 23, 2, "#ffdc7b");
      box(11, 5, 9, 1, "#fff4b4");
      box(14, 11, 2, 1, "#fff8c2");
      box(24, 12, 2, 1, "#fff8c2");
      box(19, 22, 3, 3, "#74d6e4");
      box(15, 26, 6, 1, "#ffe7a4");
      spark(20, 2, "#fff1a7");
      spark(33, 4, "#9cf3ef");
      face();
      break;
  }
  afterBody?.();
  if (fire) {
    // Keep the review streak clear of the silhouette and the equipment grips.
    const x = tier === 10 || tier === 22 ? 34 : 0;
    const y = tier === 28 ? 20 : 0;
    for (const [dy, start, width] of [[0,2,1],[1,2,2],[2,2,3],[3,2,3],[4,0,6],[5,0,6],[6,0,6],[7,1,4]]) {
      box(x + start, y + dy, width, 1, "#ea6041");
    }
    box(x, y + 3, 1, 1, "#ea6041");
    box(x + 3, y + 3, 1, 2, "#ffae45");
    box(x + 1, y + 5, 4, 2, "#ffae45");
    box(x + 2, y + 6, 2, 2, "#fff19a");
  }
  if (sleeping) {
    box(3, 29, 34, 3, "#62485d");
    box(9, 25, 21, 4, "#7589b5");
    box(11, 24, 17, 2, "#acbae0");
    box(28, 10, 4, 1, "#dce8ff");
    box(30, 11, 1, 1, "#dce8ff");
    box(28, 12, 4, 1, "#dce8ff");
    if (studyFrame === 1) {
      box(33, 4, 4, 1, "#a9c9ef");
      box(35, 5, 1, 1, "#a9c9ef");
      box(33, 6, 4, 1, "#a9c9ef");
    }
  } else if (studyFrame !== undefined) {
    box(3, 29, 34, 3, "#62485d");
    box(8, 28, 24, 2, "#986b69");
    // Keep the book on the desk when the face sits low in the sprite.
    const pageTop = tier >= 20 ? Math.max(22, fruitFace(tier, grape)[1] + 5) : 22;
    const offset = pageTop > 24 ? 1 : 0;
    box(11, 25 + offset, 8, 4 - offset, "#405c99");
    box(20, 25 + offset, 9, 4 - offset, "#405c99");
    box(12, 24 + offset, 7, 4 - offset, "#e5cfaa");
    box(20, 24 + offset, 8, 4 - offset, "#f4e2be");
    box(19, 25 + offset, 1, 4 - offset, "#9a795f");
    if (studyFrame === 1) {
      box(20, pageTop, 3, 26 + offset - pageTop, "#fff1d2");
      box(23, pageTop + 1, 3, 2, "#fff1d2");
    } else {
      box(13, 26 + offset, 4, 1, "#ac8c78");
      box(21, 26 + offset, 5, 1, "#ba9b7a");
    }
  }
  if (angry) {
    const [x, y] = fruitFace(tier, grape);
    const px = x + 9;
    const py = y - 10;
    const anger = "#f65379";
    for (const [dx, dy] of [[0,0],[1,1],[1,2],[3,1],[4,0],[1,4],[0,5],[3,3],[3,4],[4,5]]) {
      box(px + dx, py + dy, 1, 1, anger);
    }
  }

}
