// The privacy page (privacy.html): shows the part about the study buddy once that is switched on, and deletes what this
// site keeps in the browser. The list of it is the page itself: every <code class="stored">.
import { buddyOn } from "./buddy.js";

const $ = (id) => document.getElementById(id);
const QUESTION = "Delete everything this site keeps on this device? Your settings, favorites and sync code will be gone. This can’t be undone.";

// By name, not everything there is: another site under the same address (polyuni.github.io/…) shares this storage
function deleteKept() {
  for (const { textContent: key } of document.querySelectorAll(".stored")) {
    if (localStorage.getItem(key) !== null) localStorage.removeItem(key);
  }
}
// The offline copy (sw.js). The worker goes first, so that it doesn't save anything again
async function deleteCopy() {
  const worker = await navigator.serviceWorker?.getRegistration();
  await worker?.unregister();
  if (!globalThis.caches) return;
  const copies = (await caches.keys()).filter((name) => name.startsWith("rf-"));
  await Promise.all(copies.map((name) => caches.delete(name)));
}

async function deleteAll() {
  if (!confirm(QUESTION)) return;
  $("delete").disabled = true;
  try {
    deleteKept();
    await deleteCopy();
    $("deleted").textContent = "Deleted. When you open the site again, it starts like on your first visit.";
  } catch {
    $("deleted").textContent = "That didn’t work here. You can delete the data of this site in your browser’s settings.";
    $("delete").disabled = false;
  }
  setLook();
}

for (const part of document.querySelectorAll("[data-buddy]")) part.hidden = !buddyOn();
$("delete").addEventListener("click", deleteAll);
