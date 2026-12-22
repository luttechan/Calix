import { useLayoutEffect } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useCredentialFocus } from "./useCredentialFocus";

vi.mock("react", () => ({ useLayoutEffect: vi.fn() }));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function mount() {
  const doc = Object.assign(new EventTarget(), {
    body: {}, activeElement: null as object | null, hasFocus: () => true,
    querySelectorAll: () => [] as object[],
  });
  const field = {
    isConnected: true, closest: () => null, getClientRects: () => [{}],
    focus: vi.fn(() => { doc.activeElement = field; }),
  };
  const frames = new Map<number, () => void>();
  let id = 0;
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("requestAnimationFrame", (fn: () => void) => { frames.set(++id, fn); return id; });
  vi.stubGlobal("cancelAnimationFrame", (n: number) => frames.delete(n));
  const flush = () => {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach(fn => fn());
  };
  const listeners = vi.spyOn(doc, "addEventListener");
  useCredentialFocus({ current: field as unknown as HTMLInputElement }, true);
  const cleanup = vi.mocked(useLayoutEffect).mock.calls[0][0]();
  const blur = listeners.mock.calls.find(([name]) => name === "focusout")![1] as (e: Partial<FocusEvent>) => void;
  flush();
  return { field, doc, flush, cleanup, blur: (target: object) => blur({ target: target as EventTarget }) };
}

it("restores the initial credential focus only once across native activation and startup events", () => {
  const { field, doc, flush, cleanup } = mount();
  window.dispatchEvent(new Event("focus"));
  doc.dispatchEvent(new Event("calix:startup-ready"));
  flush();
  expect(field.focus).toHaveBeenCalledTimes(1);
  cleanup?.();
});

it("does not steal focus from a different form or a control selected during the frame", () => {
  const { field, doc, blur, flush, cleanup } = mount();
  doc.activeElement = doc.body;
  blur({});
  flush();
  expect(doc.activeElement).toBe(doc.body);
  blur(field);
  const next = {};
  doc.activeElement = next;
  flush();
  expect(doc.activeElement).toBe(next);
  cleanup?.();
});

it("restores a blurred credential field on an idle form and cancels recovery on unmount", () => {
  const { field, doc, blur, flush, cleanup } = mount();
  doc.activeElement = doc.body;
  blur(field);
  flush();
  expect(field.focus).toHaveBeenCalledTimes(2);
  doc.activeElement = doc.body;
  blur(field);
  cleanup?.();
  window.dispatchEvent(new Event("focus"));
  flush();
  expect(doc.activeElement).toBe(doc.body);
});
