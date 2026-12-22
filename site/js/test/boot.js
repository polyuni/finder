// Test mode is on: put the fakes in place, before app.js starts. Everything the app itself knows of test mode is
// globalThis.testMode: now() for clock.js, season() for seasons.js, connect() at the end of app.js.
import { sandboxStorage, fake, now } from "./state.js";
import { fakeNetwork } from "./network.js";
import { fakeDevice } from "./device.js";
import { buildPanel, connectPanel } from "./panel.js";

sandboxStorage(); fakeNetwork(); fakeDevice();
globalThis.testMode = { now, season: () => fake("season"), connect: connectPanel };
window.setLook?.(); // light or dark, as chosen in test mode
buildPanel();
