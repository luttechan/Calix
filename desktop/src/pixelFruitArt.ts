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
  [20, 18, 4], [20, 12, 3], [20, 20, 3], [22, 16, 4], [20, 17, 4],
  [20, 22, 3], [20, 16, 4], [19, 16, 3], [20, 22, 4], [20, 17, 4],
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
    const [x, y, spacing] = fruitFace(tier, grape);
    if (crying) {
      const left = x - spacing;
      const right = x + spacing;
      box(left - 2, y, 2, 1, colors.ink);
      box(left, y - 1, 2, 1, colors.ink);
      box(right - 2, y - 1, 2, 1, colors.ink);
      box(right, y, 2, 1, colors.ink);
      box(x - 1, y + 3, 3, 1, colors.ink);
      box(x - 2, y + 4, 5, 2, colors.ink);
      box(x - 1, y + 5, 3, 1, "#ee8794");
      for (const cheek of [left - 2, right + 1]) {
        box(cheek, y + 1, 2, 4, "#91cef1");
        box(cheek, y + 1, 1, 3, "#e1f9ff");
        box(cheek - 1, y + 6, 2, 2, "#a0dbff");
      }
      return;
    }
    if (angry) {
      box(x - spacing - 1, y - 1, 2, 1, colors.ink);
      box(x - spacing + 1, y, 2, 1, colors.ink);
      box(x + spacing, y - 1, 2, 1, colors.ink);
      box(x + spacing - 2, y, 2, 1, colors.ink);
      box(x - spacing, y + 1, 2, 2, colors.ink);
      box(x + spacing - 1, y + 1, 2, 2, colors.ink);
      box(x - spacing - 3, y + 3, 3, 1, "#ff7e9a");
      box(x + spacing + 1, y + 3, 3, 1, "#ff7e9a");
      box(x - 1, y + 3, 3, 1, colors.ink);
      box(x - 2, y + 4, 1, 1, colors.ink);
      box(x + 2, y + 4, 1, 1, colors.ink);
      return;
    }
    const blink = studyFrame === 1 || sleeping;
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
    case 20: // Lumen Prima
      polygon([[20,2],[25,8],[31,18],[29,25],[20,30],[11,25],[9,18],[15,8]], "#708bbc");
      polygon([[20,5],[28,18],[25,24],[20,28],[14,23],[12,18]], "#cfddf8");
      polygon([[20,5],[20,14],[12,18]], "#f2fbff");
      polygon([[20,14],[28,18],[25,24],[20,28]], "#a3bee7");
      box(19, 3, 3, 4, "#91e4e9");
      spark(31, 8, "#e8faff");
      face();
      break;
    case 21: // Astrolabium
      oval(20, 13, 12, 11, "#b47743");
      oval(20, 13, 10, 9, "#f4d184");
      oval(20, 13, 8, 8, "#342d47");
      fruit(20, 12, 7, 6, ["#5e79a6","#7ec9e9","#d5f8f6"]);
      polygon([[4,17],[14,18],[33,8],[36,9],[28,16],[13,22],[4,20]], "#efc379");
      box(18, 22, 4, 5, "#c99255");
      box(13, 27, 14, 2, "#ffe2a0");
      face();
      break;
    case 22: // Sea of Stars
      polygon([[20,7],[26,7],[23,12],[22,18],[25,25],[21,25],[18,23],[17,13]], "#6186ae");
      polygon([[17,17],[11,15],[8,7],[5,5],[7,11],[8,17],[15,20],[18,23]], "#86bdcd");
      polygon([[22,16],[27,12],[27,7],[31,4],[29,11],[29,14],[25,17],[24,21]], "#ace5db");
      polygon([[14,20],[17,18],[22,18],[26,22],[21,26],[15,25]], "#cbd1f4");
      box(20, 12, 2, 6, "#b3edeb");
      for(const [x,y,z] of [[16,23,4],[20,25,6],[24,23,5]]){
        for(let i=0;i<z;i++) box(x+Math.round(Math.sin(i*.5+x)),y+i,1,1,i%2 ? "#84d9d8" : "#d7c2f4");
      }
      for (const [x,y] of [[6,5],[24,7],[31,4],[11,14]]) spark(x,y,"#ffe3aa");
      face();
      break;
    case 23: // Oceanus
      oval(21, 16, 13, 12, "#365b9e");
      oval(21, 15, 11, 10, "#54a9cb");
      polygon([[9,16],[12,9],[18,6],[25,6],[30,11],[26,11],[24,9],[19,9],[15,13],[14,16]], "#e0f7fa");
      polygon([[8,19],[13,17],[19,20],[22,22],[25,20],[30,19],[33,21],[30,25],[25,24],[20,27],[15,24],[9,24]], "#a1dce6");
      fruit(14, 20, 4, 4, ["#448aaa","#86d1d7","#e5fae8"]);
      face();
      break;
    case 24: // Elysium
      polygon([[20,4],[26,9],[31,9],[34,18],[29,25],[20,28],[11,25],[6,18],[9,9],[14,9]], "#996b98");
      polygon([[20,6],[27,12],[27,21],[23,25],[17,25],[13,21],[13,12]], "#ffe5b8");
      polygon([[8,15],[14,17],[20,24],[26,17],[32,15],[29,24],[20,28],[11,24]], "#d7a5bd");
      box(19, 5, 3, 3, "#fffaf0");
      face();
      break;
    case 25: // Chronos
      box(10, 4, 20, 4, "#c49060");
      box(11, 5, 18, 2, "#ffe6b5");
      box(11, 7, 3, 18, "#b37a5a");
      box(26, 7, 3, 18, "#b37a5a");
      polygon([[14,8],[26,8],[24,13],[21,16],[25,21],[26,25],[14,25],[15,21],[19,16],[16,13]], "#dfd9ef");
      polygon([[16,10],[24,10],[21,14],[20,18],[24,23],[16,23],[20,18],[19,14]], "#ecb66e");
      box(10, 26, 20, 3, "#b98457");
      face();
      break;
    case 26: // Monad
      polygon([[20,3],[33,9],[28,23],[20,29],[11,23],[6,9]], "#8b75b6");
      polygon([[20,5],[28,12],[27,21],[20,26],[13,21],[12,12]], "#e3c9f4");
      polygon([[20,5],[28,12],[20,15],[12,12]], "#fff0fd");
      polygon([[20,23],[28,17],[27,21],[20,26],[13,21]], "#b49be3");
      spark(32, 8, "#e9d7ff");
      face();
      break;
    case 27: // Apeiron
      oval(19, 16, 12, 11, "#564170");
      oval(19, 16, 9, 8, "#211c38");
      polygon([[4,21],[8,19],[13,21],[24,18],[32,13],[35,13],[34,17],[27,21],[15,25],[7,24]], "#bd808c");
      polygon([[9,23],[19,21],[29,17],[34,15],[32,18],[24,22]], "#f7b6a0");
      spark(27, 7, "#ead8f8");
      face();
      break;
    case 28: // Absolutum
      polygon([[6,10],[11,12],[15,16],[20,5],[25,16],[29,12],[34,10],[32,25],[27,27],[13,27],[8,25]], "#aa7a46");
      polygon([[10,13],[15,18],[20,8],[25,18],[30,13],[28,24],[12,24]], "#f3d897");
      polygon([[20,6],[22,9],[20,13],[18,9]], "#e4f9ef");
      box(11, 24, 18, 3, "#fff0b8");
      face();
      break;
    case 29: // Calix Omnium
      polygon([[5,8],[35,8],[34,16],[28,20],[25,20],[24,24],[29,27],[29,29],[11,29],[11,27],[16,24],[15,20],[11,20],[6,16]], "#a67148");
      polygon([[8,10],[32,10],[29,16],[25,20],[22,22],[22,25],[27,27],[13,27],[18,25],[18,22],[13,20],[10,16]], "#dbab69");
      polygon([[10,11],[30,11],[26,20],[15,20]], "#414476");
      oval(20, 14, 7, 2, "#96a9e4");
      box(10, 8, 20, 2, "#fff0b4");
      spark(20, 4, "#d4f8f6");
      face();
      break;
  }
  afterBody?.();
  if (fire) {
    box(34, 11, 2, 7, "#eb785b");
    box(32, 15, 6, 4, "#eb785b");
    box(34, 15, 2, 4, "#facc66");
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
