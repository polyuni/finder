// What the fields of closure.html make: the line for scripts/closures.txt, what is missing, and the address of the issue.
// No DOM. Tested by scripts/test_logic.mjs. scripts/closure_issue.py reads the line out of the issue: the same characters there.
import { parseClosures, dayMonth } from "../logic.js";

const REPO = "https://github.com/polyuni/finder";
const NOTE_MAX = 24; // more doesn't fit on a card
const NOTE = /^[\p{L}\p{N} &'’(),.:+!?/–-]*$/u;
const tidy = (text) => text.trim().replace(/\s+/g, " ");
const hours = (f) => (f.opens && f.closes ? `${f.opens}-${f.closes}` : "");

// f: { who, from, to, reason, opens, closes, src, note }, all of them text. An empty "to" means one day
export function closureLine(f) {
  const fields = { reason: f.reason, reopen: hours(f), src: f.src };
  const words = Object.entries(fields).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`);
  return [f.from, f.to || f.from, f.who.replace(/ /g, "_"), ...words, tidy(f.note)].filter(Boolean).join(" ");
}

// What is missing or wrong, in plain words. An empty list: the line is ready, and the site reads out of it what was filled in
export function missing(f) {
  const out = [], note = tidy(f.note), to = f.to || f.from;
  if (!f.who) out.push("Choose what is closed.");
  if (!f.from) out.push("Fill in the first closed day.");
  else if (to < f.from) out.push("The last closed day is before the first.");
  if (!f.opens !== !f.closes) out.push("Opening again: fill in both times, or neither.");
  else if (f.opens && f.opens >= f.closes) out.push("Opening again: it has to close later than it opens.");
  if (note.length > NOTE_MAX) out.push(`The note is too long: ${note.length} characters, ${NOTE_MAX} fit.`);
  if (!NOTE.test(note)) out.push("The note can only have letters, digits and simple punctuation.");
  if (out.length) return out;

  const [c] = parseClosures(closureLine(f));
  const read = c && [c.from, c.to, c.who, c.reason, c.reopen, c.note].join("|");
  return read === [f.from, to, f.who, f.reason, hours(f), note].join("|") ? [] : ["The site can't read this line. Try simpler words in the note."];
}

// GitHub's page for a new issue, filled in. The workflow closure-issue.yml takes the line out of the code block
export function issueUrl(f, name) {
  const to = f.to || f.from, days = dayMonth(f.from) + (to === f.from ? "" : ` to ${dayMonth(to)}`);
  const body = `For \`scripts/closures.txt\`:\n\n\`\`\`\n${closureLine(f)}\n\`\`\`\n\n${name}, ${days}`;
  const query = { labels: "closure", title: `Closure: ${name}, ${days}`, body };
  return `${REPO}/issues/new?${Object.entries(query).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}`;
}
