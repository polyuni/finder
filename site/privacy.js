// The privacy page (privacy.html), in the language of the site: shows the parts about the study buddy, messages, counting and the login only while there are such, and deletes
// what this site keeps in the browser. The list of it is the page itself: every <code class="stored">.
import { buddyOn } from "./buddy.js";
import { askService, features, learnFeatures, loginOn } from "./js/service.js";

const $ = (id) => document.getElementById(id);

/* ---- Another language than English: each sentence of the page, and those below, by its English text ---- */
let words = {};
const say = (text) => words[text] ?? text;
const QUESTION = "Delete everything this site keeps on this device? Your settings, favorites and sync code will be gone. This can’t be undone.";
const DELETED = "Deleted. When you open the site again, it starts like on your first visit.";
const FAILED = "That didn’t work here. You can delete the data of this site in your browser’s settings.";
const PARTS = "h1, h2, h3, li, dt, dd, summary, button, a.btn, .prv p, details p > b"; // each of them is one sentence or paragraph
async function translate() {
  try { words = await globalThis.pickedWords.file; } catch { document.documentElement.lang = "en"; }
  for (const part of document.querySelectorAll(PARTS)) { const html = part.innerHTML.trim(); if (words[html]) part.innerHTML = words[html]; }
  if (words["Privacy · PolyUni Room Finder"]) document.title = words["Privacy · PolyUni Room Finder"];
  delete document.documentElement.dataset.words; // the page may be seen now
}

// By name, not everything there is: another site under the same address (polyuni.github.io/…) shares this storage
function deleteKept() {
  for (const { textContent: key } of document.querySelectorAll(".stored")) {
    if (localStorage.getItem(key) !== null) localStorage.removeItem(key);
  }
}
// sw.js stops loading and saving, and says so: it may be in the middle of it
const stopWorker = (worker) => new Promise((done) => {
  if (!worker) return done();
  const { port1, port2 } = new MessageChannel(); port1.onmessage = done; setTimeout(done, 3000);
  worker.postMessage({ stop: true }, [port2]);
});
// The offline copy (sw.js). The worker goes first, so that it doesn't save anything again
async function deleteCopy() {
  const worker = await navigator.serviceWorker?.getRegistration();
  await stopWorker(worker?.active);
  await worker?.unregister();
  if (!globalThis.caches) return;
  const copies = (await caches.keys()).filter((name) => name.startsWith("rf-"));
  await Promise.all(copies.map((name) => caches.delete(name)));
}

async function deleteAll() {
  if (!confirm(say(QUESTION))) return;
  $("delete").disabled = true;
  try {
    deleteKept();
    await deleteCopy();
    $("deleted").textContent = say(DELETED);
  } catch {
    $("deleted").textContent = say(FAILED);
    $("delete").disabled = false;
  }
  setLook();
}

const showParts = (name, on) => {
  for (const part of document.querySelectorAll(`[data-${name}]`)) part.hidden = !on;
  for (const part of document.querySelectorAll(`[data-no${name}]`)) part.hidden = on;
};
// The service says whether it takes messages and counts visits. If it can't be reached, the page doesn't speak of a form that isn't
// there, but it says how visits are counted: on another day they may be
async function showFeatures() {
  const { answer } = await askService("/ratings"); learnFeatures(answer);
  showParts("feedback", !!features().feedback);
  showParts("hits", features().hits ?? !answer);
  showParts("login", loginOn());
}

translate().then(() => {
  for (const part of document.querySelectorAll("[data-buddy]")) part.hidden = !buddyOn();
  showFeatures();
  $("delete").addEventListener("click", deleteAll);
});
