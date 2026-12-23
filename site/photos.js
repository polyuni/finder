// The photos of the study places and dishes: smaller ones where the server has them. sw.js keeps them on the device.

/* ---- Smaller ones ---- */

// The photos of UZH's dishes are as big as the kitchen's camera made them, up to 8 MB. The server of their menus also makes
// smaller ones, in fixed widths. ETH's servers have one size only
const DISHES = "https://storage.googleapis.com/dish-images-prod/", SMALLER = "https://app.food2050.ch/_next/image";

const onPhone = () => Math.min(screen.width, screen.height) < 600;
// One width for the cards and the popup, sharp in both: so the popup has its photo at once
export const smaller = (url, width = onPhone() ? 750 : 1080) =>
  url?.startsWith(DISHES) ? `${SMALLER}?${new URLSearchParams({ url, w: width, q: 75 })}` : url || "";
// The photo as it was, for when the smaller one doesn't load
export const asItWas = (url) => (url?.startsWith(SMALLER) ? new URL(url).searchParams.get("url") || "" : "");

/* ---- Kept on the device by sw.js ---- */

const fromElsewhere = (url) => url.startsWith("https:") && !url.startsWith(`${location.origin}/`);

// A photo of another site that is broken: sw.js can't see that, so it is told not to keep it
function failed({ target: im, isTrusted }) {
  if (im.localName !== "img" || !isTrusted || !im.src || !fromElsewhere(im.src)) return;
  navigator.serviceWorker?.controller?.postMessage({ badPhoto: im.src });
}

export function startPhotos() {
  addEventListener("error", failed, true); // on the window: before the page puts something else in its place
}
