// ---------------------------------------------------------------
// "Full Mode", the song. There is no audio file: every sound is
// calculated here when the page loads, so the music is ours to
// publish and always lines up exactly with the chart.
// ---------------------------------------------------------------
const BPM = 132;
const BEAT = 60 / BPM;       // seconds
const BAR = BEAT * 4;
const SONG_BARS = 33;
const SONG_LENGTH = BAR * SONG_BARS;
const RATE = 32000;          // samples per second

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

// which part of the song is this bar in?
function partOf(bar) {
  if (bar < 4) return "intro";
  if (bar < 12) return "verse";
  if (bar < 20) return "chorus";
  if (bar < 24) return "break";
  if (bar < 32) return "chorus";
  return "end";
}

const hz = midi => 440 * 2 ** ((midi - 69) / 12);

// Smooths the sharp jump in a saw or square wave, which would otherwise buzz.
function soften(phase, step) {
  if (phase < step) { const x = phase / step; return x + x - x * x - 1; }
  if (phase > 1 - step) { const x = (phase - 1) / step; return x * x + x + x + 1; }
  return 0;
}

// Fills left and right with the whole song. Pauses between bars so the page
// stays responsive, and reports progress from 0 to 1.
async function buildSong(onProgress) {
  const left = new Float32Array(Math.ceil(SONG_LENGTH * RATE));
  const right = new Float32Array(left.length);

  // same "random" noise every time
  let seed = 1;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;

  // A pitched note. bright = how open the filter starts, duck = dip on every kick.
  function tone(time, length, midi, { wave = "saw", volume, bright, pan = 0, attack = 0.004, duck = false }) {
    const from = Math.floor(time * RATE);
    const count = Math.min(Math.floor((length + 0.06) * RATE), left.length - from);
    const step = hz(midi) / RATE;
    const gl = volume * Math.min(1, 1 - pan), gr = volume * Math.min(1, 1 + pan);
    let phase = 0, a = 0, b = 0;
    for (let i = 0; i < count; i++) {
      const t = i / RATE;
      let s = 2 * phase - 1 - soften(phase, step);
      if (wave === "square") {
        const half = (phase + 0.5) % 1;
        s = (s - (2 * half - 1 - soften(half, step))) * 0.7;
      }
      phase = (phase + step) % 1;
      // two gentle low-pass filters that close as the note fades
      const open = bright * (0.35 + 0.65 * Math.exp(-t * 7));
      a += open * (s - a);
      b += open * (a - b);
      let level = Math.min(1, t / attack) * Math.min(1, Math.max(0, (length + 0.06 - t) / 0.06));
      if (duck) level *= 0.3 + 0.7 * Math.min(1, ((time + t) % BEAT) / 0.22);
      left[from + i] += b * level * gl;
      right[from + i] += b * level * gr;
    }
  }

  function kick(time) {
    const from = Math.floor(time * RATE);
    let phase = 0;
    for (let i = 0; i < 0.28 * RATE && from + i < left.length; i++) {
      const t = i / RATE;
      phase += (46 + 150 * Math.exp(-t * 32)) / RATE;
      const s = Math.sin(phase * 2 * Math.PI) * Math.exp(-t * 11) * 0.85;
      left[from + i] += s; right[from + i] += s;
    }
  }

  // hats and snares are both short bursts of noise
  function hiss(time, fade, volume, thin, body = 0) {
    const from = Math.floor(time * RATE);
    let low = 0;
    for (let i = 0; i < (5 / fade) * RATE && from + i < left.length; i++) {
      const t = i / RATE, n = noise();
      low += thin * (n - low);
      const s = ((n - low) * volume + Math.sin(2 * Math.PI * 190 * t) * body) * Math.exp(-t * fade);
      left[from + i] += s; right[from + i] += s;
    }
  }

  for (let bar = 0; bar < SONG_BARS; bar++) {
    const part = partOf(bar), start = bar * BAR, chord = CHORDS[bar % 4];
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
      const t = start + i * BEAT / 2, length = line[i + 1] === 0 ? BEAT * 0.8 : BEAT * 0.42;
      tone(t, length, n, { wave: "square", volume: 0.2, bright: 0.4 });
      if (part === "chorus") tone(t, length, n - 12, { volume: 0.09, bright: 0.35 });
      if (t + BEAT * 0.75 + length < SONG_LENGTH) tone(t + BEAT * 0.75, length * 0.8, n, { wave: "square", volume: 0.05, bright: 0.25, pan: 0.6 });
    });

    onProgress((bar + 1) / SONG_BARS);
    await new Promise(done => setTimeout(done));
  }

  // even out the loud moments
  for (const side of [left, right]) for (let i = 0; i < side.length; i++) side[i] = Math.tanh(side[i] * 1.1) * 0.85;
  return [left, right];
}
