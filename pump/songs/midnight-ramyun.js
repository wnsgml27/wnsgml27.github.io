// "Midnight Ramyun": a trot melody over a disco beat.
{
  // chords as MIDI note numbers: [bass, then the three notes above it]
  const Am = [45, 57, 60, 64], Dm = [38, 57, 62, 65], E = [40, 56, 59, 64], F = [41, 57, 60, 65], G = [43, 59, 62, 67], C = [48, 60, 64, 67];
  const VERSE_CHORDS = [Am, Am, Dm, Am, Dm, Am, E, Am];
  const CHORUS_CHORDS = [F, G, C, Am, Dm, E, Am, Am];
  const BREAK_CHORDS = [Dm, Dm, E, E];

  // melodies: 8 slots per bar, 0 = rest
  const VERSE = [
    [69, 0, 72, 74, 76, 0, 76, 0], [79, 76, 74, 72, 74, 0, 72, 0],
    [74, 0, 77, 76, 74, 0, 72, 0], [69, 72, 74, 72, 76, 0, 0, 0],
    [77, 0, 77, 76, 74, 0, 77, 0], [76, 0, 74, 72, 69, 0, 72, 0],
    [71, 0, 72, 74, 71, 0, 68, 0], [69, 0, 69, 0, 69, 0, 0, 0],
  ];
  const CHORUS = [
    [81, 0, 81, 79, 77, 0, 77, 0], [79, 0, 79, 77, 74, 0, 74, 0],
    [76, 0, 79, 0, 84, 0, 79, 76], [81, 0, 0, 79, 76, 0, 0, 0],
    [77, 0, 77, 76, 74, 0, 77, 0], [76, 0, 74, 71, 68, 0, 71, 0],
    [72, 0, 76, 0, 81, 0, 76, 0], [69, 72, 76, 0, 69, 0, 0, 0],
  ];
  const BREAK = [[74, 0, 0, 0, 77, 0, 0, 0], [81, 0, 0, 0, 77, 0, 0, 0], [76, 0, 0, 0, 80, 0, 0, 0], [83, 0, 80, 0, 76, 0, 71, 0]];

  SONGS.push({
    id: "midnight-ramyun",     // used to remember scores, so don't change it
    title: "Midnight Ramyun",
    bpm: 150,
    bars: 37,
    partOf(bar) {
      if (bar < 4) return "intro";
      if (bar < 12) return "verse";
      if (bar < 20) return "chorus";
      if (bar < 24) return "break";
      if (bar < 28) return "verse";
      if (bar < 36) return "chorus";
      return "end";
    },
    colors: {
      intro: ["#2b2420", "#1c1714"], verse: ["#3f2712", "#2a190b"], chorus: ["#4d1b14", "#33100c"],
      break: ["#1f2738", "#151b28"], end: ["#4d1b14", "#33100c"],
    },
    // a bowl of ramyun on a dark table
    picture(p) {
      const fill = (color, draw) => { p.fillStyle = color; p.beginPath(); draw(); p.fill(); };
      p.fillStyle = "#14264f"; p.fillRect(0, 0, 640, 480);
      fill("#ffe27a", () => p.arc(66, 70, 40, 0, 7));                     // moon
      fill("#14264f", () => p.arc(50, 60, 36, 0, 7));
      fill("#6b3a1c", () => p.rect(0, 380, 640, 100));                    // table
      p.save(); p.translate(0, 58);
      fill("#8f0f1c", () => { p.moveTo(60, 250); p.bezierCurveTo(70, 470, 200, 470, 320, 470); p.bezierCurveTo(440, 470, 570, 470, 580, 250); });
      fill("#ec1f33", () => { p.moveTo(60, 250); p.bezierCurveTo(70, 470, 200, 470, 300, 470); p.bezierCurveTo(380, 460, 430, 360, 440, 250); });
      fill("#fff", () => p.ellipse(320, 250, 268, 74, 0, 0, 7));          // rim
      fill("#e2571b", () => p.ellipse(320, 254, 246, 60, 0, 0, 7));       // broth
      p.save();
      p.beginPath(); p.ellipse(320, 254, 246, 60, 0, 0, 7); p.clip();
      p.strokeStyle = "#ffd65c"; p.lineWidth = 11; p.lineCap = "round";
      for (let i = 0; i < 9; i++) {                                       // noodles
        p.beginPath(); p.moveTo(60, 210 + i * 14);
        for (let x = 60; x < 600; x += 60) p.quadraticCurveTo(x + 30, 210 + i * 14 + (x / 60 % 2 ? 22 : -22), x + 60, 210 + i * 14);
        p.stroke();
      }
      p.restore();
      fill("#fff", () => p.ellipse(440, 246, 62, 27, -0.1, 0, 7));        // egg
      fill("#ffab0a", () => p.ellipse(440, 244, 29, 14, -0.1, 0, 7));
      p.strokeStyle = "#d9dde0"; p.lineWidth = 13;                        // steel chopsticks
      for (const x of [0, 34]) { p.beginPath(); p.moveTo(210 + x, 262); p.lineTo(40 + x, 120); p.stroke(); }
      p.restore();
      drawTitle(p, [["MIDNIGHT", 112], ["RAMYUN", 124]], 128);
    },
    // plays one bar. start is when the bar begins, in seconds
    play({ tone, kick, hiss, BEAT, BAR, length }, bar, start) {
      const part = this.partOf(bar), i8 = BEAT / 2;
      const chord = part === "end" ? Am : part === "chorus" ? CHORUS_CHORDS[(bar - 12) % 16 % 8] : part === "break" ? BREAK_CHORDS[bar - 20]
        : part === "intro" ? [Am, Dm, Am, E][bar] : VERSE_CHORDS[bar < 12 ? bar - 4 : [0, 1, 4, 7][bar - 24]];

      if (part === "end") {
        kick(start); hiss(start, 3, 0.25, 0.5);
        for (const n of [45, 57, 60, 64, 69, 81]) tone(start, BAR * 0.7, n, { volume: 0.12, bright: 0.3 });
        return;
      }

      // drums: kick on every beat, snare on 2 and 4, open hat in between
      if (part !== "break") for (let beat = 0; beat < 4; beat++) {
        const t = start + beat * BEAT;
        kick(t);
        hiss(t + i8, 24, 0.17, 0.75);
        if (beat % 2) hiss(t, 18, 0.32, 0.25, 0.32);
        if (part === "chorus") { hiss(t, 80, 0.08, 0.8); hiss(t + BEAT * 0.75, 80, 0.07, 0.8); }
      } else {
        kick(start); hiss(start + BEAT * 2, 18, 0.25, 0.25, 0.3);
        if (bar === 23) for (let i = 0; i < 16; i++) hiss(start + i * BEAT / 4, 26, 0.05 + i * 0.013, 0.25, 0.012 * i);
      }
      if ([4, 12, 24, 28].includes(bar)) hiss(start, 3.5, 0.2, 0.6);

      // "ppong": bass on the beat, going between the low note and the one a fifth up
      for (let beat = 0; beat < 4; beat++) {
        const n = chord[0] + (beat % 2 ? 7 : 0);
        if (part !== "break" || beat % 2 === 0) tone(start + beat * BEAT, BEAT * 0.45, n, { volume: 0.4, bright: 0.15 });
        if (part === "chorus") tone(start + (beat + 0.5) * BEAT, BEAT * 0.3, n + 12, { volume: 0.2, bright: 0.15 });
      }
      // "jjak": short chords between the beats
      for (let beat = 0; beat < 4; beat++) for (const n of chord.slice(1)) {
        tone(start + beat * BEAT + i8, 0.07, n + 12, { wave: "square", volume: part === "break" ? 0.09 : 0.075, bright: 0.3, pan: -0.4 });
      }

      // melody: two reeds slightly out of tune, like an accordion
      const line = part === "verse" ? VERSE[bar < 12 ? bar - 4 : [0, 1, 4, 7][bar - 24]] : part === "chorus" ? CHORUS[(bar - 12) % 16 % 8] : part === "break" ? BREAK[bar - 20] : null;
      if (line) line.forEach((n, i) => {
        if (!n) return;
        let slots = 1;
        while (line[i + slots] === 0 && slots < 4) slots++;
        const t = start + i * i8, hold = slots * i8 * 0.82;
        tone(t, hold, n + 0.07, { volume: 0.15, bright: 0.45, pan: 0.2, attack: 0.012 });
        tone(t, hold, n - 0.07, { wave: "square", volume: 0.14, bright: 0.4, pan: -0.2, attack: 0.012 });
        if (part === "chorus") tone(t, hold, n - 12, { volume: 0.09, bright: 0.35 });
        // a quick grace note from above, the little cry in a trot voice
        if (slots >= 2 && part !== "break") tone(t, 0.035, n + 2, { wave: "square", volume: 0.12, bright: 0.5 });
      });
      // answering run at the end of every other bar in the chorus
      if (part === "chorus" && bar % 2) for (let i = 0; i < 4; i++) {
        tone(start + BEAT * 3 + i * BEAT / 4, 0.07, chord[1 + i % 3] + 24, { volume: 0.08, bright: 0.4, pan: 0.6 });
      }
    },
    // the steps: chart.js explains how to read and write them
    charts: [
      { level: 4, bars: [
        // intro
        ". . . . . . . .", "G . . . G . . .", "V . . . B . . .", "G . . . G . . .",
        // verse
        "V . . . B . . .", "T . . . Y . . .", "V . B . G . . .", "T4 . . . . . . .",
        "B . . . V . . .", "Y . . . T . . .", "B . V . G . . .", "Y4 . . . . . . .",
        // chorus
        "V . B . V . B .", "T . Y . T . Y .", "G . V . G . B .", "T4 . . . Y . . .",
        "B . V . B . V .", "Y . T . Y . T .", "G . B . G . V .", "VB . . . TY . . .",
        // break
        "G6 . . . . . . .", "V6 . . . . . . .", "B6 . . . . . . .", "G . . . G . . .",
        // verse again
        "V . . . B . . .", "T . . . Y . . .", "B . V . B . V .", "VB . . . . . . .",
        // last chorus
        "V . B . T . Y .", "B . V . Y . T .", "G . T . G . Y .", "B4 . . . V . . .",
        "T . Y . V . B .", "Y . T . B . V .", "G . V . G . B .", "TY . . . VB . . .",
        // last hit
        "G4 . . . . . . .",
      ] },
      { level: 8, bars: [
        // intro
        ". . . . . . . .", "V . . . B . . .", "T . . . Y . . .", "V . B . VB . . .",
        // verse
        "V . B T Y . V .", "B T Y V G . B .", "T . Y G B . V .", "V Y T B V . . .",
        "Y . V B T . Y .", "B . T Y V . G .", "V . Y T B . V .", "TY . G . VB . . .",
        // chorus
        "VY . B T Y . T .", "TB . Y V B . V .", "V . B . TY . B V", "Y . . T B3 . . .",
        "TB . Y V B . T .", "VY . B T Y . V .", "V . T . Y . B .", "V B T . VB . . .",
        // break
        "G3 . . . V3 . . .", "G3 . . . B3 . . .", "T4 . B . Y4 . V .", "V . B . T . Y .",
        // verse again
        "V . B T Y . V .", "B T Y V G . B .", "Y . V B T . Y .", "V . B . VB . . .",
        // last chorus
        "TB . Y V B . V .", "VY . B T Y . T .", "B . V . TY . V B", "T . . Y V3 . . .",
        "VY . B T Y . V .", "TB . Y V B . T .", "B . Y . T . V .", "B V Y . VB . . .",
        // last hit
        "T4Y4 . . . . . . .",
      ] },
      { level: 12, bars: [
        // intro
        "G . . . G . . .", "V . T . Y . B .", "B . Y . T . V .", "V . . . B . . . V B T Y V . VB .",
        // verse
        "VB . T Y V . B T", "Y V B T Y . VB .", "T . B . V . Y . T B V Y T . B .", "VY . T B V . TB .",
        "Y . V . B . T . Y V B T Y . V .", "TB . V Y T . B V", "Y T B V Y . TB .", "VY . . . TB . . . VY . . . V B T .",
        // chorus
        "TB . Y V B . T Y", "V B T . VY . TB .", "V . B . T . Y . V B T Y V B T .", "VB . . T B3 . . .",
        "VY . B T Y . V B", "T Y V . TB . VY .", "B . V . Y . T . B V Y T B V Y .", "TY . VB . TY . . .",
        // break
        "G3 . . V3 . . B .", "B6 . V . T . V .", "V6 . B . Y . B .", "V . . . B . . . T . Y . V B T .",
        // verse again
        "VB . T Y V . B T", "Y V B T Y . VB .", "T . B . V . Y . T B V Y T . B .", "VY . . . TB . . .",
        // last chorus
        "VY . B T Y . V B", "T Y V . TB . VY .", "B . V . Y . T . B V Y T B V Y .", "TB . . Y V3 . . .",
        "TB . Y V B . T Y", "V B T . VY . TB .", "V . B . T . Y . V B T Y V B T .", "VB . TY . VB . . .",
        // last hit
        "T4Y4 . . . . . . .",
      ] },
    ],
  });
}
