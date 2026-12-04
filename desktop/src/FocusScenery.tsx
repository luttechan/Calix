import { useEffect, useRef } from "react";

export const focusScenes = [
  { id: "orchard", days: 1, name: "과수원", tint: "#498677" },
  { id: "city", days: 7, name: "별빛 도시", tint: "#8971ac" },
  { id: "commute", days: 14, name: "비 오는 통학길", tint: "#759aca" },
  { id: "river", days: 30, name: "달빛 강", tint: "#499ad0" },
  { id: "exam", days: 60, name: "기말 전날의 강의실", tint: "#cdac73" },
  { id: "overlook", days: 90, name: "소요산에서 내려다본 마을", tint: "#54ae9b" },
  { id: "library", days: 180, name: "해진 도서관", tint: "#d69d70" },
  { id: "lastclass", days: 240, name: "마지막 수업 뒤", tint: "#d68c9f" },
  { id: "temple", days: 365, name: "성배의 신전", tint: "#d8c38a" },
] as const;
export const oathScenes = [
  { id: "sealedArchive", rank: 1, name: "봉인된 서고", tint: "#b49cff" },
  { id: "starHall", rank: 2, name: "별의 회랑", tint: "#6ad7e5" },
  { id: "eternalTemple", rank: 3, name: "영원의 신전", tint: "#ffdfa1" },
] as const;
export const inventoryScenes = [...focusScenes, ...oathScenes];
type Scene = typeof inventoryScenes[number];
export type FocusScene = Scene["id"];

export function canEquipScene(scene: Scene, days: number, oathRank: number) {
  return "rank" in scene ? oathRank >= scene.rank : days >= scene.days;
}

const palettes = {
  orchard: ["#172b4c", "#76ab9c", "#234650", "#34675b", "#f1dba0"],
  city: ["#11182f", "#5f4f72", "#232944", "#323851", "#ffe1a2"],
  exam: ["#282d43", "#6b6679", "#343346", "#856b56", "#f0d18e"],
  overlook: ["#112643", "#72838a", "#2d4659", "#333f55", "#ffda9a"],
  library: ["#251829", "#684153", "#2f2339", "#7f4f44", "#ffd99e"],
  lastclass: ["#392a52", "#d47778", "#644367", "#99616e", "#ffd3a1"],
  temple: ["#131027", "#514875", "#28314d", "#78839d", "#ffe7b0"],
  sealedArchive: ["#171127", "#694e8b", "#322344", "#654b81", "#d7b9ff"],
  starHall: ["#11152f", "#36527d", "#223d62", "#6488b1", "#99f1ed"],
  eternalTemple: ["#1d152a", "#b58b7d", "#543c55", "#8e789d", "#ffe4a5"],
} as const;

type Point = [number, number];

