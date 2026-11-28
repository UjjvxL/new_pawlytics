// Runs after `vite build`. Renders the landing page to static HTML inside
// dist/index.html (served at /), and saves the untouched app shell as
// dist/app.html, which firebase.json serves for every other route.
import { readFile, readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const dist = new URL("../dist/", import.meta.url);
const ssrDir = fileURLToPath(new URL("../node_modules/.cache/landing-prerender/", import.meta.url));

await build({
  root,
  logLevel: "warn",
  build: {
    ssr: "src/landing/prerender.tsx",
    outDir: ssrDir,
    emptyOutDir: true,
    copyPublicDir: false,
    rollupOptions: { output: { entryFileNames: "prerender.mjs" } },
  },
  ssr: { noExternal: ["lucide-react"] },
});

const { render } = await import(pathToFileURL(`${ssrDir}prerender.mjs`).href);
const markup = render();
const shell = await readFile(new URL("index.html", dist), "utf8");
const mount = '<div id="root"></div>';
if (!shell.includes(mount)) throw new Error("dist/index.html has no empty #root to pre-render into.");
if (!markup.includes('class="lp"')) throw new Error("The landing page rendered unexpected markup.");

const assets = await readdir(new URL("assets/", dist));

// The app shell starts fetching the map app's code and styles alongside the entry
// script, instead of waiting for the entry to request them.
const appChunks = [
  ...assets.filter((name) => /^App-.+\.css$/.test(name)).map((name) => `<link rel="stylesheet" href="/assets/${name}" />`),
  ...assets.filter((name) => /^App-.+\.js$/.test(name)).map((name) => `<link rel="modulepreload" href="/assets/${name}" />`),
].join("\n    ");
await writeFile(
  new URL("app.html", dist),
  shell.replace(/<title>[^<]*<\/title>/, "<title>Pawlytics</title>").replace("</head>", `  ${appChunks}\n  </head>`),
);

// Preload the Latin subsets of the two landing fonts so the headline doesn't reflow on load.
const fontPreloads = [/^anek-latin-latin-wdth-normal-.+\.woff2$/, /^dm-sans-latin-wght-normal-.+\.woff2$/]
  .map((pattern) => assets.find((name) => pattern.test(name)))
  .filter(Boolean)
  .map((name) => `<link rel="preload" href="/assets/${name}" as="font" type="font/woff2" crossorigin />`)
  .join("\n    ");

const landing = shell
  .replace("</head>", `  ${fontPreloads}\n  </head>`)
  .replace('<html lang="en">', '<html lang="en" class="lp-html">')
  .replace(
    /<meta name="viewport"[^>]*>/,
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />',
  )
  .replace(mount, `<div id="root">${markup}</div>`);
await writeFile(new URL("index.html", dist), landing);
await rm(ssrDir, { recursive: true, force: true });

console.log(
  `Pre-rendered the landing page into dist/index.html (${Math.round(markup.length / 1024)} KB) and wrote dist/app.html.`,
);
