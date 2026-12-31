// Isolated browser with real IndexedDB and a versioned native store test double.
// No original PDF is needed to test migration or user isolation.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const modules = new Map(["shelf.js", "language-ui.js"].map(name =>
  ["/" + name, readFileSync(new URL("../web/" + name, import.meta.url), "utf8")]));
const browser = await chromium.launch({executablePath:process.env.BROWSER_PATH || undefined});
try {
  const page = await browser.newPage({serviceWorkers:"block"});
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://127.0.0.1:31994") return route.abort();
    return route.fulfill(modules.has(url.pathname)
      ? {body:modules.get(url.pathname),contentType:"text/javascript"}
      : {body:"<!doctype html><title>Study record migration</title>",contentType:"text/html"});
  });
  await page.goto("http://127.0.0.1:31994/");
  const result = await page.evaluate(async () => {
    const digest = "1e".repeat(32);
    const vocabulary = "@lexicon";
    const backup = await import("/shelf.js?legacy");
    const db = await backup.database();
    const a = {id:digest,pageIndex:1,from:0,to:3,text:"one"};
    const b = {...a,from:4,to:7,text:"two"};
    const word = {word:"one",key:"one",meaning:"일",examples:[a]};
    await backup.transact(db,vocabulary,()=>({entries:[word]}));
    await backup.transact(db,digest,()=>({
      version:2,marks:[{id:"m1",updatedAt:1,note:"before"},{id:"m2",updatedAt:3,note:"second"}],
      sessions:[{id:"session-1"}],ocr:{"1":"영어"},position:{page:2}
    }));
    await backup.transact(db,"file:///private.pdf",()=>({data:"must never be sent"}));
    const records = new Map([
      [digest, {marks:[{id:"m1",updatedAt:8,note:"later"}],ocr:{"4":"한국어"}}],
      [vocabulary, {entries:[{...word,meaning:"하나", examples:[b]}]}],
    ]);
    let ready = 0, retry = 0, primary = true, failOnce = true;
    const versions = new Map();
    window.__TAURI_INTERNALS__ = {};
    window.__TAURI__ = {core:{async invoke(command, args = {}) {
      const {key, edit, version} = args;
      if (command === "reader_study_status") return {migrate:primary,hidden:primary};
      if (command === "reader_study_ready") { ready++;return; }
      if (command === "reader_record") return {record:structuredClone(records.get(key)), version:versions.get(key)||0};
      if (command === "save_reader_record") {
        // A write interruption must never mark the migration complete.
        if (key === vocabulary && failOnce) {failOnce=false;throw Error("storage unavailable");}
        if (key===digest && retry++===0) {
          records.get(key).sessions=[{id:"session-2"}];
          versions.set(key,1);
          return false;
        }
        if ((versions.get(key)||0)!==version) return false;
        records.set(key,structuredClone(edit)); versions.set(key,version+1);
        return true;
      }
      throw Error(command);
    }}};
    const live = await import("/shelf.js?primary");
    const fail = await live.prepareStorage().then(()=>false,()=>true);
    const afterFail = ready;
    const [hidden] = await Promise.all([live.prepareStorage(), live.prepareStorage()]);
    const opened = await live.database();
    const paper = await live.transact(opened,digest);
    const lexicon = await live.transact(opened,vocabulary);
    const kept = await backup.transact(db,digest);
    db.close();
    const size = records.size;
    records.clear();primary=false;
    const secondary = await import("/shelf.js?other-account");
    const other = await secondary.database();
    const otherRecord = await secondary.transact(other,digest);
    return {fail,afterFail,hidden,ready,size,paper,lexicon,kept,otherRecord};
  });
  assert.equal(result.fail,true);
  assert.equal(result.afterFail,0);
  assert.equal(result.hidden,true);
  assert.equal(result.ready,1);
  assert.equal(result.size,2);
  assert.deepEqual(result.otherRecord,{});
  assert.equal(result.kept.marks[0].note,"before");
  assert.equal(result.paper.marks[0].note,"later");
  assert.equal(result.paper.marks.length,2);
  assert.equal(result.paper.sessions.length,2);
  assert.deepEqual(result.paper.ocr,{"1":"영어","4":"한국어"});
  assert.equal(result.paper.position.page,2);
  assert.equal(result.lexicon.entries.length,1);
  assert.equal(result.lexicon.entries[0].examples.length,2);
  assert.equal(result.lexicon.entries[0].meaning,"하나\n일");
  console.log("PASS legacy annotations, vocabulary, retries, conflicts, file exclusion and account isolation");
} finally {await browser.close();}
