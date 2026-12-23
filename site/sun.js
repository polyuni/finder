// Where the sun stands over Zurich at a given time, and what that means for the light on the 3D map.
// The formula is NOAA's (good to a few hundredths of a degree, without the bending of the light near the horizon).
export const ZURICH = [47.37, 8.55];
const RAD = Math.PI / 180, sin = (d) => Math.sin(d * RAD), cos = (d) => Math.cos(d * RAD);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const smooth = (from, to, v) => { const k = clamp((v - from) / (to - from), 0, 1); return k * k * (3 - 2 * k); };

// { azimuth: degrees from north over east, elevation: degrees above the horizon }
export function sunPosition(date, [lat, lon] = ZURICH) {
  const T = (+date / 864e5 - 10957.5) / 36525; // centuries since 1 January 2000, 12:00 UTC
  const L = (280.46646 + T * (36000.76983 + T * .0003032)) % 360, m = 357.52911 + T * (35999.05029 - T * .0001537), e = .016708634 - T * .000042037;
  const center = sin(m) * (1.914602 - T * .004817) + sin(2 * m) * (.019993 - T * .000101) + sin(3 * m) * .000289;
  const node = 125.04 - 1934.136 * T, long = L + center - .00569 - .00478 * sin(node), tilt = 23.439291 - T * .0130042 + .00256 * cos(node);
  const declination = Math.asin(sin(tilt) * sin(long)) / RAD, y = Math.tan(tilt / 2 * RAD) ** 2;
  const equation = 4 / RAD * (y * sin(2 * L) - 2 * e * sin(m) + 4 * e * y * sin(m) * cos(2 * L) - y * y / 2 * sin(4 * L) - 1.25 * e * e * sin(2 * m)); // minutes
  const minutes = ((+date / 6e4) % 1440 + 1440) % 1440, hour = (((minutes + equation + 4 * lon) % 1440 + 1440) % 1440) / 4 - 180;
  const up = Math.asin(clamp(sin(lat) * sin(declination) + cos(lat) * cos(declination) * cos(hour), -1, 1)) / RAD;
  const azimuth = Math.atan2(-sin(hour) * cos(declination), sin(declination) * cos(lat) - cos(declination) * cos(hour) * sin(lat)) / RAD;
  return { azimuth: (azimuth + 360) % 360, elevation: up };
}

// How dark it is (0 day, 1 night), and how much the street lights are on: they come on around sunset
export const darkness = (elevation) => 1 - smooth(-8, 0, elevation);
export const lampLevel = (elevation) => 1 - smooth(-1.5, 1.5, elevation);

// The light for the map at a time: the sun, how dark it is and the lamps. Test mode can put other values in its place.
export function skyAt(date) {
  const sun = { ...sunPosition(date), ...globalThis.testMode?.sun() };
  return { ...sun, dark: darkness(sun.elevation), lamps: sun.lamps ?? lampLevel(sun.elevation) };
}
