// The site on localhost for the guided tour's pictures (render_tour.mjs) and its tests: the files of a folder, with the tour's own data
// instead of site/data (tour_data.mjs). So it needs no other server and shows the same every day. And the browser: Playwright.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { extname, join } from "node:path";
import { dataFiles } from "./tour_data.mjs";

const require = createRequire(import.meta.url);
function playwright() {
  try { return require("playwright"); } catch { /* installed for the whole computer */ }
  try { return require(join(execSync("npm root -g").toString().trim(), "playwright")); } catch { throw new Error("Playwright isn't installed (npx playwright install chromium)"); }
}
// looked for only when a browser is started: render_tour.mjs --check needs none, and runs before Playwright is installed (tour-pictures.yml)
let found;
export const chromium = { launch: (options) => (found ??= playwright()).chromium.launch(options) };
export const SITE = new URL("../site/", import.meta.url).pathname;
export const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

const TYPE = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".txt": "text/plain",
};
// day: the day the data is for. → { root: address, asked: every file that was asked for, close() }
export async function serveSite({ folder = SITE, day } = {}) {
  const asked = new Set(), data = dataFiles(day);
  const read = async (path) => {
    if (path.startsWith("data/")) { if (path.slice(5) in data) return data[path.slice(5)]; throw new Error("no such data"); }
    const body = await readFile(join(folder, path)); asked.add(path); return body;
  };
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname).slice(1), file = !path || path.endsWith("/") ? `${path}index.html` : path;
    try { const body = await read(file); res.writeHead(200, { "Content-Type": TYPE[extname(file)] || "text/plain" }).end(body); } catch { res.writeHead(404).end(); }
  }).listen(0);
  await new Promise((ok) => { server.once("listening", ok); });
  return { root: `http://localhost:${server.address().port}/`, asked, close: () => server.close() };
}

// For a page: its clock goes on from this moment, or from another one after setClock(ms)
export const clockAt = (ms) =>
  `{ const Real = Date; let ahead = ${ms} - Real.now(); globalThis.setClock = (to) => { ahead = to - Real.now(); }; globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + ahead); } static now() { return Real.now() + ahead; } }; }`;
// For a page: the 3D map is there, but nothing is drawn on it (here it is drawn in software, which takes long)
export const NODRAW = "for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {};";
