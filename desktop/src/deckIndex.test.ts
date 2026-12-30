import { expect, it } from "vitest";
import { deckIndex } from "./deckIndex";

const rows = [
  {id:1, name:"약학"},
  {id:2, name:"약학::2주차::Antibody"},
  {id:4, name:"Default::Lịch sử"},
  {id:5, name:"Русский::Урок"},
];
const tree = deckIndex(rows);

it("finds hierarchy paths copied from the table and from Anki", () => {
  expect(tree.find("약학 / 2주차 / antibody",false)).toEqual([rows[1]]);
  expect(tree.find("약학::2주차",false)).toEqual([rows[1]]);
  expect(tree.find("Lịch sử".normalize("NFD"),false)).toEqual([rows[2]]);
  expect(tree.find("русский / УРОК",false)).toEqual([rows[3]]);
});

it("keeps a subdeck with no visible ancestor when aggregating root rows", () => {
  expect(tree.find("",true)).toEqual([rows[0],rows[2],rows[3]]);
  expect(tree.find("약학",true)).toEqual([rows[0]]);
  expect(deckIndex([]).find("",true)).toEqual([]);
});
