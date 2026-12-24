// TEST MODE, temporary: the only file index.html knows. How to remove it all: docs/TESTING.md.
// It shows the reminder on every visit, and loads the rest only after ?test=1 (kept until "Exit test mode").
(() => {
  const REMINDER = "Test mode still included: remove before release";
  let on = new URLSearchParams(location.search).get("test") === "1";
  try {
    if (on) localStorage.setItem("test:on", "1");
    on = localStorage.getItem("test:on") === "1";
  } catch { /* private mode: only while ?test=1 is in the address */ }

  if (on) {
    // written into the page, so that it runs before app.js; the same ?v= as this file
    const here = document.currentScript.src, at = (file) => new URL(file, here).pathname + new URL(here).search;
    const first = /(privacy|buddy-setup)\.html$/.test(location.pathname) ? "boot.js" : "begin.js"; // begin.js: waits for the texts, then boot.js
    try { const mine = JSON.parse(localStorage.getItem("test:app:lang")); if (mine) window.pickWords?.(mine); } catch { /* the real one */ }
    document.write(`<link rel="stylesheet" href="${at("test.css")}"><script type="module" src="${at(first)}"><\/script>`);
  }

  const note = (tag) => Object.assign(document.createElement(tag), { className: "testnote", textContent: REMINDER });
  addEventListener("DOMContentLoaded", () => {
    const p = note("p"); p.style.gridColumn = "1 / -1"; // not in the About part: phones don't show that
    document.querySelector("#foot .wrap")?.append(p);
    // app.js adds the menu each time it opens
    new MutationObserver((list) => {
      for (const { addedNodes } of list) for (const el of addedNodes) if (el.id === "dmenu") el.append(note("small"));
    }).observe(document.body, { childList: true });
  });
})();
