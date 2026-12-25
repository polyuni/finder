// Sharing: one function for everything that can be shared. Phones (and some computers) have a menu of their own for it, with WhatsApp,
// Messages, Mail and so on; everywhere else a small popup has "Copy link" and plain links. No scripts or buttons of other companies.
// What is shared: a title, a short text and a link that stays right (links.js). Never anything about who shares: no place where
// they are, no filters, no sync code, and no numbers that are old soon.
import { t } from "./i18n.js";
import { siteAddress } from "./links.js";
import { esc, ic } from "../logic.js";

let popup = null;
const app = () => ({ title: "PolyUni Finder", text: t("share.appText"), link: "" });
const addressOf = ({ link }) => siteAddress() + (link ? `#${link}` : "");

// Where else it can go. The text and the address are encoded: a "&" or "#" in them would end them otherwise
export function waysOf({ title, text }, url) {
  const e = encodeURIComponent;
  return [
    ["WhatsApp", "msg", `https://wa.me/?text=${e(`${text}\n${url}`)}`],
    ["Telegram", "nav", `https://t.me/share/url?url=${e(url)}&text=${e(text)}`],
    [t("share.email"), "mail", `mailto:?subject=${e(title)}&body=${e(`${text}\r\n${url}`)}`],
  ];
}

// The phone's own menu. It has to be asked for right in the tap, with nothing to wait for before it, or iPhones refuse
export function share(what) {
  const url = addressOf(what), { title, text } = what;
  if (!navigator.share) return openPopup(what, url);
  try {
    navigator.share({ title, text, url }).catch((error) => {
      // closed by the person, or tapped twice while it is already open: nothing went wrong
      if (!["AbortError", "InvalidStateError"].includes(error?.name)) openPopup(what, url);
    });
  } catch { openPopup(what, url); }
}

/* ---- The popup, where there is no such menu ---- */
const popupHtml = (what, url) => `<div class="scin shbox"><button class="schx" type="button" data-act="close" aria-label="${t("common.close")}">${ic("x")}</button>
  <div class="st"><h2 id="shareTitle">${t("settings.share")}</h2><p>${esc(what.text)}</p></div>
  <code class="shlink" translate="no">${esc(url)}</code>
  <button class="btn main" type="button" data-act="copylink" data-url="${esc(url)}">${ic("link")}<span aria-live="polite">${t("share.copy")}</span></button>
  <div class="shways">${waysOf(what, url).map(([name, icon, href]) => `<a class="btn" href="${esc(href)}" target="_blank" rel="noopener">${ic(icon)}<span>${name}</span></a>`).join("")}</div></div>`;
function openPopup(what, url) {
  if (!popup) {
    popup = Object.assign(document.createElement("dialog"), { className: "prefs scope", id: "sharePopup" });
    popup.setAttribute("aria-labelledby", "shareTitle");
    popup.addEventListener("click", (e) => { if (e.target === popup || e.target.closest("a")) popup.close(); });
    document.body.append(popup);
  }
  popup.innerHTML = popupHtml(what, url);
  if (!popup.open) popup.showModal();
}

/* ---- The buttons ---- */
// The icon in popups and on the map's cards. It keeps what it shares: the lists may have changed until somebody taps it
export const shareButton = ({ title, text, link }, look = "close shr") => (!link ? "" : `<button class="${look}" type="button" data-act="share" data-title="${esc(title)}" data-text="${esc(text)}" data-link="${esc(link)}" aria-label="${t("share.name", { name: esc(title) })}">${ic("share")}</button>`);

// "Link copied" on the button itself: a message at the bottom would be under the popup
async function copy(button) {
  const url = button.dataset.url || siteAddress(), label = button.querySelector("span"), box = button.parentElement.querySelector(".shlink");
  try { await navigator.clipboard.writeText(url); } catch {
    if (box) getSelection().selectAllChildren(box); // to copy it by hand
    label.textContent = t("share.notCopied"); return;
  }
  label.textContent = t("share.copied");
  clearTimeout(copy.back); copy.back = setTimeout(() => { label.textContent = t("share.copy"); }, 2500);
}
export const shareActions = {
  share: ({ dataset: { title, text, link } }) => share({ title, text, link }),
  shareapp: () => share(app()),
  copylink: (button) => { copy(button); },
};
