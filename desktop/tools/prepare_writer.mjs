// Reuse the exact offline editor already pinned for Aurora. Interpreter loads it only on edit.
import { build } from "vite";
import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, parse } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../",import.meta.url));
const target = join(root,".build/interpreter-ui");
const local = createRequire(import.meta.url);
const editor = createRequire(local.resolve("@tiptap/starter-kit"));
const esm = (name) => JSON.stringify((name.startsWith("@tiptap/pm/") || name === "@tiptap/core" ? editor : local)
  .resolve(name).replace(/\.cjs$/,".js").replaceAll("\\","/"));
const entry = "calix-writer-engine.mjs";
const intro = `
export { Editor, Node, Extension, Mark, mergeAttributes } from ${esm("@tiptap/core")};
export { TextStyleKit } from ${esm("@tiptap/extension-text-style")};
export { StarterKit } from ${esm("@tiptap/starter-kit")};
export { TextSelection } from ${esm("@tiptap/pm/state")};
export { tableEditing, addColumnAfter, addRowAfter, deleteTable, deleteRow, deleteColumn, goToNextCell } from ${esm("@tiptap/pm/tables")};
`;
const notices = new Map();
function notice(path) {
  let dir=dirname(path);
  while(dir!==parse(dir).root) {
    const manifest=join(dir,"package.json");
    if(existsSync(manifest)){
      const pkg=JSON.parse(readFileSync(manifest,"utf8"));
      if(pkg.name && pkg.version) {
        if(notices.has(pkg.name))return;
        const license=["LICENSE","LICENSE.md","LICENSE.txt","LICENSE-MIT","license","license.md"].map(f=>join(dir,f)).find(existsSync);
        if(!license) throw Error("Missing packaged licence: "+pkg.name);
        notices.set(pkg.name, pkg.name+" "+pkg.version+"\n"+readFileSync(license,"utf8"));
        return;
      }
    }
    dir=dirname(dir);
  }
}
mkdirSync(target,{recursive:true});
await build({
  configFile:false,root,publicDir:false,logLevel:"warn",
  plugins:[{
    name:"calix-interpreter-writer",
    resolveId(id){if(id.endsWith(entry))return "\0"+entry},
    load(id){if(id==="\0"+entry)return intro},
    generateBundle(_options,bundle) {
      for(const out of Object.values(bundle)) if(out.type==="chunk")
        for(const file of Object.keys(out.modules))if(!file.startsWith("\0")&&file.includes("node_modules"))notice(file.split("?")[0]);
    }
  }],
  build:{
    lib:{entry,formats:["es"],fileName:()=> "writer-engine.js"},
    outDir:target,emptyOutDir:false,copyPublicDir:false,
    target:"es2022",minify:"oxc",sourcemap:false,
    rolldownOptions:{output:{codeSplitting:false,minify:true}},
  }
});
if(!notices.has("@tiptap/core")||!notices.has("prosemirror-state"))throw Error("Incomplete editor licence manifest");
writeFileSync(join(target,"writer-LICENSE.txt"),[...notices.values()].sort().join("\n\n\n"));
console.log("Calix Interpreter editor packaged with", notices.size, "licences");

// Use the desktop renderer directly, with no document libraries, React
// or Tauri imports. The reader requests it only for the 2.0 preview.
await build({
  configFile:false,root,publicDir:false,logLevel:"warn",
  build:{
    lib:{entry:join(root,"src/glassScenes.ts"),formats:["es"],fileName:()=> "calix-light.js"},
    outDir:target,emptyOutDir:false,copyPublicDir:false,target:"es2022",minify:"oxc",sourcemap:false,
  },
});
