import type { Actor } from "./celBounds";
import type { Gaze } from "./gaze";

// Registration in a 304 × 384 portrait. Each eye has its own lash line so that
// the iris can move underneath the fringe without painting over the hair.
type Eye = [cx: number, cy: number, aperture: string];
type Pair = readonly [Eye, Eye];
type Portrait = {
  chin: number; roll: number; lean: number; nod: number;
  body: string; crown: string; collar: string;
  ink: string; mid: string; light: string; pupil: string;
  eyes: readonly [Pair, Pair, null, Pair];
};

const portraits: Record<Actor, Portrait> = {
  gana: {
    chin: 192, roll: .073, lean: .55, nod: 2.5,
    body: "M0 192H71L77 171L109 183L127 187H172L192 180L223 170L230 189H304V384H0Z",
    crown: "M0 0H304V176H233Q225 195 208 200Q192 213 171 220L183 196L167 191L150 192L135 190L119 197L135 221Q109 215 91 193L72 189L67 179H0Z",
    collar: "M92 163H208L182 194Q153 188 119 194Z",
    ink: "#35111e", mid: "#bf1e35", light: "#ff5249", pupil: "#2f0b1c",
    eyes: [
      [[126.6,160.3,"M107 157Q124 157 137 158L140 161Q140 171 130 173Q112 175 107 157Z"],
       [179.6,157.5,"M166 156Q181 154 198 152Q194 169 181 170Q169 172 166 156Z"]],
      [[127,162,"M112 165L139 166Q136 174 127 174Q118 174 112 165Z"],
       [181,160,"M171 164Q184 165 198 163Q192 173 180 172Q174 172 171 164Z"]],
      null,
      [[127.5,160,"M107 155Q126 155 138 156L141 160Q139 172 129 173Q111 174 107 155Z"],
       [180,157,"M166 155Q180 153 199 151Q195 169 181 170Q170 172 166 155Z"]],
    ],
  },
  clone: {
    chin: 193, roll: .074, lean: 2.7, nod: 3.4,
    body: "M0 236H107Q116 203 136 195L142 190H163L169 194Q190 201 199 236H304V384H0Z",
    crown: "M0 0H304V240H201L193 217Q184 197 161 193L151 194L141 193Q122 195 111 221L107 237H0Z",
    collar: "M118 166H187L177 199L151 190L130 198Z",
    ink: "#281935", mid: "#715ba8", light: "#c5a1ed", pupil: "#433062",
    eyes: [
      [[125.7,159.2,"M106 153Q123 153 139 155Q137 172 126 172Q111 172 106 153Z"],
       [181,157,"M168 153Q181 151 199 149Q195 170 181 170Q169 171 168 153Z"]],
      [[127,159,"M110 158L139 159Q136 171 126 171Q116 171 110 158Z"],
       [182,157,"M169 157Q184 158 198 156Q192 170 181 169Q173 169 169 157Z"]],
      null,
      [[125.5,157,"M104 149Q121 148 138 151Q136 170 126 171Q111 171 104 149Z"],
       [180,155.8,"M167 150Q185 148 200 147Q195 169 181 169Q169 170 167 150Z"]],
    ],
  },
  lisette: {
    chin: 211, roll: .087, lean: 2.7, nod: 3.6,
    body: "M0 252H100L111 228L125 212L139 206H164L178 212L196 235H304V384H0Z",
    crown: "M0 0H304V249H198L181 218Q175 211 161 211H142Q125 211 119 221L103 246H0Z",
    collar: "M116 181H191L177 212L151 207L128 215Z",
    ink: "#0b3429", mid: "#009456", light: "#68f59d", pupil: "#082b22",
    eyes: [
      [[125.3,174.1,"M103 168Q120 168 137 173Q136 184 127 187Q112 188 103 168Z"],
       [178,171,"M167 172Q184 165 199 162Q195 182 180 184Q169 185 167 172Z"]],
      [[126,175,"M111 180Q124 181 136 180Q132 188 126 187Q117 187 111 180Z"],
       [179,172,"M167 178Q184 178 196 174Q193 183 181 184Q171 184 167 178Z"]],
      null,
      [[127.4,173.8,"M105 168Q127 169 139 173Q138 186 127 187Q111 188 105 168Z"],
       [179,170.4,"M167 173Q183 166 199 163Q195 181 181 183Q171 185 167 173Z"]],
    ],
  },
};

const paths = new Map<string, Path2D>();
function outline(key: string) {
  let path = paths.get(key);
  if (!path) {
    path = new Path2D(key);
    paths.set(key, path);
  }
  return path;
}

function oval(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
  ctx.fill();
}

function drawEye(ctx: CanvasRenderingContext2D, portrait: Portrait, [cx, cy, mask]: Eye, dx: number, dy: number) {
  ctx.save();
  ctx.clip(outline(mask));
  const x = cx + dx, y = cy + dy;
  const white = ctx.createLinearGradient(0, cy - 3, 0, cy + 8);
  white.addColorStop(0, "#c6bed0");
  white.addColorStop(1, "#fffdfa");
  ctx.fillStyle = white;
  ctx.fillRect(cx - 26, cy - 14, 52, 34);
  const iris = ctx.createLinearGradient(0, y - 8, 0, y + 11);
  iris.addColorStop(0, portrait.ink);
  iris.addColorStop(.63, portrait.mid);
  iris.addColorStop(1, portrait.light);
  ctx.fillStyle = iris;
  oval(ctx, x, y, 10.3, 11.1);
  ctx.strokeStyle = portrait.ink;
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.fillStyle = portrait.pupil;
  oval(ctx, x, y - .15, 2.65, 4.05);
  ctx.fillStyle = "rgba(255,255,255,.8)";
  oval(ctx, x - 4.9, y + .35, 1.54, 1.64);
  ctx.fillStyle = "rgba(255,255,255,.4)";
  oval(ctx, x + 4.4, y + 6.6, 1.1, 1.55);
  ctx.strokeStyle = "rgba(73, 43, 59, .28)";
  ctx.lineWidth = 1.5;
  ctx.stroke(outline(mask));
  ctx.restore();
}

// Only the head pivots. Anchor the lapels and shoes to the neutral drawing
// even during the short half-blink and smile frames.
export function paintGaze(ctx: CanvasRenderingContext2D, actor: Actor, cell: number, gaze: Gaze,
  body: () => void, head: () => void) {
  const p = portraits[actor];
  const aperture = p.eyes[cell];
  ctx.save();
  ctx.scale(.25, .25);
  ctx.save();
  ctx.clip(outline(p.body));
  ctx.scale(4, 4);
  body();
  ctx.restore();
  ctx.fillStyle = "#201520";
  ctx.fill(outline(p.collar));
  ctx.translate(152 + gaze.headX * p.lean, p.chin + p.nod * gaze.headY);
  ctx.rotate(gaze.headX * p.roll * (1 + .12 * gaze.headY));
  ctx.translate(-152, -p.chin);
  ctx.save();
  ctx.clip(outline(p.crown));
  ctx.scale(4, 4);
  head();
  ctx.restore();
  if (aperture) {
    const dx = (gaze.eyesX - .1 * gaze.headX) * 6.1;
    const dy = (gaze.eyesY - .09 * gaze.headY) * (gaze.eyesY < 0 ? 3.45 : 4.65);
    for (const eye of aperture) drawEye(ctx, p, eye, dx, dy);
  }
  ctx.restore();
}
