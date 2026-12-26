// Two frames of the unidentified radio call, 52 px per tile.
import { begin, bar, png } from "./loom.mjs";
import { write } from "./building.mjs";

const cyan = [0x152140ff, 0x242f4eff, 0x394d68ff, 0x547392ff, 0x81acc0ff, 0xabeff3ff, 0xf5fffdff];
begin(104, 52, 0, true);
for (let frame = 0; frame < 2; frame++) {
  const offset = frame * 52;
  for (let i = 0; i < 18; i++) {
    const h = 1 + Math.floor((7.8 - Math.abs(8.5 - i) * .74) * Math.abs(Math.sin(i * 37 + frame * 1.4)));
    bar(offset + 8 + 2*i, 26 - h, 1, cyan[3 + (i * 11 + frame) % 4], 2 * h + 1);
  }
  bar(offset + 18, 38, 16, cyan[2]);
  for (let i = 0; i < 3; i++) bar(offset + 21 + 4*i, 11, 2, cyan[(frame + i) % 2 ? 5 : 3], 2);
}
write("assets/orchard-genesis-voices.png", png());
