// Every text of the day plan: whole sentences with places for values in {}, filled in by fill() and plain() of the timetable's texts.js.
export const TEXT = {
  only: "The plan is made in this browser. Your timetable is never sent anywhere.",

  // no timetable, no lessons
  startTitle: "Bring your timetable first",
  startText: "The day plan shows where to go after each lesson: a free study place, lunch, and the way to the next room. For that it needs your timetable.",
  startButton: "Open the timetable",
  noLessons: "No lessons on this day", noneEver: "There are no lessons in your timetable. Look there whether all of them are hidden.",
  next: "Next lessons: {day}", last: "Last lessons: {day}",

  // the bar above the day
  before: "Previous day with lessons", after: "Next day with lessons", today: "Today", pick: "Choose a day", toTable: "Timetable",

  // about the whole day
  past: "This day is over, so there are no suggestions.",
  shutEth: "ETH: {closed}.", shutUzh: "UZH: {closed}.",
  differs: "Holiday: opening hours may differ.",
  noMenus: "The menus of this day aren’t out yet, so your filters can’t be checked.",
  noRooms: "The room bookings of this day aren’t out yet, so free classrooms aren’t suggested.",
  noLevels: "How full the study places get on this day isn’t known yet.",
  noLunch: "Your lessons leave no time for lunch.",
  whole: "All day: {name}",

  // a lesson
  clash: "At the same time", noRoom: "No room yet",
  askRoom: "Which room is it in?", roomWhy: "For example HG E 3. You are asked only once.", save: "Save", dontKnow: "I don’t know",
  notKnown: "Room not known", addRoom: "Add the room", lostRoom: "The site doesn’t know where this room is.", changeRoom: "Change the room",
  full: "This couldn’t be saved. The storage of this browser is full or switched off.", saved: "Room saved",

  // suggestions
  study: "Study here", studyLast: "If you want to stay on", lunch: "Lunch", room: "Free classroom", or: "Or", choose: "Choose {name} instead",
  walk: "{n} min walk", same: "In the same building", then: "then {n} min to {to}", thenSame: "{to} is in the same building", thenRide: "then about {n} min to {to}",
  leave: "Leave at {time}", closes: "Closes at {time}", noHours: "Opening hours not known", serves: "Serves until {time}", there: "There until {time}",
  level: "About {n}% full", empty: "Almost empty", levelNow: "{n}% full now", forecast: "Forecast", noLevel: "Not counted", seats: "{n} seats", free: "Free until {time}",
  unsure: "Allergens not known", later: "Menu not out yet", nomenu: "No menu for this day", unconfirmed: "Food truck, not confirmed", truck: "Food truck",
  dish: "For example {dish}", map: "Show on the map",
  noneClosed: "No mensa and no food truck is open near lunchtime.", noneFilters: "Nothing on the menus fits your filters on this day.", noneFar: "No mensa or food truck fits into this gap.", filters: "Change the filters",

  // ways, and nothing to do
  stay: "Stay here", stayText: "{n} min are too short to go anywhere.",
  way: "Walk to {to}", wayText: "{n} min on foot from {from}.", rideTo: "Go to {to}", rideText: "About {n} min from {from}, by shuttle, tram or bus. This is an estimate with 5 min to spare: check the timetable of the shuttle.",
  missing: "This doesn’t fit: you need about {n} min, but there are only {have} between the lessons.",
  blind: "No suggestion", blindText: "The room before and the one after aren’t known. Add one of them.",
  guessLast: "The room before this isn’t known. Planned from {from}, your last known place.", guessNext: "The room before this isn’t known. Planned from {from}, where you go next.",
  now: "Now",
};
