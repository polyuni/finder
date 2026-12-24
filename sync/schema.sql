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

/* The messages from the form under Settings. Only the owner of the database can read them. day: of the message, no time. email, page
   and device (phone or desktop) are empty unless somebody gave them. state is new or done. Deleted after 12 months, the email address
   after 180 days */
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
