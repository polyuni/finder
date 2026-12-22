// The one clock: every "what time is it?" of the app is asked here, never with new Date() or Date.now() directly.
// Test mode (js/test/) can put another time in its place; without it this is the device's clock.
export const nowMs = () => globalThis.testMode?.now() ?? Date.now();
export const nowDate = () => new Date(nowMs());
