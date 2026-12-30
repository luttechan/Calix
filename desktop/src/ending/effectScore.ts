import type { Resident } from "../companion/policy";
import type { Sound, Spot } from "../companion/dialogueAudio";
import type { Playhead } from "./script";

// The same manuscript offsets drive the pictures and saved reading positions.
// Responses that the reader didn't pick are never entered by step().
const clone = {
  9:"tidy", 43:"poster", 57:"claps",
  69:"bouquet", 89:"tuck", 97:"petals", 105:["petals",.71,1.07],
  109:"cameraFocus", 115:"camera", 133:"sleeve", 147:"tug", 153:"lean",
  163:["camera",.95,.938], 165:["photo",.74,1.08],
  327:"away",
  // The three responses to the same question have different physical actions.
  449:"hug", 463:"wipe", 477:"sit", 483:"lean",
  563:["search",.65,1.1], 589:"drawer", 593:"plush",
  641:"signal", 649:"photo", 723:"warning", 733:["hug",.83,.89], 753:"last",
  805:"return", 807:"disconnect",
  813:"cockpit", 829:["sit",.61,.86],
} satisfies Record<number,Spot>;

const gana = {
  33:"linen", 63:"light", 81:"turn", 111:"muted", 113:"search",
  139:"door", 147:"stack", 171:"photo", 187:["photo",.76,.91], 215:"shuffle", 227:"diploma",
  245:"wake", 259:"saved", 305:"keys", 321:"click", 329:"restore", 399:"click", 413:"open",
  695:"done", 729:"warning", 791:"muted",
  913:"message", 917:["message",.83,1.05], 925:["message",.71,1.01], 931:["message",.57,.95],
  1145:"minute", 1155:"click", 1163:"compose", 1169:["click",.6],
  1183:["type",.78,1.15], 1195:["type",.78,.97], 1217:"type", 1229:"commit",
  1263:"clock", 1285:["minute",.8], 1295:"midnight",
  1331:["open",.87,.94],
} satisfies Record<number,Spot>;

const lisette = {
  9:"cockpit", 41:"office", 69:"sleeve", 79:"incoming", 117:"pen", 225:"hangup",
  261:"spill", 265:"scramble", 269:"shop", 293:"hanger",
  357:"corridor", 359:"radio", 367:"release",
  377:"knock", 413:"dash", 417:"light", 455:"linen", 523:"lean",
  539:"incoming", 581:"saved", 593:"open", 647:"dryer",
  711:"campus", 723:"pin", 751:"tap", 767:"turn", 811:"bouquet", 843:["petals",.6],
  863:"breeze", 877:["sleeve",.72], 879:["cameraFocus",.8], 891:"wipe", 907:"camera",
  911:["shop",.79,.91], 929:["cup",.71], 971:"cutlery", 989:"napkin", 991:["napkin",.79,.85],
  1075:"platform", 1117:"arrival", 1127:"search", 1133:["photo",.86,.96],
  // No voice or notification over the words behind the window.
  1153:"slidingDoor", 1173:"distance", 1177:"train", 1179:"envelope",
  1255:"aftermath", 1273:["tuck",.66], 1353:["sit",.68], 1355:"sneaker", 1435:"hug",
  1491:"restartDoor", 1525:["away",.71,1.08], 1549:["aftermath",.71], 1575:["hug",.75,.91],
  1579:"corridor", 1581:"outgoing",
  // The call continues through the roll. The tape starts only in the epilogue.
  1861:"record", 1871:"pin", 1923:"linen", 1951:["sleeve",.53,1.13],
  1997:["wipe",.68,.84], 2051:"wipe", 2067:"stopTape", 2071:["cockpit",.65],
  2079:["photo",.67,.94], 2107:["lean",.86], 2121:"tapeTail",
} satisfies Record<number,Spot>;

export const marks: Record<Resident, Readonly<Partial<Record<number,Spot>>>> = { clone, gana, lisette };
export const LETTER_PAGE_SIZE = 4;
export const firstParagraph = (paragraph:number) => paragraph - paragraph % LETTER_PAGE_SIZE;

type Position = Pick<Playhead, "line"|"face">;
export function direction(cast: Resident, head: Position): Spot | undefined {
  if (cast === "gana") {
    if (head.line >= 1313 && head.line < 1325) return "alarm";
    if (head.line === 1335 && head.face === 1) return "reveal";
  }
  if (cast === "lisette" && head.line >= 1185 && head.line <= 1251) {
    const paragraph = (head.line - 1185) / 2;
    if (paragraph > 0 && paragraph % LETTER_PAGE_SIZE === 0) {
      const page = paragraph / LETTER_PAGE_SIZE;
      return [page % 2 ? "leaf" : "page", page === 8 ? .54 : .74, 1 + (page % 3 - 1) * .058];
    }
  }
  return marks[cast][head.line];
}

export function soundAt(cast: Resident, head: Position): Sound | undefined {
  const cue = direction(cast, head);
  return typeof cue === "string" ? cue : cue?.[0];
}
