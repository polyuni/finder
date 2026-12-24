// The form for messages: what the service would answer. Nothing that is typed ever leaves this device.
import { fake } from "./state.js";

const SLOW = 5000; // ms
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Does the service take messages? real: what the real one says
export const takesMessages = (real) => { const how = fake("feedback"); return how ? how !== "off" : !!real; };
// The answer to what goes to /feedback: [status, answer]
export async function feedbackAnswer(method) {
  if (method !== "POST") return [405, { error: "method not allowed" }];
  const how = fake("feedback");
  if (how === "slow") await wait(SLOW);
  if (how === "fails") throw new TypeError("Failed to fetch (test mode)");
  if (how === "many") return [429, { error: "too many for now", why: "today" }];
  return [200, { sent: true }];
}
