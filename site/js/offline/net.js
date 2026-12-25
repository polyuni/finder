// What the page knows of the connection, and the data files (data/*) that tell it. navigator.onLine isn't enough: with bad reception it
// says true while nothing arrives. sw.js gives a file from the device when the network says nothing for a moment, and marks it with the
// header x-copy: "slow", or "off" when nothing can be reached.
let how = "", round = ""; // how: of the last time all files were asked for, round: of the time that is under way

export const isOff = () => navigator.onLine === false || how === "off";
export const isPoor = () => isOff() || how === "slow"; // off, or so slow that the numbers are saved ones

const WORSE = { off: 2, slow: 1, "": 0 };
const note = (mark) => { if (WORSE[mark || ""] > WORSE[round]) round = mark; };
export const startRound = () => { round = ""; };
export const endRound = () => { how = round; };

// Without sw.js (a private window, or the very first minute) nothing is on the device: then what the page has already read stays
const lastRead = new Map();
async function read(path, here, kind) {
  let res;
  try { res = await fetch(path, { cache: here ? "force-cache" : "no-cache" }); } catch (error) {
    note("off"); if (lastRead.has(path)) return lastRead.get(path);
    throw error;
  }
  note(res.headers.get("x-copy"));
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  const answer = await res[kind](); lastRead.set(path, answer);
  return answer;
}
// here: only what is on the device, without asking the network again. For answers that came late (sw.js has them by then)
export const filesOf = (here) => ({ json: (path) => read(path, here, "json"), text: (path) => read(path, here, "text") });
