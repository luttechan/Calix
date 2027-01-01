import { describe, it, expect } from "vitest";
import { deleteAtComma, draftWon, editWon, groupedWon, pastedWon } from "./wonInput";

describe("원화 입력", () => {
  it("자릿수에 맞춰 쉼표를 붙이고 정수로 되돌린다", () => {
    for (const [n, label] of [
      [0, "0"],
      [999, "999"],
      [1000, "1,000"],
      [-12000, "-12,000"],
      [150000, "150,000"],
      [123456789012, "123,456,789,012"],
    ] as const) {
      expect(groupedWon(n)).toBe(label);
      expect(editWon(label, label.length, true)).toEqual({ text: label, caret: label.length, value: n });
    }
  });
  it("입력 도중의 부호와 빈칸을 0으로 확정하지 않는다", () => {
    expect(editWon("-", 1, true)?.text).toBe("-");
    expect(editWon("", 0, true)?.value).toBeNaN();
    expect(editWon("-123", 4, false)).toBeUndefined();
    expect(editWon("0001000", 7, false)).toEqual({ value: 1000, caret: 5, text: "1,000" });
  });
  it("중간을 바꾼 후에도 커서는 편집한 숫자 뒤에 있다", () => {
    expect(editWon("1,2034,567", 4, false)).toEqual({ text: "12,034,567", value: 12034567, caret: 4 });
    expect(editWon("2,000", 1, false)?.caret).toBe(1);
    expect(editWon("-1,200", 0, true)?.caret).toBe(0);
    expect(editWon("5000", 1, false)?.caret).toBe(1);
  });
  it("쉼표를 사이에 둔 Backspace와 Delete가 인접한 숫자에 적용된다", () => {
    expect(deleteAtComma("123,456", 4, true)).toEqual({ from: 2, to: 4 });
    expect(deleteAtComma("123,456", 3, false)).toEqual({ from: 3, to: 5 });
    expect(deleteAtComma("123,456", 2, false)).toBeUndefined();
  });
  it("통화 기호가 붙은 한 금액이나 전각 숫자도 읽는다", () => {
    for (const raw of [
      " ₩1,000,000 ",
      "1,000,000원",
      "１，０００，０００ 원",
      "KRW 1000000",
      "1 000 000",
      "١٬٠٠٠٬٠٠٠",
      "۱۰۰۰۰۰۰",
    ]) {
      expect(pastedWon(raw)).toBe("1000000");
    }
    expect(pastedWon("−2,500원")).toBe("-2500");
  });
  it("여러 금액이나 소수를 임의로 합치거나 반올림하지 않는다", () => {
    for (const raw of [
      "10,00",
      "1,500\n2,000",
      "1,2",
      "1.5",
      "1천원",
      "2e4",
      "₩12,000 - 100",
      "1원 2원",
      "--500",
      "",
    ]) {
      expect(pastedWon(raw)).toBeUndefined();
    }
    expect(editWon("100000000000000000", 18, false)).toBeUndefined();
    expect(editWon("100.00", 6, false)).toBeUndefined();
  });
});

describe("원화 입력 중 유효하지 않은 값", () => {
  function type(raw: string, signed = false) {
    let state = draftWon("", 0, signed, "", false);
    for (const ch of raw) {
      state = draftWon(state.text + ch, state.text.length + ch.length, signed, ch, state.error === "group");
    }
    return state;
  }

  it("소수점, 금지된 음수, 지수 표기를 지우고 다른 금액으로 바꾸지 않는다", () => {
    for (const raw of [
      "150000.00",
      "1.5",
      "3.00",
      "-2500",
      "－2500",
      "−100",
      "12e5",
      "123.４",
      "1,2,3",
      "123원50",
    ]) {
      const state = type(raw);
      expect(state.error, raw).toBeDefined();
      expect(state.value, raw).toBeNaN();
    }
    expect(type("150000.00").text).toBe("150,000.00");
    expect(type("-2500").text).toBe("-2500");
    expect(type("99999999999999999999999").value).toBeNaN();
  });

  it("직접 입력한 쉼표를 완성할 때까지 저장하지 않는다", () => {
    for (const raw of ["1,", "1,5", "1,23", "1,234,5", "１，２３"]) {
      expect(type(raw).error).toBe("group");
    }
    for (const raw of ["1234567", "1,234,567", "１，２３４，５６７", "١٬٢٣٤٬٥٦٧"]) {
      expect(type(raw)).toMatchObject({ text: "1,234,567", value: 1234567, error: undefined });
    }
    expect(type("-12000", true)).toMatchObject({ text: "-12,000", value: -12000, error: undefined });
  });

  it("맨 앞 자리 숫자를 지웠다가 다시 쓰는 동안 뒷자리 0을 보존한다", () => {
    for (let n = 1; n < 12; n++) {
      const before = groupedWon(10 ** n);
      const state = draftWon(before.slice(1), 0, false, "", false);
      expect(state.caret).toBe(0);
      expect(state.text.replaceAll(",", "")).toBe("0".repeat(n));
      const after = draftWon("3" + state.text, 1, false, "3", false);
      expect(after.value).toBe(3 * 10 ** n);
      expect(after.text).toBe(groupedWon(3 * 10 ** n));
      expect(after.caret).toBe(1);
    }
  });

  it("소수점이나 잘못 입력한 부호를 지우면 정상 금액을 다시 읽는다", () => {
    expect(draftWon("150,000", 7, false, "", false)).toMatchObject({ value: 150000, error: undefined });
    expect(draftWon("2500", 0, false, "", false)).toMatchObject({
      text: "2,500",
      value: 2500,
      error: undefined,
    });
    expect(draftWon("1,2345", 6, false, "5", false)).toMatchObject({ text: "12,345", value: 12345 });
    expect(draftWon("12,34", 2, false, "", false)).toMatchObject({ text: "1,234", value: 1234 });
  });
});
