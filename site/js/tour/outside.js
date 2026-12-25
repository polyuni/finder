// A tap next to the welcome card or the last card of the guided tour closes it. Only a real one counts: no swipe, nothing that began
// while the card was still coming (somebody who taps Next quickly), and not the tap that closes the list of the languages.
const WAIT = 500; // ms, so long after the card came nothing counts
const STILL = 10; // px, a finger that moves further swipes

// on: adds a listener to the window, card: the one that is open, since: when it came (performance.now()). → isTapOutside(click)
export function tapsOutside({ on, card, since }) {
  let down = null, isChoosing = false, chosen = -WAIT;
  const isNext = (e) => !!card() && !card().contains(e.target), isSelect = (e) => !!e.target.closest?.("select");
  on("pointerdown", (e) => {
    down = e.isPrimary && e.button === 0 && isNext(e) && !isChoosing && performance.now() - Math.max(since(), chosen) >= WAIT ? { card: card(), x: e.clientX, y: e.clientY } : null;
    isChoosing = isSelect(e); // its list lies over the page: the next tap next to the card only closes that
  });
  on("pointermove", (e) => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > STILL) down = null; });
  on("pointercancel", () => { down = null; });
  on("change", (e) => { if (isSelect(e)) { isChoosing = false; chosen = performance.now(); } });
  return (click) => {
    const began = down; down = null;
    return !!began && began.card === card() && isNext(click) && Math.hypot(click.clientX - began.x, click.clientY - began.y) <= STILL;
  };
}
