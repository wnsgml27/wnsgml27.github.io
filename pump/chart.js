// ---------------------------------------------------------------
// The step chart. One string per bar of music.
//
//   V = ↙   T = ↖   G = center   Y = ↗   B = ↘   . = rest
//
// Two letters together ("VB") are a jump: press both at once.
// A bar with 8 items is in 8th notes, one with 16 is in 16th notes.
// To change the chart, edit the letters. Nothing else needs to move.
// ---------------------------------------------------------------
const CHART = [
  // intro
  ". . . . . . . .",
  "G . . . G . . .",
  "V . . . B . . .",
  "T . Y . G . VB .",
  // verse
  "V . T . G Y . B",
  "B . Y . G . T .",
  "V . G . Y B . G",
  "T . . T V . G B",
  "B . Y . G T . V",
  "V . T . Y . B .",
  "B . G . T V . G",
  "VB . G . TY . G .",
  // chorus
  "VY . G . B Y . T",
  "V . . T G . Y .",
  "TB . G . V T . Y",
  "V . T . Y . B .",
  "VY . G . T V . B",
  "Y . . B G . T V",
  "TY . G . VB . G .",
  "V T G Y B . VB .",
  // break
  "G . . . V . . .",
  "G . . . B . . .",
  "T . . . Y . . .",
  "V . T . Y . B .",
  // last chorus
  "TB . G . V T . Y",
  "B . . Y G . T .",
  "VY . G . B Y . T",
  "B . Y . T . V .",
  "TY . G . Y B . V",
  "T . . V G . Y B",
  "VB . G . TY . G .",
  "V . B . T . Y . V . B . T Y VB .",
  // last hit
  "TY . . . . . . .",
];

const LANES = "VTGYB"; // left to right on screen

// turn the strings into a list of { time, lane }
function readChart(bars) {
  const notes = [];
  bars.forEach((bar, b) => {
    const items = bar.split(" ");
    items.forEach((item, i) => {
      if (item === ".") return;
      const time = (b + i / items.length) * BAR;
      for (const letter of item) notes.push({ time, lane: LANES.indexOf(letter) });
    });
  });
  return notes;
}
