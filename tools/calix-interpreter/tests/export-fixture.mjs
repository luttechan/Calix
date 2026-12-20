import { assert, readFileSync, join, root, out, context, page, wait } from "./harness.mjs";
const exportsMade = [];
const bytesSrc = readFileSync(join(root, "interpreter/scan.pdf"));
let chunks = [],
  kind,
  saveAs;
await page.exposeFunction("scanned", async (start, end) =>
  Array.from(bytesSrc.subarray(start, end)),
);
await page.exposeFunction("pushResult", async (cmd, args) => {
  if (cmd === "export_start") {
    kind = args;
    chunks = [];
    return true;
  }
  if (cmd === "export_append") {
    chunks.push(Buffer.from(args, "base64"));
    return;
  }
  if (cmd === "export_finish") {
    const data = Buffer.concat(chunks);
    assert.equal(data.length, kind.length);
    const name = saveAs + "." + kind.extension;
    (await import("node:fs")).writeFileSync(join(out, name), data);
    exportsMade.push(name);
    return name;
  }
  if (cmd === "pick_source") return { name: "scan.pdf", length: bytesSrc.length };
  if (cmd === "source_close" || cmd === "export_cancel") return;
  throw Error(cmd);
});
await context.addInitScript(() => {
  window.altInvoke = async (method, args) => {
    if (method === "source_range")
      return new Uint8Array(await window.scanned(args.start, args.end)).buffer;
    if (method === "export_append") {
      let out = "";
      for (let i = 0; i < args.length; i += 16384)
        out += String.fromCharCode(...args.subarray(i, i + 16384));
      return window.pushResult(method, btoa(out));
    }
    return window.pushResult(method, args);
  };
});
const waitForFile = async (ext) => {
  for (let i = 0; i < 80; i++) {
    if (exportsMade.includes(saveAs + "." + ext)) return;
    await wait(100);
  }
  throw Error(saveAs + " failed");
};

export const saveTo = (name) => {
  saveAs = name;
};
export { waitForFile, exportsMade };
