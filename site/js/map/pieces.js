// Long calculations in pieces, so that the page can draw and answer in between. The calculation is a generator: it can stop at each "yield".
const PIECE = 8; // ms

// Lets the browser draw. A message, because a timer would wait at least 4 ms each time
let channel = null;
const waits = [];
export const breathe = () => new Promise((go) => {
  if (!channel) { channel = new MessageChannel(); channel.port1.onmessage = () => waits.shift()?.(); }
  waits.push(go); channel.port2.postMessage(0);
});

// await pause() in a loop: breathes whenever the last time was long enough ago. wait: what else to wait for then, a good moment
export function pacer(wait) {
  let since = performance.now();
  return async () => { if (performance.now() - since > PIECE) { await breathe(); await wait?.(); since = performance.now(); } };
}
export async function inPieces(work, wait) {
  const pause = pacer(wait);
  for (;;) { const { done, value } = work.next(); if (done) return value; await pause(); }
}
// All of it now
export function atOnce(work) {
  for (;;) { const { done, value } = work.next(); if (done) return value; }
}
