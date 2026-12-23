// The photos of the study places and dishes: smaller ones where the server has them.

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
