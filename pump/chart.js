// ---------------------------------------------------------------
// How step charts are written. The charts themselves are at the end of
// each file in the songs folder, easiest first, one string per bar.
//
//   V = ↙   T = ↖   G = center   Y = ↗   B = ↘   . = rest
//
// Two letters together ("VB") are a jump: press both at once.
// A number after a letter is a hold: "V4" means press V and keep it
// down for 4 items. "V4B" holds V while tapping B once.
// A bar with 8 items is in 8th notes, one with 16 is in 16th notes.
// To change the chart, edit the letters. Nothing else needs to move.
// ---------------------------------------------------------------
const LANES = "VTGYB"; // left to right on screen

// turn the strings into a list of { time, lane }, plus { until } for holds
function readChart(bars) {
  const notes = [];
  bars.forEach((bar, b) => {
    const items = bar.split(" ");
    items.forEach((item, i) => {
      if (item === ".") return;
      const time = (b + i / items.length) * BAR;
      for (const [, letter, slots] of item.matchAll(/([VTGYB])(\d*)/g)) {
        const note = { time, lane: LANES.indexOf(letter) };
        if (slots) note.until = time + slots * BAR / items.length;
        notes.push(note);
      }
    });
  });
  return notes;
}
