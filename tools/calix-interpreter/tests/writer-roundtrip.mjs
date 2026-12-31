import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Use the packaged third-party dependencies, but exercise current source files.
registerHooks({
  resolve(specifier, ctx, next) {
    if (["./pdf.js", "./fflate.js"].includes(specifier) && ctx.parentURL?.includes("/calix-interpreter/web/"))
      return next(new URL("../../../desktop/.build/interpreter-ui/" + specifier.slice(2), import.meta.url).href, ctx);
    return next(specifier, ctx);
  },
});
const { mdDoc, plainDoc, makeTable } = await import("../web/writer-model.js");
const { markdown, plain, makeFile } = await import("../web/writer-output.js");
const { unzipSync } = await import("../../../desktop/.build/interpreter-ui/fflate.js");
const text = value => new TextDecoder().decode(value);
const doc = (...content) => ({type:"doc", content});
const node = (text,...marks) => ({type:"text",text,marks:marks.map(type=>({type}))});
const paragraph = (...content) => ({type:"paragraph",content});
const reopen = model => mdDoc(text(makeFile(model,"md","test")));

test("RC13 retain non-one list origins in editor and exports", () => {
  for (const start of [7, 0]) {
    const value=start+". seven\n"+(start+1)+". eight";
    const model=mdDoc(value);
    assert.equal(plain(model),value);
    assert.equal(markdown(model),value);
    const epub=unzipSync(makeFile(model,"epub","List"));
    assert.ok(text(epub["EPUB/body.xhtml"]).includes('<ol start="'+start+'">'));
    const word=unzipSync(makeFile(model,"docx","List"));
    assert.ok(text(word["word/document.xml"]).includes(start+". "));
  }
});
test("RC14 adjacent and empty fenced blocks remain distinct and retain languages", () => {
  const source="```ts\nlet n=0\n```\n```\n```\n~~~css\nbody {}\n~~~";
  const result=reopen(mdDoc(source));
  assert.equal(result.content.length,3);
  assert.equal(result.content[0].attrs.language,"ts");
  assert.equal(plain(result.content[1]),"");
  assert.equal(result.content[2].attrs.language,"css");
});
test("RC15 longer closing fence does not turn the rest of the document into code", () => {
  const model=mdDoc("~~~\nx\n~~~~\n# Result");
  assert.equal(model.content.at(-1).type,"heading");
  assert.equal(plain(model.content[0]),"x");
});
test("RC16 a single-column table survives the writer's own export", () => {
  const table = makeTable(3,1);
  table.content[1].content[0].content=[paragraph(node("a|b"))];
  const result=reopen(doc(table)).content[0];
  assert.equal(result.type,"table");
  assert.equal(result.content.length,3);
  assert.equal(plain(result.content[1]),"a|b");
});
test("RC17 citation labels and parenthesised destinations survive re-editing", () => {
  const address="https://example.invalid/Model_(2027)";
  const model=mdDoc("[과목_1]("+address+")");
  assert.equal(plain(model),"과목_1");
  const restored=reopen(model);
  assert.equal(plain(restored),"과목_1");
  assert.equal(restored.content[0].content[0].marks[0].attrs.address,address);
});
test("RC18 inline code with a literal backtick or a backtick at either end stays code", () => {
  for (const sample of ["a`b","`test`","a``b","`"]) {
    const restored=reopen(doc(paragraph(node(sample,"code"))));
    assert.equal(plain(restored),sample);
    assert.equal(restored.content[0].content[0].marks[0].type,"code");
  }
});
test("RC19 literal paragraph beginnings never silently become headings, rules or lists", () => {
  for (const sample of ["# heading","> result","- foo","+ text","3. chapter","---","===","1) task"]) {
    const restored=reopen(plainDoc(sample));
    assert.equal(restored.content[0].type,"paragraph",sample);
    assert.equal(plain(restored),sample);
  }
});
test("RC20 save and open text carrying simultaneous bold and italic formatting", () => {
  const restored=reopen(doc(paragraph(node("강조","bold","italic"))));
  assert.equal(plain(restored),"강조");
  assert.deepEqual(restored.content[0].content[0].marks.map(m=>m.type).sort(),["bold","italic"]);
});
test("RC21 export edited task lists with readable checked and unchecked Markdown", () => {
  const model=mdDoc("- [x] done\n- [ ] todo");
  assert.equal(markdown(model),"- [x] done\n- [ ] todo");
  assert.equal(plain(reopen(model)),plain(model));
});
test("RC22 a manual line break remains a line break, not a new paragraph with spaces", () => {
  const model=doc(paragraph(node("before"),{type:"hardBreak"},node("after")));
  const restored=reopen(model);
  assert.equal(restored.content.length,1);
  assert.equal(restored.content[0].content[1].type,"hardBreak");
  assert.equal(plain(restored),"before\nafter");
});
