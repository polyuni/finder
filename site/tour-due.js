// When the guided tour (tour.js) comes up by itself: for a new visitor on the start page and, if it wasn't started then, once
// more on the third visit. Never again after it was started, and never for people who already used the app before.
// Kept on this device only: { visits, seen: when the app was last open (ms), asked: how often its first card was shown, done }.
// Nothing is kept for the others, and nothing comes up where nothing can be kept (it would come back every time).
import { realMs } from "./clock.js";

const KEY = "tour", AWAY = 30 * 60e3; // opened again after this long: a new visit

export const tourDue = (s) => !!s && !s.done && (s.asked ? s.asked === 1 && s.visits >= 3 : s.visits === 1);
export const visited = (s, now) => ({ ...s, visits: s.visits + (now - s.seen >= AWAY ? 1 : 0), seen: now });

const state = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const keep = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* not kept: then it isn't due either */ } };
const counting = (f) => { const s = state(); if (s && !s.done) keep(f(s)); };

// Called before the app keeps anything: a new visitor is one whose browser has nothing of it yet
export function firstLook() {
  try { if (localStorage.length === 0) keep({ visits: 1, seen: realMs(), asked: 0 }); } catch { /* nothing can be kept */ }
}
// The app was opened or came back to the front; it went to the back
export const lookIn = () => counting((s) => visited(s, realMs()));
export const lookAway = () => counting((s) => ({ ...s, seen: realMs() }));
export const isTourDue = () => tourDue(state());
// Its first card is shown (closed without an answer, that counts as "Skip" too); it was started
export const tourShown = () => counting((s) => ({ ...s, asked: s.asked + 1 }));
export const tourStarted = () => keep({ done: true });