function paintTransitScene(ctx: CanvasRenderingContext2D, scene: "commute" | "river", random: () => number) {
  const { width, height } = ctx.canvas;
  const rect = (color: string, x: number, y: number, width: number, height: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  };
  const polygon = (color: string, points: Point[]) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fill();
  };
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  const bands = scene === "commute" ? ["#192534", "#52676c", "#18212b"] : ["#19182f", "#454869", "#142837"];
  sky.addColorStop(0, bands[0]);
  sky.addColorStop(.61, bands[1]);
  sky.addColorStop(1, bands[2]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  if (scene === "commute") {
    for (let x = -3; x < width;) {
      const size = 13 + Math.floor(random() * 21);
      const roof = 63 + Math.floor(random() * 38);
      rect(x % 2 ? "#2c4148" : "#334a50", x, roof, size, 120 - roof);
      for (let y = roof + 8; y < 112; y += 7) {
        for (let col = x + 3; col < x + size - 1; col += 5) {
          if (random() < .23) rect(col % 3 ? "#79807a" : "#b59d77", col, y, 2, 2);
        }
      }
      x += size + 3;
    }
    polygon("#252d37", [[0, 113], [384, 113], [384, 216], [0, 216]]);
    polygon("#39494e", [[0, 138], [315, 119], [356, 121], [196, 216], [0, 216]]);
    polygon("#798680", [[0, 169], [330, 119], [339, 119], [0, 175]]);
    polygon("#777364", [[231, 216], [250, 216], [327, 155], [321, 156]]);
    polygon("#777364", [[339, 143], [344, 142], [357, 130], [354, 131]]);
    for (let i = 0; i < 92; i++) {
      const x = Math.floor(random() * width);
      const y = 124 + Math.floor(random() * 92);
      const sidewalk = x < 122 && y < 178;
      rect(sidewalk && i % 4 === 0 ? "#a78665" : i % 2 ? "#405359" : "#323d47",
        x, y, 2 + Math.floor(random() * (y - 110) / 8), 1);
    }
    // The light and shelter anchor the left sidewalk; the road opens to the right.
    polygon("#967c5460", [[81, 70], [104, 70], [151, 152], [28, 167]]);
    polygon("#a8834a40", [[83, 73], [100, 73], [129, 148], [54, 155]]);
    rect("#161f28", 27, 71, 112, 74);
    rect("#556d6c", 33, 78, 99, 53);
    rect("#496063", 36, 83, 93, 44);
    rect("#a58259", 39, 79, 89, 2);
    rect("#e9c58a", 43, 79, 28, 2);
    rect("#394d51", 82, 83, 4, 48);
    rect("#293b40", 33, 121, 99, 3);
    rect("#a48c69", 45, 121, 47, 2);
    rect("#233037", 48, 124, 3, 10);
    rect("#233037", 87, 124, 3, 10);
    rect("#d3bc92", 110, 92, 14, 23);
    rect("#506663", 112, 95, 10, 4);
    for (let y = 101; y <= 109; y += 3) rect("#7c8176", 112, y, 9, 1);
    rect("#738884", 23, 69, 120, 3);
    rect("#26363d", 23, 72, 120, 5);
    rect("#aeb8a4", 30, 76, 3, 69);
    rect("#aeb8a4", 132, 76, 3, 69);
    rect("#25343f", 160, 91, 2, 49);
    rect("#547475", 156, 85, 11, 11);
    rect("#b6bba1", 159, 88, 5, 2);
    for (const [x, y, color] of [[313, 115, "#dc976d"], [303, 116, "#dc976d"], [349, 112, "#e5c9a2"]] as const) {
      rect(color, x, y, 4, 2);
      rect("#9d775e", x - 1, y + 6, 3, 1);
      rect("#6d534c", x - 3, y + 9, 7, 1);
    }
    for (let i = 0; i < 95; i++) {
      const x = Math.floor(random() * width);
      const y = Math.floor(random() * height);
      const length = 2 + i % 5;
      const color = i % 5 ? "#a0bac34f" : "#c0d8d16b";
      if (x >= 24 && x <= 142 && y >= 73 && y <= 145) continue;
      for (let dy = 0; dy < length; dy++) rect(color, x - Math.floor(dy / 3), y + dy, 1, 1);
    }
    return;
  }

  for (let i = 0; i < 78; i++) {
    rect(i % 8 ? "#8589b1a0" : "#dad5ed", Math.floor(random() * width), 5 + Math.floor(random() * 94), 1, 1);
  }
  for (let y = -15; y <= 15; y++) {
    for (let x = -15; x <= 15; x++) {
      if (x * x + y * y <= 225 && (x - 7) ** 2 + (y + 5) ** 2 > 156) {
        rect(y > 8 ? "#aabddd" : "#e1edf1", 104 + x, 43 + y, 1, 1);
      }
    }
  }
  // Far willow banks frame the river, with the stone bridge entering from the right.
  polygon("#29384c", [[0, 92], [39, 92], [84, 106], [120, 111], [193, 112], [240, 109], [281, 96], [384, 100], [384, 120], [0, 118]]);
  polygon("#394861", [[0, 112], [62, 116], [126, 121], [221, 116], [312, 115], [384, 112], [384, 216], [0, 216]]);
  polygon("#233a4d", [[0, 131], [77, 130], [193, 138], [298, 128], [384, 136], [384, 216], [0, 216]]);
  for (let i = 0; i < 170; i++) {
    const y = 122 + Math.floor(random() * 94);
    const x = Math.floor(random() * width);
    const mirroredMoon = Math.abs(x - 105) < 8 + (y - 122) * .45;
    rect(mirroredMoon && i % 3 !== 0 ? (i % 4 ? "#7396ae" : "#a9bdce") : i % 2 ? "#425b72" : "#324d60",
      x, y, 1 + Math.floor(random() * (5 + (y - 122) / 6)), 1);
  }
  for (let x = 185; x < width; x++) {
    const arch = 28 * Math.sin((x - 185) / 199 * Math.PI);
    const top = Math.floor(139 - arch);
    const thickness = 8 + Math.floor(arch / 5);
    rect("#30354a", x, top, 1, thickness);
    rect("#73708a", x, top - 2, 1, 2);
    rect("#555671", x, top + 3, 1, 2);
    if (x % 8 === 0) rect("#42465e", x, top + 5, 1, 3);
    if (x % 17 === 0) {
      rect("#666780", x, top - 9, 2, 9);
      rect("#9693a2", x, top - 9, 3, 1);
    }
  }
  for (const [x, y] of [[218, 113], [351, 111]]) {
    rect("#9d9a9f", x, y, 2, 8);
    rect("#b9a582", x - 1, y - 4, 4, 4);
    rect("#f1dcb0", x, y - 3, 2, 3);
  }
  polygon("#1d3442", [[0, 166], [42, 164], [122, 186], [242, 193], [320, 170], [384, 169], [384, 216], [0, 216]]);
  polygon("#304858", [[0, 166], [42, 164], [122, 186], [242, 193], [320, 170], [384, 169], [384, 175], [320, 175], [243, 198], [122, 191], [42, 169], [0, 170]]);
  for (const [left, top] of [[11, 171], [48, 174], [323, 179], [356, 173]]) {
    for (let i = 0; i < 12; i++) {
      const x = left + Math.floor(random() * 20);
      const height = 3 + Math.floor(random() * 12);
      rect(i % 2 ? "#567975" : "#355c5e", x, top - height + i % 5, 1, height);
      if (i % 3 === 0) rect("#7a8d7b", x, top - height + i % 5 - 2, 2, 3);
    }
  }
}

