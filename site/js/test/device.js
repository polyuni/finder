// Faked device: phone type, installed app, reduced motion, location, connection, 3D graphics.
import { fake } from "./state.js";

const UA = {
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  android: "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
};
const over = (obj, key, get) => Object.defineProperty(obj, key, { configurable: true, get });
const proto = (key) => { const { get } = Object.getOwnPropertyDescriptor(Navigator.prototype, key) || {}; return () => get?.call(navigator); };

function geolocation() {
  const real = proto("geolocation")(), queryReal = navigator.permissions?.query.bind(navigator.permissions);
  const answer = (ok, no) => {
    const l = fake("location");
    if (l === "denied") return no?.({ code: 1, message: "denied (test mode)" });
    if (!l?.at) return; // switched back in the meantime: the page is about to load again
    ok({ coords: { latitude: l.at[0], longitude: l.at[1], accuracy: 10 }, timestamp: Date.now() });
  };
  const faked = { getCurrentPosition: (ok, no) => setTimeout(answer, 200, ok, no), watchPosition: (ok, no) => { setTimeout(answer, 200, ok, no); return 0; }, clearWatch() {} };
  over(navigator, "geolocation", () => !fake("location") ? real : fake("location") === "unsupported" ? undefined : faked);
  if (queryReal) navigator.permissions.query = (q) => q.name === "geolocation" && fake("location")
    ? Promise.resolve({ state: fake("location").at ? "granted" : "denied" }) : queryReal(q);
}

function phone() {
  const ua = proto("userAgent"), media = window.matchMedia.bind(window), standalone = proto("standalone");
  const installed = () => fake("addapp") === "installed";
  over(navigator, "userAgent", () => UA[fake("phone")] || ua());
  over(navigator, "standalone", () => installed() || standalone());
  const yes = (q) => installed() && /display-mode:\s*standalone/.test(q) || fake("motion") && /prefers-reduced-motion:\s*reduce/.test(q);
  window.matchMedia = (q) => yes(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : media(q);
  // Chrome offers to install the site when it isn't installed; the app would then forget the faked "installed"
  addEventListener("beforeinstallprompt", (e) => { if (fake("addapp")) e.stopImmediatePropagation(); });
}

function graphics() {
  const real = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return fake("map3d") && /webgl/.test(kind) ? null : real.call(this, kind, ...more); };
}

// Data saver and a very slow connection: photos.js then loads nothing ahead
const CONNECTION = { saver: { saveData: true, effectiveType: "4g" }, slow: { saveData: false, effectiveType: "2g" } };

export function fakeDevice() {
  const online = proto("onLine"), connection = proto("connection");
  over(navigator, "onLine", () => fake("offline") === "1" ? false : online());
  over(navigator, "connection", () => CONNECTION[fake("offline")] || connection());
  geolocation(); phone(); graphics();
}
