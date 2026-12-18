import { describe, expect, it } from "vitest";
import { findDated, pageNumber, quickFind } from "./quickFind";

describe("finding items and destinations", () => {
  it("supports Korean initials and optional spacing", () => {
    expect(quickFind("ㅈㄷㅈㅈ")("자동 저장 주기")).toBe(true);
    expect(quickFind("자동저장")("자동 저장 주기")).toBe(true);
    expect(quickFind("ㅂㄹ 가구")("베리 매트", "가구")).toBe(true);
    expect(quickFind("ㅈㄷㅈㅈ")("글꼴")).toBe(false);
  });
  it("matches every term, including full-width Latin text", () => {
    expect(quickFind("ＳＯＤＡ berry")("Berry soda")).toBe(true);
    expect(quickFind("red berry")("Berry soda")).toBe(false);
    expect(quickFind("a b")("a", "b")).toBe(true);
    expect(quickFind("ab")("a", "b")).toBe(false);
  });
  it("matches a date and title together without stripping punctuation from titles", () => {
    for (const query of ["2026. 12. 14 ㅂㄱ", "１２１４", "12/14", "2026-12-14", "20261214"])
      expect(findDated(query)("2026-12-14", "최종 보고서")).toBe(true);
    expect(findDated("12/15")("2026-12-14", "보고서")).toBe(false);
    expect(findDated("A1")("", "A-1")).toBe(false);
    expect(findDated("")("", "")).toBe(true);
  });
  it("matches the date written on the card, including one-digit days", () => {
    for (const term of ["2026. 12. 2.", "2026년 12월 2일", "2026年12月2日", "12/2", "20261202", "1202"]) {
      const search = findDated(term + " ㅁㅁ");
      expect(search("2026-12-02", "메모")).toBe(true);
      expect(search("2026-12-22", "메모")).toBe(false);
    }
  });
  it("clamps page numbers and restores the current page on invalid input", () => {
    expect(pageNumber("５１", 1, 51)).toBe(51);
    expect(pageNumber("999", 3, 51)).toBe(51);
    expect(pageNumber("0", 3, 51)).toBe(1);
    for (const value of ["", " ", "-4", "1.9", "3e8", "abc"]) expect(pageNumber(value, 7, 9)).toBe(7);
  });
});
