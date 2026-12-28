import { defineConfig } from "vite";
import { orchardCodec } from "./tools/orchardCodec.ts";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const version = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;
const preview = /^2\.0\.\d+-beta\./.test(version) || process.env.CALIX_DESKTOP_PREVIEW === "1";
const startup = {
  name: "calix-startup",
  transformIndexHtml: {
    order: "pre" as const,
    handler: (html: string, context: { filename: string }) =>
      ["login.html", "reminder.html", "reminder-probe.html", "developer-console.html", "focus-widget.html"].some((name) =>
        context.filename.endsWith(name),
      )
        ? html
        : html.replace(
            '<html lang="ko">',
            preview ? '<html lang="ko" data-aurora-preview>' : '<html lang="ko">',
          ).replace(
            "<body>",
            `<body><style>${readFileSync(new URL("./src/startup.css", import.meta.url), "utf8")}</style>${readFileSync(new URL("./public-startup.html", import.meta.url), "utf8")}`,
          ),
  },
};
// Keys are checked by the native Companion asset provider before being served.
// URL-only shared chunks stay in Aurora, without the artwork they refer to.
const companionAsset = (path: string) =>
  /(?:^|[/\\])(?:orchard-(?:companion-|genesis-|film-|memo-|clone-|pack-|departure-|route-reunion-)|graduation-(?:clone|yelin))[^/\\]*\.(?:png|webp|bin|mp3)$/.test(path);
const companionChunk = /^(?:Reader|CompanionStage|Graduation)$/;
const orchardAsset = (path: string) =>
  !/orchard-(?:launch-campus|starlight|parade)\.(?:png|webp)$/.test(path) &&
  /(?:[/\\]orchard-[^/\\]+\.(?:png|webp|bin|mp3)$|[/\\]orchard-maps[/\\][^/\\]+\.(?:png|webp)$|[/\\]space-scenes[/\\][^/\\]+\.webp$|[/\\]ending-titles[/\\][^/\\]+\.svg$|[/\\]transcendence[/\\][^/\\]+\.(?:png|webp)$)/.test("/" + path);

export default defineConfig(({ mode }) => ({
  define: {
    // Vite serves public/ verbatim in dev. Bundle these two notices as
    // text from the same files that ship with their fonts.
    __CALIX_PUBLIC_OFL__: JSON.stringify({
      charis: readFileSync(new URL("./public/licenses/Charis-OFL.txt", import.meta.url), "utf8"),
      cinzel: readFileSync(new URL("./public/fonts/cinzel/OFL.txt", import.meta.url), "utf8"),
    }),
    __CALIX_ORCHARD_SPLIT__: JSON.stringify(mode === "orchard-slim"),
    __CALIX_VERSION__: JSON.stringify(version),
  },
  plugins: [startup, react(), mode === "orchard-slim" && process.env.CALIX_FFMPEG && orchardCodec(process.env.CALIX_FFMPEG)],
  experimental: {
    renderBuiltUrl(filename) {
      if (mode === "orchard-slim" && filename.startsWith("orchard-content/")) return "http://orchard.localhost/" + filename.slice(16);
    },
  },
  clearScreen: false,
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    // CSS URLs are served independently of the JS module graph. Only these
    // four shared fonts should be readable outside the desktop root.
    fs: {
      allow: [
        "./",
        "../asset/style/growth/Jua-Regular.woff2",
        "../asset/style/growth/GowunBatang-Bold.woff2",
        "../asset/style/stories/WantedSansVariable.woff2",
        "../asset/style/stories/InstrumentSerif-Italic.woff2",
      ].map(path => fileURLToPath(new URL(path, import.meta.url))),
    },
    watch: { ignored: ["**/.build/**", "**/src-tauri/**"] },
    proxy: {
      "/api": {
        target: "http://127.0.0.1:5174",
        headers: { "X-Calix-Token": process.env.CALIX_DEV_TOKEN || "" },
      },
    },
  },
  worker: { format: "es" },
  build: {
    target: "es2022",
    assetsInlineLimit: name => mode === "orchard-slim" && companionAsset(name) ? false : undefined,
    rolldownOptions: {
      output: {
        chunkFileNames: (chunk) => mode === "orchard-slim" && companionChunk.test(chunk.name)
          ? "companion/[name]-[hash].js" : "assets/[name]-[hash].js",
        assetFileNames: (asset) => {
          if (mode === "orchard-slim") {
            if (asset.originalFileNames.some(companionAsset) ||
                asset.names.some(name=>/^(?:Reader|CompanionStage|Graduation)\.css$/.test(name))) {
              return "companion/[name]-[hash][extname]";
            }
            if (asset.originalFileNames.some(orchardAsset)) return "orchard-content/[name]-[hash][extname]";
          }
          return "assets/[name]-[hash][extname]";
        },
      },
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        reminder: fileURLToPath(new URL("./reminder.html", import.meta.url)),
        reminderProbe: fileURLToPath(
          new URL("./reminder-probe.html", import.meta.url),
        ),
        focusWidget: fileURLToPath(new URL("./focus-widget.html", import.meta.url)),
        login: fileURLToPath(new URL("./login.html", import.meta.url)),
        developerConsole: fileURLToPath(new URL("./developer-console.html", import.meta.url)),
      },
    },
  },
  envPrefix: ["VITE_", "TAURI_ENV_"],
}));
