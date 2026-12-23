// Test mode is on: put the fakes in place, before app.js starts. Everything the app itself knows of test mode is
// globalThis.testMode: now() for clock.js, season() for seasons.js, sun() for sun.js, connect() at the end of app.js.
import { sandboxStorage, fake, now, raw, appSet } from "./state.js";
import { fakeNetwork } from "./network.js";
import { fakeDevice } from "./device.js";
import { buildPanel, connectPanel } from "./panel.js";
import { fakeSun } from "./map.js";

sandboxStorage(); fakeNetwork(); fakeDevice();
if (!raw.get("test:app:tour")) appSet("tour", { done: true }); // the guided tour only comes by itself when the panel asks for it
globalThis.testMode = { now, season: () => fake("season"), sun: fakeSun, connect: connectPanel };
window.setLook?.(); // light or dark, as chosen in test mode
buildPanel();
