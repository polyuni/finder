// The pictures of "Outside", in the style of the <symbol>s of index.html (24 × 24, only lines). Each is one path, for the pins on
// the canvas and, once added to the page, for the popups.
const ring = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
export const ICONS = {
  bike: `${ring(6, 16, 3.8)}${ring(18, 16, 3.8)}M6 16l3.5-7h6L18 16M9.5 9l3 7H6M12.5 16l3-7-1-3h2.5M8 6.5h3`,
  drop: "M12 3.5c3.7 4.1 6 7.3 6 10.5a6 6 0 0 1-12 0c0-3.2 2.3-6.4 6-10.5ZM12 17a3 3 0 0 0 3-3",
  scooter: `${ring(6, 18, 2.2)}${ring(18.5, 18, 2.2)}M8.2 18h5.3c.4-3 1.7-4.8 3.8-5.6L15.5 4.5H12`,
  many: "M12 21c-4.6-4.3-7-7.8-7-11a7 7 0 0 1 14 0c0 3.2-2.4 6.7-7 11Z",
};
export const addIcons = () => {
  const symbols = Object.entries(ICONS).filter(([name]) => name !== "many").map(([name, d]) => `<symbol id="${name}" viewBox="0 0 24 24"><path d="${d}"/></symbol>`);
  document.querySelector("symbol#leaf").insertAdjacentHTML("afterend", symbols.join(""));
};
