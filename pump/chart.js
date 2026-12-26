// ---------------------------------------------------------------
// The step charts, easiest first. One string per bar of music.
//
//   V = ↙   T = ↖   G = center   Y = ↗   B = ↘   . = rest
//
// Two letters together ("VB") are a jump: press both at once.
// A number after a letter is a hold: "V4" means press V and keep it
// down for 4 items. "V4B" holds V while tapping B once.
// A bar with 8 items is in 8th notes, one with 16 is in 16th notes.
// To change the chart, edit the letters. Nothing else needs to move.
// ---------------------------------------------------------------
const CHARTS = [
  { level: 3, bars: [
    // intro
    ". . . . . . . .", "G . . . G . . .", "V . . . B . . .", "T . . . Y . . .",
    // verse
    "V . . . G . . .", "B . . . G . . .", "V . B . V . B .", "T4 . . . . . . .",
    "Y . . . G . . .", "T . . . G . . .", "T . Y . T . Y .", "B4 . . . . . . .",
    // chorus
    "V . T . Y . B .", "B . Y . T . V .", "G . V . G . B .", "G . T . G . Y .",
    "V . T . Y . B .", "B . Y . T . V .", "T . G . Y . G .", "VB . . . TY . . .",
    // break
    "G6 . . . . . . .", "V6 . . . . . . .", "B6 . . . . . . .", "V . . . B . . .",
    // last chorus
    "V . G . B . G .", "T . G . Y . G .", "V . B . T . Y .", "G . . . VB . . .",
    "B . G . V . G .", "Y . G . T . G .", "B . V . Y . T .", "V . T . Y . VB .",
    // last hit
    "G4 . . . . . . .",
  ] },
  { level: 7, bars: [
    // intro
    ". . . . . . . .",
    "G . . . G . . .",
    "V3 . . . B3 . . .",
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
    "G3 . . . V3 . . .",
    "G3 . . . B3 . . .",
    "T4 . B . Y4 . V .",
    "V . T . Y . B .",
    // last chorus
    "TB . G . V T . Y",
    "B . . Y G . T .",
    "VY . G . B Y . T",
    "B . Y . T . V .",
    "TY . G . Y B . V",
    "T . . V G . Y B",
    "VB . G . TY . G .",
    "V . B . T . Y . V . B . T . VB .",
    // last hit
    "T4Y4 . . . . . . .",
  ] },
  { level: 11, bars: [
    // intro
    "G . . . G . . .",
    "V . T . Y . B .",
    "B . Y . T . V .",
    "V . B . T . Y . V B T Y V . VB .",
    // verse
    "VB . T G Y B . T",
    "B . V . Y . T . G . Y T B . V .",
    "TY . V G B Y . G",
    "TY . . . V B V . . . Y . G . B .",
    "VB . Y G T V . Y",
    "V . B . T . Y . G . T Y V . B .",
    "TY . B G V T . B",
    "VB . . . G . . . TY . . . V B T .",
    // chorus
    "VY . G T B Y . T",
    "VB . . . . . T Y T . Y . B . V .",
    "TB . V G Y T . B",
    "V . B . V B T . Y . T . Y T B .",
    "VY . T G B V . Y",
    "TB . . . . . V B V . B . Y . T .",
    "TY . V G B T . Y",
    "V B T . Y . T Y V . B . VB . TY .",
    // break
    "G3 . . V3 . . B .",
    "V6 . B . Y . B .",
    "B6 . V . T . V .",
    "V . . . B . . . T . Y . V B T .",
    // last chorus
    "TB . V G Y T . B",
    "VY . . . . . V B V . B . Y . T .",
    "VB . T G Y V . B",
    "B . V . B V Y . T . Y . T Y V .",
    "TY . V G B T . Y",
    "VB . T Y T . B . V . Y . T . B .",
    "TY . . . VB . . . TY . VB . TY . VB .",
    "V B T Y V B T Y V B T Y T . VB .",
    // last hit
    "T4Y4 . . . . . . .",
  ] },
];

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
