/* The tables of the sync service (worker.js), in one D1 database that is bound to the Worker as DB. To set it up, paste all of this into the
   Console tab of the database and run it. It can be run again at any time: it only adds what is missing.
   Comments only like this one: no two dashes, no semicolon and no quotes in them, whatever the Console makes of the text. */

/* How many of each thing came in on a day, for the limits per day. Only numbers */
CREATE TABLE IF NOT EXISTS day_counts (
  day TEXT NOT NULL,
  what TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, what)
);

/* Stars for study places: one row per place and device. who is a hash of the place and the random number of the device, so
   the table does not show what else a device has rated */
CREATE TABLE IF NOT EXISTS place_votes (
  place TEXT NOT NULL,
  who TEXT NOT NULL,
  stars INTEGER NOT NULL,
  PRIMARY KEY (place, who)
);

/* The sum of the stars of each place, so that a visit does not have to add up all of them */
CREATE TABLE IF NOT EXISTS place_totals (
  place TEXT NOT NULL PRIMARY KEY,
  stars INTEGER NOT NULL,
  votes INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS place_totals_votes ON place_totals (votes);

/* Reports (closed, full, locked and so on): one row per day, place and device, deleted when the day is over. who is a hash of all three */
CREATE TABLE IF NOT EXISTS place_reports (
  day TEXT NOT NULL,
  place TEXT NOT NULL,
  who TEXT NOT NULL,
  kind TEXT NOT NULL,
  PRIMARY KEY (day, place, who)
);

/* How many people reported the same thing on a day, deleted together with the reports */
CREATE TABLE IF NOT EXISTS place_report_totals (
  day TEXT NOT NULL,
  place TEXT NOT NULL,
  kind TEXT NOT NULL,
  people INTEGER NOT NULL,
  PRIMARY KEY (day, place, kind)
);

/* The messages from the form under Settings. Only the owner of the database can read them. day: of the message, no time. email is
   empty unless somebody gave one, page and device (phone or desktop) are only in messages from before 2027. state is new or done, for
   possible spam it is spam or spam done. Deleted after 12 months, the email address after 180 days */
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  email TEXT COLLATE NOCASE,
  page TEXT,
  device TEXT,
  state TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS feedback_day ON feedback (day);

/* How often something was counted on a day. what is view (name: the page), first (the kind of device, for the first visit of a
   browser on a day), error (the file, the line and what went wrong) or failed (the file that could not be loaded). Only totals:
   nothing says who, when on that day, or what belongs together. Deleted after 400 days */
CREATE TABLE IF NOT EXISTS hits (
  day TEXT NOT NULL,
  what TEXT NOT NULL,
  name TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, what, name)
);

/* The check of every 10 minutes whether the site can be reached: one row per day. aged: how many checks knew the age of the data,
   age_sum and age_most in minutes, old: how many times it was older than an hour. last_at in ms, last_state is good, slow or failed */
CREATE TABLE IF NOT EXISTS checks (
  day TEXT NOT NULL PRIMARY KEY,
  good INTEGER NOT NULL,
  slow INTEGER NOT NULL,
  failed INTEGER NOT NULL,
  aged INTEGER NOT NULL,
  age_sum INTEGER NOT NULL,
  age_most INTEGER NOT NULL,
  old INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  last_state TEXT NOT NULL,
  last_age INTEGER
);

/* The login by email (switched off until the Worker has its secret and a sending service). No email address is kept anywhere: who is a
   keyed hash of it (HMAC-SHA-256 with the secret LOGIN_SECRET), box the same of the mailbox, without what follows a plus.
   One row per mailbox for the last code that was sent: code is a keyed hash too, ask the hash of a random number that only the browser
   that asked for the code has. until and sent_at in ms, tries: how many codes were typed, sent: how many mails went there on that day.
   Deleted on the next day */
CREATE TABLE IF NOT EXISTS login_codes (
  box TEXT NOT NULL PRIMARY KEY,
  who TEXT NOT NULL,
  ask TEXT NOT NULL,
  code TEXT NOT NULL,
  until INTEGER NOT NULL,
  tries INTEGER NOT NULL,
  sent_at INTEGER NOT NULL,
  day TEXT NOT NULL,
  sent INTEGER NOT NULL
);

/* An account: who it is, its sync code, the day it was made and the last day it was used. Deleted 400 days after that */
CREATE TABLE IF NOT EXISTS login_accounts (
  who TEXT NOT NULL PRIMARY KEY,
  sync TEXT NOT NULL,
  made TEXT NOT NULL,
  used TEXT NOT NULL
);

/* Where an account is logged in: the hash of a random number that only this browser has, and the day until which it counts */
CREATE TABLE IF NOT EXISTS login_sessions (
  session TEXT NOT NULL PRIMARY KEY,
  who TEXT NOT NULL,
  until TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS login_sessions_who ON login_sessions (who);
