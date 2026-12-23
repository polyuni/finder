// Where the keyboard is: it goes into a popup, stays in it, comes back to the button that opened it, and isn't lost when a
// part of the page is drawn again.

const REACHABLE = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex='0']";
const reachable = (box) => [...box.querySelectorAll(REACHABLE)].filter((x) => x.getClientRects().length > 0);

// What tells the parts of a page apart, the best first
const MARKS = ["id", "data-k", "data-save", "data-dfav", "data-msel", "data-pin", "data-act", "href"];

// Finds an element again after the page was drawn again: the same mark, and the same place among those that share it
export function trace(el, root = document) {
  const mark = MARKS.find((name) => el.hasAttribute(name));
  const same = mark ? `${el.localName}[${mark}="${CSS.escape(el.getAttribute(mark))}"]` : el.localName;
  const at = [...root.querySelectorAll(same)].indexOf(el);
  return () => (el.isConnected ? el : root.querySelectorAll(same)[at] ?? null);
}

// Draws a part of the page again. What had the focus in it has it afterwards too
export function keepFocus(root, draw) {
  const el = document.activeElement;
  if (!root || el === root || !root.contains(el)) return draw();
  const find = trace(el, root), done = draw();
  if (!root.contains(document.activeElement)) find()?.focus({ preventScroll: true });
  return done;
}

// Tab in a popup: after the last button comes the first one, and the other way round
export function stayInside(box, event) {
  const all = reachable(box), at = document.activeElement;
  if (!all.length) return;
  const [edge, next] = event.shiftKey ? [all[0], all.at(-1)] : [all.at(-1), all[0]];
  if (box.contains(at) && at !== box && at !== edge) return; // the browser goes on by itself
  event.preventDefault();
  next.focus();
}

// Up and down in a menu
export function moveInMenu(menu, event) {
  const all = reachable(menu), at = all.indexOf(document.activeElement);
  const to = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: -1 }[event.key];
  if (to == null || !all.length) return;
  event.preventDefault();
  all.at(to % all.length).focus();
}
