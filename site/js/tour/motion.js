// Which guided tour runs: the normal one, or the one for Reduce Motion. And what kind of device it is, for the way to that setting.
// all: the switch "All animations" on the welcome card; byHand: Animations in our Settings, null as long as nobody has touched it;
// device: Reduce Motion is on. The first one that says something counts. tour.js asks here for both tours, the live one and the one from pictures
export const isReduced = ({ all, byHand, device }) => {
  if (all) return false;
  if (byHand != null) return !byHand;
  return !!device;
};
// The device limits the animations, and nobody has chosen anything on the site: then the welcome card says so
export const isLimited = ({ byHand, device }) => byHand == null && !!device;

// An iPad often says it is a Mac, but no Mac has a touchscreen
export function deviceKind({ userAgent, maxTouchPoints } = navigator) {
  if (/iPhone|iPod|iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return "ios";
  return ["android", "windows"].find((name) => userAgent.toLowerCase().includes(name)) ?? (/Macintosh/.test(userAgent) ? "mac" : "unknown");
}
