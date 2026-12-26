// "Full Mode": straight-ahead dance music.
{
  // one chord per bar, repeating: Em, C, G, D (as MIDI note numbers)
  const CHORDS = [[52, 59, 64, 67], [48, 55, 64, 67], [43, 55, 62, 71], [50, 57, 62, 66]];

  // melodies: 8 slots per bar, 0 = rest
  const VERSE = [
    [71, 0, 76, 0, 74, 71, 0, 67], [69, 0, 71, 0, 67, 0, 64, 0],
    [71, 0, 74, 0, 76, 74, 0, 71], [69, 0, 0, 69, 71, 0, 69, 66],
    [71, 0, 76, 0, 74, 71, 0, 67], [69, 0, 71, 0, 72, 0, 76, 0],
    [74, 0, 71, 0, 67, 71, 0, 74], [76, 0, 74, 0, 71, 0, 69, 0],
  ];
  const CHORUS = [
    [76, 0, 79, 0, 78, 76, 0, 71], [76, 0, 0, 74, 76, 0, 79, 0],
    [74, 0, 79, 0, 78, 74, 0, 71], [69, 0, 74, 0, 76, 0, 78, 0],
    [76, 0, 79, 0, 78, 76, 0, 71], [76, 0, 0, 79, 81, 0, 79, 76],
    [79, 0, 78, 0, 74, 0, 71, 0], [69, 71, 74, 76, 78, 0, 78, 0],
  ];

  SONGS.push({
    id: "full-mode",           // used to remember scores, so don't change it
    title: "Full Mode",
    bpm: 132,
    bars: 33,
    partOf(bar) {
      if (bar < 4) return "intro";
      if (bar < 12) return "verse";
      if (bar < 20) return "chorus";
      if (bar < 24) return "break";
      if (bar < 32) return "chorus";
      return "end";
    },
    // background colors for each part
    colors: {
      intro: ["#1d2a30", "#141d22"], verse: ["#123a4d", "#0c2836"], chorus: ["#0f5a52", "#0a3b38"],
      break: ["#2c2f33", "#1c1e21"], end: ["#0f5a52", "#0a3b38"],
    },
    // the picture on the select screen, 640 by 480
    picture(p) {
      drawTunnel(p, 640, 480, 0.6, ["#ffc60a", "#ec1f33"], 7);
      drawTitle(p, [["FULL", 190], ["MODE", 190]]);
    },
    // plays one bar. start is when the bar begins, in seconds
    play({ tone, kick, hiss, BEAT, BAR, length }, bar, start) {
      const part = this.partOf(bar), chord = CHORDS[bar % 4];
      const drums = part === "verse" || part === "chorus" || part === "intro";

      if (part === "end") {
        kick(start); hiss(start, 3, 0.25, 0.5);
        for (const n of [40, 52, 59, 64, 67, 76]) tone(start, BAR * 0.8, n, { volume: 0.12, bright: 0.25 });
      }

      if (drums) for (let beat = 0; beat < 4; beat++) {
        const t = start + beat * BEAT;
        kick(t);
        hiss(t + BEAT / 2, 45, 0.16, 0.7);
        if (part !== "intro" && beat % 2 === 1) hiss(t, 20, 0.3, 0.25, 0.3);
        if (part === "chorus") { hiss(t + BEAT / 4, 90, 0.07, 0.8); hiss(t + BEAT * 0.75, 90, 0.07, 0.8); }
      }
      // crash at the start of a new part, snare roll at the end of the break
      if ([4, 12, 24].includes(bar)) hiss(start, 3.5, 0.2, 0.6);
      if (bar === 23) for (let i = 0; i < 16; i++) hiss(start + i * BEAT / 4, 26, 0.05 + i * 0.013, 0.25, 0.012 * i);

      // bass: bouncing between beats
      if (drums) for (let i = 0; i < 8; i++) {
        tone(start + i * BEAT / 2, BEAT * 0.42, chord[0] - 12 + (i % 4 === 3 ? 12 : 0), { volume: 0.34, bright: 0.16, duck: true });
      }
      // soft chord behind everything
      if (part !== "end") chord.forEach((n, i) => {
        tone(start, BAR - 0.05, n, { volume: part === "break" ? 0.17 : 0.05, bright: 0.13, pan: i % 2 ? 0.5 : -0.5, attack: 0.08, duck: drums });
      });
      // fast plucked notes
      if (part === "chorus" || part === "break" || part === "intro") for (let i = 0; i < 16; i++) {
        tone(start + i * BEAT / 4, 0.1, chord[(i * 3) % 4] + 12, { volume: part === "break" ? 0.2 : 0.06, bright: 0.3, pan: i % 2 ? 0.6 : -0.6 });
      }
      // melody, with a quiet echo
      const line = part === "verse" ? VERSE[bar - 4] : part === "chorus" ? CHORUS[(bar - 12) % 12 % 8] : null;
      if (line) line.forEach((n, i) => {
        if (!n) return;
        const t = start + i * BEAT / 2, hold = line[i + 1] === 0 ? BEAT * 0.8 : BEAT * 0.42;
        tone(t, hold, n, { wave: "square", volume: 0.2, bright: 0.4 });
        if (part === "chorus") tone(t, hold, n - 12, { volume: 0.09, bright: 0.35 });
        if (t + BEAT * 0.75 + hold < length) tone(t + BEAT * 0.75, hold * 0.8, n, { wave: "square", volume: 0.05, bright: 0.25, pan: 0.6 });
      });
    },
    // the steps: chart.js explains how to read and write them
    charts: [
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
    ],
  });
}
