import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizePath, type Plugin } from "vite";

// Use the same asset pipeline as a PNG import so Vite hashes the encoded
// bytes and the offline archive and the download have identical URLs.
export function orchardCodec(ffmpeg: string): Plugin {
  const root = fileURLToPath(new URL("../src/assets/", import.meta.url));
  const cache = fileURLToPath(new URL("../.build/webp/", import.meta.url));
  const quality = "94";
  return {
    name: "calix-orchard-codec",
    apply: "build",
    enforce: "pre",
    resolveId(id, importer) {
      if (!importer || !id.startsWith(".") || !/\.png(?:\?url)?$/.test(id)) return;
      const [name, query] = id.split("?");
      const source = resolve(dirname(importer), name);
      if (!source.startsWith(root) || !existsSync(source)) return;
      const file = basename(source, ".png");
      const group = basename(dirname(source));
      if (group !== "orchard-maps" && group !== "transcendence" &&
        !(group === "assets" && file.startsWith("orchard-"))) return;
      // CSS references these two backgrounds directly. Keep the PNGs shared
      // between CSS and component imports instead of shipping two copies.
      if (file === "orchard-route-sovereign" || (group === "orchard-maps" && file === "eternal")) return;
      // Keep small pixel art and character sheets lossless.
      if (/^orchard-(?:clone-|parade|home-items)/.test(file) || statSync(source).size < 350000) return;
      const hash = createHash("sha256").update(quality).update(readFileSync(source)).digest("hex");
      const folder = join(cache, hash, group);
      const target = join(folder, file + ".webp");
      if (!existsSync(target)) {
        mkdirSync(folder, { recursive: true });
        const partial = target + "." + process.pid + ".webp";
        execFileSync(ffmpeg, ["-nostdin", "-v", "error", "-y", "-i", source, "-frames:v", "1",
          "-c:v", "libwebp", "-quality", quality, "-compression_level", "5", partial],
          { windowsHide: true });
        renameSync(partial, target);
      }
      if (statSync(target).size >= statSync(source).size) return;
      this.addWatchFile(source);
      return normalizePath(target) + (query ? "?" + query : "");
    },
  };
}
