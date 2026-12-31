import { setLanguage } from "./i18n";
import { afterEach, describe, expect, it } from "vitest";
import { findDated, pageNumber, quickFind } from "./quickFind";

afterEach(() => setLanguage("ko"));
describe("finding items and destinations", () => {
  it("normalizes local input in search only, preserving Hangul and kana", () => {
    for (const [a,b] of [["STRASSE","Straße"],["dien thoai","Điện thoại"],["cafe","café"],
      ["учеба","учёба"],["اليوم","الْيَوْم"],["الاسبوع","الأسبوع"], ["15","١٥"]])
      expect(quickFind(a)(b)).toBe(true);
    expect(quickFind("か")("が")).toBe(false);
    expect(quickFind("ㅂㄱ")("보고서")).toBe(true);
    expect(pageNumber("٢٤", 1, 80)).toBe(24);
  });
  it("accepts date order from the selected language without swapping ISO or literal titles", () => {
    for(const lang of ["de","es","fr","pt-BR","vi","ru","ar"]) {
      setLanguage(lang);
      for(const word of ["٣/١٢/٢٠٢٦", "3.12.2026", "3.12.", "2026-12-03","03/12"]) {
        expect(findDated(word)("2026-12-03")).toBe(true);
        expect(findDated(word)("2026-03-12")).toBe(false);
      }
      expect(findDated("3.12")("2026-04-05","ver. 3.12")).toBe(true);
    }
  });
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
