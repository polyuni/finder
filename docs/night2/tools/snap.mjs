// snap.mjs SITEFOLDER OUT.json [lang] [only]: every text of every page, popup, sheet and menu, always in the same order. To compare before and after
import { createServer } from "node:http"; import { readFile, writeFile } from "node:fs/promises"; import { extname, join } from "node:path"; import { createRequire } from "node:module"; import { execSync } from "node:child_process";
const require = createRequire(import.meta.url); let chromium; try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require(join(execSync("npm root -g").toString().trim(), "playwright"))); }
const [SITE, OUT, LANG = "", ONLY = ""] = process.argv.slice(2);
const TYPE = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => { const path = decodeURIComponent(new URL(req.url, "http://x").pathname); try { const body = await readFile(join(SITE, path.endsWith("/") ? `${path}index.html` : path)); res.writeHead(200, { "Content-Type": TYPE[extname(path)] || (path.endsWith("/") ? "text/html" : "text/plain") }); res.end(body); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise((ok) => server.once("listening", ok)); const URL0 = `http://localhost:${server.address().port}/`;
const TIMES = { noon: "2027-01-13T11:10:00+01:00", evening: "2026-12-21T18:40:00+01:00", now: "2026-12-24T09:05:00+01:00", weekend: "2027-01-16T10:00:00+01:00" };
const PAGES = ["home", "study", "rooms", "mensa", "trends", "predict", "saved", "lab", "map"];
const SKIP = /^(tour|update|testexit|syncoff|addlater|addnever|truckmap|showmap|play)$/;
const ANSWER = { ratings: {}, features: { places: true, feedback: true, hits: false, login: false }, places: { day: "2027-01-13", ratings: { "space:HG E 19": [4.2, 5] }, reports: {} }, favs: [], updated: 5, likes: { d: {}, at: {} }, versions: [] };
const errors = [], all = {};
async function job(device, time, pages) {
  const phone = device === "phone", browser = await chromium.launch({ proxy: { server: "http://127.0.0.1:9", bypass: "localhost" } });
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, isMobile: phone, hasTouch: phone, serviceWorkers: "block", locale: "en-GB", timezoneId: "Europe/Zurich", reducedMotion: "reduce", geolocation: { latitude: 47.3764, longitude: 8.5481 }, permissions: ["geolocation"], deviceScaleFactor: .5 });
  await ctx.clock.setFixedTime(new Date(TIMES[time]));
  await ctx.route((u) => u.origin !== new URL(URL0).origin, (r) => /polyuni-sync/.test(r.request().url()) ? r.fulfill({ json: ANSWER, headers: { "access-control-allow-origin": "*" } }) : r.abort());
  await ctx.addInitScript(([lang]) => { if (location.protocol === "about:" || localStorage.getItem("tour")) return; for (const [k, v] of Object.entries({ theme: '"dark"', tour: '{"done":true}', addApp: '{"off":true}', still: "true", dev: '"abcdefabcdef"', favs: '["room:HG E 1.1"]', ...(lang && { lang: JSON.stringify(lang) }) })) localStorage.setItem(k, v); Math.random = () => .42; }, [LANG]);
  const page = await ctx.newPage(); let where = "";
  page.on("pageerror", (e) => errors.push(`${where}: ${e.message}`)); page.on("console", (m) => { if (m.type() === "error" && !/Failed to load|net::ERR|WebGL/.test(m.text())) errors.push(`${where}: ${m.text()}`); });
  const look = (name) => page.evaluate(() => {
    const out = [`title: ${document.title}`]; const walk = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: (n) => n.nodeType === 1 && /^(script|style|symbol|svg|head)$/i.test(n.localName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (n.nodeType === 3) { const s = n.data.replace(/\s+/g, " ").trim(); if (s) out.push(s); continue; }
      for (const a of ["aria-label", "title", "placeholder", "alt", "data-c", "data-tip", "aria-valuetext", "label"]) { const v = n.getAttribute(a); if (v) out.push(`[${a}] ${v}`); }
      if (n.localName === "input" && n.type !== "checkbox" && n.value) out.push(`[value] ${n.value}`);
    }
    return out;
  }).then((list) => { all[name] = list; });
  for (const p of pages) {
    where = `${device} ${time} ${p}`;
    await page.goto("about:blank"); await page.goto(`${URL0}#${p}`); await page.waitForFunction(() => document.querySelector("#main .view, #main .mapv, #main > *"), null, { timeout: 60000 }); await page.waitForTimeout(p === "map" ? 4000 : 700);
    await look(where);
    const things = await page.evaluate(() => {
      const kinds = {}, out = [];
      document.querySelectorAll("#nav [data-act], #main [data-act], #main a[href^='#'], #bellBtn, #main summary, #main select").forEach((e) => {
        const act = e.dataset.act || "", href = e.getAttribute("href") || "", kind = act ? `${act}|${e.dataset.k || ""}|${e.dataset.for || ""}|${/^(mtog|open|heart|like|rate|fav|hide|star)$/.test(act) ? "" : e.dataset.v || ""}` : href ? href.replace(/-.*/, "") : `${e.localName}|${e.id}|${e.name || ""}`;
        const most = href && !act ? 6 : /^(tdday|day|mtog|open)/.test(act) ? 2 : 1; kinds[kind] = (kinds[kind] || 0) + 1;
        if (kinds[kind] <= most) out.push([kind, kinds[kind] - 1]);
      });
      return out;
    });
    let n = 0;
    for (const [kind, at] of things) {
      const [act] = kind.split("|"); if (SKIP.test(act) || (p === "map" && ++n > 45)) continue;
      const name = `${where} > ${kind} ${at}`;
      const done = await page.evaluate(([kind, at]) => {
        const find = () => { let k = 0; for (const e of document.querySelectorAll("#nav [data-act], #main [data-act], #main a[href^='#'], #bellBtn, #main summary, #main select")) { const act = e.dataset.act || "", href = e.getAttribute("href") || "", kd = act ? `${act}|${e.dataset.k || ""}|${e.dataset.for || ""}|${/^(mtog|open|heart|like|rate|fav|hide|star)$/.test(act) ? "" : e.dataset.v || ""}` : href ? href.replace(/-.*/, "") : `${e.localName}|${e.id}|${e.name || ""}`; if (kd === kind && k++ === at) return e; } };
        const e = find(); if (!e || e.localName === "select") return false; e.click(); return true;
      }, [kind, at]);
      if (!done) continue;
      await page.waitForTimeout(p === "map" ? 500 : 230); await look(name);
      // what opened: its own buttons too, one level deeper
      const inner = await page.evaluate(() => [...document.querySelectorAll("dialog[open] [data-act], #bsheet [data-act], #dmenu [data-act], dialog[open] summary")].map((e, i) => [i, e.dataset.act || "summary", e.dataset.v || "", e.dataset.k || ""]).filter(([, a, v, k], i, L) => L.findIndex((x) => x[1] === a && x[2] === v && x[3] === k) === i).slice(0, 45));
      for (const [, a, v, k] of inner) {
        if (SKIP.test(a) || /^(close|sheetx|sheetdone|pkclose|share|copycode|sheetlink|legi|tdgo|look|theme)$/.test(a) || (all.deep ??= new Set()).has(`${device}${p}${kind.split("|")[0]}${a}${v}${k}`)) continue; all.deep.add(`${device}${p}${kind.split("|")[0]}${a}${v}${k}`);
        const ok = await page.evaluate(([a, v, k]) => { const e = [...document.querySelectorAll("dialog[open] [data-act], #bsheet [data-act], #dmenu [data-act], dialog[open] summary")].find((e) => (e.dataset.act || "summary") === a && (e.dataset.v || "") === v && (e.dataset.k || "") === k); if (!e) return false; e.click(); return true; }, [a, v, k]);
        if (ok) { await page.waitForTimeout(180); await look(`${name} >> ${a} ${v} ${k}`); }
      }
      await page.evaluate((h) => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); document.querySelector("#bsheet .mpx, #bsheet [data-act=sheetx]")?.click(); document.querySelector("#bsback")?.click(); document.querySelectorAll("[popover]:popover-open").forEach((e) => e.hidePopover()); if (location.hash !== h) location.hash = h; document.body.click(); }, `#${p}`);
      await page.waitForTimeout(p === "map" ? 250 : 120);
    }
    if (p === "home") for (const word of ["hg", "caf", "pasta", "xyzq", "cab g", "zentrum"]) { await page.evaluate((w) => { const q = document.querySelector("#q"); q.focus(); q.value = w; q.dispatchEvent(new Event("input", { bubbles: true })); }, word); await page.waitForTimeout(300); await look(`${where} ? ${word}`); }
  }
  await browser.close();
}
const jobs = []; for (const d of ["phone", "desktop"]) for (const t of Object.keys(TIMES)) for (const group of t === "noon" ? [PAGES.slice(0, 3), PAGES.slice(3, 8), ["map"]] : t === "now" ? [PAGES.slice(0, 4), PAGES.slice(4)] : [PAGES.slice(0, 4)]) if (!ONLY || `${d} ${t} ${group}`.includes(ONLY)) jobs.push([d, t, group]);
await Promise.all([1, 2, 3].map(async () => { while (jobs.length) { const j = jobs.shift(), t0 = Date.now(); try { await job(...j); } catch (e) { errors.push(`${j}: ${e.message.split("\n")[0]}`); } console.log(j.join(" "), Math.round((Date.now() - t0) / 1000), "s"); } }));
delete all.deep; await writeFile(OUT, JSON.stringify(all)); console.log(Object.keys(all).length, "states;", [...new Set(Object.values(all).flat())].length, "different texts"); console.log([...new Set(errors)].slice(0, 30).join("\n") || "no errors");
process.exit(0);
