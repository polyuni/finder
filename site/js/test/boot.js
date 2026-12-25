// Test mode is on: put the fakes in place, before app.js starts. Everything the app itself knows of test mode is
// globalThis.testMode: now() for clock.js, season() for seasons.js, sun() for sun.js, buddy() for buddy.js, tour() and tourLeftOut() for the
// guided tour, connect() at the end of app.js. buddy-setup.html has the fakes too, but not the panel: that needs the app.
import { sandboxStorage, fake, now, raw, appSet } from "./state.js";
import { fakeNetwork } from "./network.js";
import { fakeDevice } from "./device.js";
import { buildPanel, connectPanel } from "./panel.js";
import { fakeSun } from "./map.js";
import { buddySwitch } from "./buddy.js";
import { loginSwitch } from "./login.js";

// A step of the tour whose target isn't on the page: the tour says this and goes on
const tourLeftOut = (step, why) => `Tour: step ${step} is left out, ${why}`;

sandboxStorage(); fakeNetwork(); fakeDevice();
if (!raw.get("test:app:tour")) appSet("tour", { done: true }); // the guided tour only comes by itself when the panel asks for it
globalThis.testMode = { now, season: () => fake("season"), sun: fakeSun, buddy: buddySwitch, login: loginSwitch, tour: () => fake("tourpages"), tourLeftOut, connect: connectPanel };
window.setLook?.(); // light or dark, as chosen in test mode
if (document.querySelector("#main")) buildPanel();
