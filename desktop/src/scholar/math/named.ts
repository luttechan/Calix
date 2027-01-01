// f and g keep their original storage keys. Additional definitions are keyed
// independently so deleting a row never changes the meaning of later calls.
export type Definitions = Record<string, string | undefined>;
export type Additional = Record<string, string>;

const firstNames = ["h", "p", "q", "r", "s", "k", "m", "n"];
const symbol = /^[fghpqrskmn]\d*$/;
export function isNamed(key: string) {
  return symbol.test(key);
}
export function additional(input: unknown): Additional {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const defs: Additional = {};
  for (const [key, value] of Object.entries(input)) {
    if (isNamed(key) && key !== "f" && key !== "g" && typeof value === "string" && value.length <= 600)
      defs[key] = value;
  }
  return defs;
}
export function nextName(defs: Definitions) {
  for (const key of firstNames) if (!(key in defs)) return key;
  let index = 1;
  while ("f" + index in defs) index++;
  return "f" + index;
}
export function functionNames(defs: Definitions, variables: string[] = []) {
  const keys = new Set(["f", "g", ...firstNames, ...Object.keys(defs).filter(isNamed)]);
  return [...keys].filter((k) => !variables.includes(k) || typeof defs[k] === "string");
}
export function namedCall(raw: string) {
  return /(?<![a-z_])[fghpqrskmn]\d*\s*\(/i.test(raw);
}
export function callKeys(raw: string) {
  return Array.from(raw.matchAll(/(?<![a-z_])([fghpqrskmn]\d*)\s*\(/gi), (m) => m[1].toLowerCase());
}
