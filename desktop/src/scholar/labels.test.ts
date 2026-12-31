/// <reference types="vite/client" />
import { afterEach, describe, expect, it } from "vitest";
import { acceptLabels, primeWorker, selectLabels, tx, txSuffix } from "./labels";
import de from "./messagesDe";
import es from "./messagesEs";
import fr from "./messagesFr";
import pt from "./messagesPt";
import vi from "./messagesVi";
import ru from "./messagesRu";
import ar from "./messagesAr";

const originals = import.meta.glob<string>(["./**/*.{ts,tsx,js}", "!./**/*.test.*", "!./messages*.ts"], {
  query: "?raw", import: "default", eager: true,
});
const literalKeys = new Set(Object.values(originals).flatMap(source =>
  Array.from(source.matchAll(/\btx(?:Suffix)?\(\s*("(?:[^"\\]|\\.)*")/g), m => JSON.parse(m[1]) as string)
));
const slots = (value: string) => (value.match(/\{\d+\}/g) || []).sort().join();
afterEach(() => selectLabels("ko", {}));

describe("Scholar interface", () => {
  it("includes all string literals used in controls, workers and errors", () => {
    expect(literalKeys.size).toBeGreaterThan(2400);
    expect([...literalKeys].filter(k => !Object.hasOwn(de, k)).slice(0, 15)).toEqual([]);
  });
  for (const [lang, table] of Object.entries({ de, es, fr, "pt-BR": pt, vi, ru, ar })) {
    it(lang + " preserves variables and covers the same labels", () => {
      expect(Object.keys(table).sort()).toEqual(Object.keys(de).sort());
      const bad = Object.keys(table).filter(k => {
        const label = table[k];
        return !label.trim() || /[가-힣]/u.test(label) || slots(k) !== slots(label);
      });
      expect(bad).toEqual([]);
    });
    it(lang + " primes calculation workers without including editor text", () => {
      selectLabels(lang, table);
      let received: unknown;
      primeWorker({ postMessage: (message: unknown) => { received = message; } });
      selectLabels("ko", {});
      expect(acceptLabels({ type: "query" })).toBe(false);
      expect(acceptLabels(received)).toBe(true);
      const raw = "user {0} ٤ 한글";
      expect(tx("행렬 {0}", raw)).toContain(raw);
      expect(tx("행렬 {0}", raw)).not.toContain("행렬");
      expect(txSuffix("입니다.")).toBe(".");
      expect(tx("수식 입력법")).toBe(table["수식 입력법"]);
    });
  }
});
