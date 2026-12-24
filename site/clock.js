// The one clock: every "what time is it?" of the app is asked here, never with new Date() or Date.now() directly.
// Test mode (js/test/) can put another time in its place; without it this is the device's clock.
let shown = null; // the moment the guided tour shows (js/tour/content.js): it stands still
export const showMoment = (ms) => { shown = ms; };
export const nowMs = () => shown ?? realMs();
export const nowDate = () => new Date(nowMs());
// For what is remembered on the device or sent: also right while the tour shows another moment
export const realMs = () => globalThis.testMode?.now() ?? Date.now();
