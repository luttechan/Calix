import { scalar } from "./input";
export function params<T extends Record<string, string>>(v: T) {
  return Object.fromEntries(
    Object.keys(v).map((k) => [k, scalar(v[k], k)]),
  ) as { [K in keyof T]: number };
}