export function FocusScenery({ scene }: { scene: FocusScene }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const width = 384;
    const height = 216;
    let seed = 319;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    if (scene === "commute" || scene === "river") {
      paintTransitScene(ctx, scene, random);
      return;
    }
    const [night, horizon, ridge, foreground, light] = palettes[scene];
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, night);
    sky.addColorStop(.64, horizon);
    sky.addColorStop(1, night);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = light;
    for (let i = 0; i < 95; i++) {
      ctx.globalAlpha = .22 + random() * .6;
      ctx.fillRect(Math.floor(random() * width), Math.floor(random() * 136), i % 11 ? 1 : 2, 1);
    }
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(275, 55, scene === "temple" ? 22 : 11, 0, Math.PI * 2);
    ctx.fill();

    if (scene === "city") {
      for (let x = -6; x < width;) {
        const size = 10 + Math.floor(random() * 18);
        const roof = 57 + Math.floor(random() * 74);
        ctx.fillStyle = x % 3 ? ridge : foreground;
        ctx.fillRect(x, roof, size, 147 - roof);
        for (let floor = roof + 7; floor < 143; floor += 7) {
          for (let column = x + 3; column < x + size - 1; column += 4) {
            if (random() < .45) {
              ctx.fillStyle = random() < .35 ? "#d6b8f3" : light;
              ctx.fillRect(column, floor, 2, 2);
            }
          }
        }
        x += size + 3;
      }
    } else {
      ctx.fillStyle = ridge;
      for (let x = 0; x < width; x++) {
        const peak = Math.floor(100 + 15 * Math.sin(x / 41) + 8 * Math.sin(x / 15));
        ctx.fillRect(x, peak, 1, 148 - peak);
      }
    }

    if (scene === "orchard") {
      for (let x = 30; x < width; x += 48) {
        ctx.fillStyle = foreground;
        ctx.fillRect(x - 12, 108, 24, 26);
        ctx.fillRect(x - 3, 127, 6, 17);
        ctx.fillStyle = light;
        ctx.fillRect(x + 4, 113, 2, 2);
      }
    }
    ctx.fillStyle = night;
    ctx.fillRect(0, 147, width, height - 147);
    for (let i = 0; i < 330; i++) {
      const y = 149 + Math.floor(random() * 65);
      const x = Math.floor(random() * width);
      const reflection = Math.abs(x - 275) < 8 + (y - 149) * .64;
      ctx.fillStyle = reflection ? light : (i % 3 ? foreground : ridge);
      ctx.globalAlpha = reflection ? .6 : .5;
      ctx.fillRect(x, y, 1 + Math.floor(random() * 12), 1);
    }
    ctx.globalAlpha = 1;

    if (scene === "overlook") {
      // Lanterns follow the valley roads. The foreground is the lookout.
      ctx.fillStyle = "#273e50";
      ctx.fillRect(0, 143, width, 29);
      for (let i = 0; i < 86; i++) {
        const x = 14 + Math.floor(random() * 358);
        const y = 129 + Math.floor(random() * 37);
        const span = 3 + i % 4;
        ctx.fillStyle = i % 2 ? "#394b60" : "#664e54";
        ctx.fillRect(x - 1, y - 2, span + 2, 2);
        ctx.fillRect(x, y, span, 3);
        ctx.fillStyle = light;
        ctx.fillRect(x + 1, y + 1, 1, 1);
      }
      ctx.fillStyle = "#1b2637";
      ctx.beginPath();
      ctx.moveTo(0, 181);
      ctx.lineTo(113, 164);
      ctx.lineTo(261, 169);
      ctx.lineTo(width, 187);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.fill();
      ctx.fillStyle = "#7f7482";
      ctx.fillRect(54, 166, 276, 3);
      for (let x = 59; x <= 324; x += 29) ctx.fillRect(x, 169, 3, 12);
    }

    if (scene === "library" || scene === "sealedArchive") {
      const sealed = scene === "sealedArchive";
      ctx.fillStyle = sealed ? night : "#271c2a";
      ctx.fillRect(0, 0, width, height);
      for (const x of [0, 48, 264, 312, 360]) {
        ctx.fillStyle = "#805b59";
        ctx.fillRect(x + 2, 20, 44, 125);
        ctx.fillStyle = "#342334";
        ctx.fillRect(x + 5, 24, 38, 118);
        for (const y of [49, 77, 105, 133]) {
          for (let offset = 5; offset < 40; offset += 4) {
            const size = 7 + Math.floor(random() * 13);
            ctx.fillStyle = ["#ad785c", "#866c82", "#63777a", "#c59264"][Math.floor(random() * 4)];
            ctx.fillRect(x + offset, y - size, 3, size);
          }
          ctx.fillStyle = "#977065";
          ctx.fillRect(x + 3, y, 42, 2);
        }
      }
      ctx.save();
      ctx.beginPath();
      ctx.arc(192, 67, 50, Math.PI, 0);
      ctx.lineTo(242, 137);
      ctx.lineTo(142, 137);
      ctx.closePath();
      ctx.clip();
      const sunset = ctx.createLinearGradient(0, 18, 0, 137);
      sunset.addColorStop(0, sealed ? "#30214f" : "#574a83");
      sunset.addColorStop(.78, sealed ? "#9e7dba" : "#d48877");
      sunset.addColorStop(1, sealed ? "#d5bfff" : "#ffca8d");
      ctx.fillStyle = sunset;
      ctx.fillRect(141, 16, 102, 122);
      ctx.fillStyle = "#574661";
      ctx.fillRect(190, 15, 4, 124);
      ctx.fillRect(140, 95, 105, 3);
      ctx.restore();
      ctx.fillStyle = "#46303d";
      ctx.fillRect(0, 151, width, height - 151);
      for (let y = 160; y < 216; y += 11) {
        ctx.fillStyle = "#68483f";
        ctx.fillRect(0, y, width, 1);
      }
      ctx.fillStyle = "#5e4052";
      ctx.fillRect(116, 155, 152, 31);
      ctx.fillStyle = "#bf8e6d";
      ctx.fillRect(116, 155, 152, 3);
      for (const x of [128, 253]) {
        ctx.fillStyle = "#f2ca86";
        ctx.fillRect(x, 144, 4, 10);
        ctx.fillRect(x - 3, 146, 10, 4);
      }
      if (sealed) {
        ctx.strokeStyle = light;
        ctx.beginPath();
        ctx.arc(192, 80, 23, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(192, 61);
        ctx.lineTo(209, 80);
        ctx.lineTo(192, 99);
        ctx.lineTo(175, 80);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = light;
        ctx.fillRect(189, 77, 6, 6);
      }
    }

    if (scene === "temple" || scene === "starHall" || scene === "eternalTemple") {
      // Concentric arches frame the carved cup above the sanctuary.
      const accents = scene === "temple" ? ["#393451", "#595473", "#77718c"] : [ridge, foreground, light];
      for (const [index, radius] of [119, 97, 75].entries()) {
        const color = accents[index];
        ctx.strokeStyle = color;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(192 - radius, 153);
        ctx.lineTo(192 - radius, 113);
        ctx.arc(192, 113, radius, Math.PI, 0);
        ctx.lineTo(192 + radius, 153);
        ctx.stroke();
      }
      for (const x of [48, 96, 280, 328]) {
        ctx.fillStyle = "#747b94";
        ctx.fillRect(x, 66, 8, 92);
        ctx.fillStyle = "#b5a7a5";
        ctx.fillRect(x + 1, 66, 2, 92);
        ctx.fillRect(x - 3, 61, 14, 5);
        ctx.fillRect(x - 3, 154, 14, 4);
      }
      ctx.fillStyle = "#2d3049";
      ctx.fillRect(0, 158, width, 58);
      for (let step = 0; step < 7; step++) {
        const half = 63 + step * 14;
        ctx.fillStyle = step % 2 ? "#555772" : "#494b67";
        ctx.fillRect(192 - half, 154 + step * 8, half * 2, 8);
      }
      ctx.fillStyle = light;
      ctx.fillRect(182, 79, 20, 3);
      ctx.fillRect(184, 82, 16, 5);
      ctx.fillRect(187, 87, 10, 3);
      ctx.fillRect(191, 90, 2, 9);
      ctx.fillRect(186, 99, 12, 2);
      if (scene !== "temple") {
        ctx.strokeStyle = light;
        const stars = [[127, 71], [145, 86], [171, 61], [192, 75], [219, 53], [242, 63], [259, 82]];
        ctx.beginPath();
        stars.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        ctx.globalAlpha = .58;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = light;
        for (const [x, y] of stars) {
          ctx.fillRect(x - 2, y, 5, 1);
          ctx.fillRect(x, y - 2, 1, 5);
        }
      }
    }

    if (scene === "exam") {
      const polygon = (color: string, points: [number, number][]) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        ctx.closePath();
        ctx.fill();
      };
      const room = ctx.createLinearGradient(0, 0, 0, height);
      room.addColorStop(0, "#25243a");
      room.addColorStop(.58, "#554054");
      room.addColorStop(1, "#302b42");
      ctx.fillStyle = room;
      ctx.fillRect(0, 0, width, height);
      polygon("#393246", [[0, 82], [384, 93], [384, 216], [0, 216]]);
      polygon("#4c3948", [[0, 120], [384, 106], [384, 216], [0, 216]]);
      polygon("#735052", [[125, 216], [213, 117], [225, 117], [292, 216]]);
      polygon("#b57259", [[184, 212], [281, 120], [299, 119], [245, 212]]);

      // Sunset behind the high windows. The rectangular mullions keep the room legible.
      const glass = ctx.createLinearGradient(0, 17, 0, 116);
      glass.addColorStop(0, "#5b4c73");
      glass.addColorStop(.47, "#b7707c");
      glass.addColorStop(.83, "#e8a879");
      glass.addColorStop(1, "#f7c98b");
      for (const x of [176, 237, 298]) {
        ctx.fillStyle = "#251f33";
        ctx.fillRect(x - 5, 20, 59, 107);
        ctx.fillStyle = glass;
        ctx.fillRect(x, 26, 49, 94);
        polygon("#7b566d", [[x, 111], [x + 14, 91], [x + 33, 111], [x + 49, 100], [x + 49, 120], [x, 120]]);
        ctx.fillStyle = "#594052";
        ctx.fillRect(x + 23, 26, 3, 94);
        ctx.fillRect(x, 73, 49, 3);
        ctx.fillStyle = "#d49a77";
        ctx.fillRect(x - 4, 121, 57, 3);
      }

      polygon("#765a62", [[24, 44], [143, 53], [143, 102], [24, 103]]);
      polygon("#2c373e", [[28, 49], [140, 56], [140, 98], [28, 98]]);
      ctx.fillStyle = "#ad9c8b";
      for (const [x, y, span] of [[48, 68, 14], [66, 70, 9], [79, 72, 25], [48, 77, 20], [72, 78, 17]]) {
        ctx.fillRect(x, y, span, 1);
      }
      ctx.fillStyle = "#8a6667";
      ctx.fillRect(37, 100, 101, 3);

      // Off-centre rows leave a clear aisle for the two sprites.
      for (const [y, size, left, right] of [[132, 29, 120, 240], [151, 38, 86, 262], [177, 53, 42, 292], [208, 70, -5, 333]]) {
        for (const x of [left, right]) {
          polygon("#87605b", [[x, y], [x + size, y], [x + size + 7, y + 7], [x - 6, y + 7]]);
          ctx.fillStyle = "#be8b71";
          ctx.fillRect(x - 6, y + 7, size + 13, 2);
          ctx.fillStyle = "#30293b";
          ctx.fillRect(x - 3, y + 9, 3, 13);
          ctx.fillRect(x + size + 2, y + 9, 3, 13);
        }
      }
      polygon("#e4bd98", [[262, 149], [272, 149], [276, 152], [265, 152]]);
      ctx.fillStyle = "#bd806c";
      ctx.fillRect(267, 150, 5, 1);
    }

    if (scene === "lastclass") {
      ctx.fillStyle = "#54415f";
      ctx.fillRect(0, 132, width, 84);
      for (let x = 33; x < width; x += 53) {
        ctx.fillStyle = "#40344e";
        ctx.fillRect(x, 29, 7, 123);
        ctx.fillStyle = "#8f5e71";
        ctx.fillRect(x + 7, 31, 3, 121);
      }
      ctx.fillStyle = "#d88482";
      ctx.fillRect(0, 129, width, 3);
      for (let i = 0; i < 9; i++) {
        const edge = Math.floor(i * 12);
        ctx.fillStyle = i % 2 ? "#8c5d73" : "#76536e";
        ctx.fillRect(122 - edge, 145 + i * 8, 138 + edge * 2, 7);
      }
      ctx.fillStyle = "#ffe3ae";
      ctx.fillRect(181, 122, 22, 5);
    }
  }, [scene]);
  return <canvas ref={canvas} width={384} height={216} className="focus-scene-canvas" aria-hidden="true" />;
}

export const hyperRewards = [
  { id: 1, days: 100, name: "Hyper I", tint: "#6bf0dc" },
  { id: 2, days: 200, name: "Hyper II", tint: "#c39cff" },
  { id: 3, days: 300, name: "Hyper III", tint: "#ffd685" },
] as const;

export function readFocusInventory(key: "profile" | "orchard" | "card", fallback = "") {
  try {
    const saved = localStorage.getItem("calix-focus-" + key);
    if (saved !== null) return saved;
    if (key !== "card") {
      return localStorage.getItem("calix-focus-game") ?? localStorage.getItem("calix-focus-scenery") ?? fallback;
    }
  } catch { /* Use the default. */ }
  return fallback;
}

export function saveFocusInventory(key: "profile" | "orchard" | "card", value: string) {
  try { localStorage.setItem("calix-focus-" + key, value); }
  catch { /* Keep in-memory selection. */ }
}
