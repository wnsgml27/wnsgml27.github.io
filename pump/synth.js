// ---------------------------------------------------------------
// The instruments. There are no audio files: every sound is calculated
// when a song is picked, so the music is ours to publish and always
// lines up exactly with the chart. The songs are in the songs folder.
// ---------------------------------------------------------------
const RATE = 32000;          // samples per second
const SONGS = [];            // each file in songs/ adds itself here

// The song being used. All times are in seconds.
let song, BEAT, BAR, SONG_BARS, SONG_LENGTH;
function useSong(next) {
  song = next;
  BEAT = 60 / song.bpm;
  BAR = BEAT * 4;
  SONG_BARS = song.bars;
  SONG_LENGTH = BAR * SONG_BARS;
}

// MIDI note number to pitch: 69 is A, each step up is one key on a piano
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

// Smooths the sharp jump in a saw or square wave, which would otherwise buzz.
function soften(phase, step) {
  if (phase < step) { const x = phase / step; return x + x - x * x - 1; }
  if (phase > 1 - step) { const x = (phase - 1) / step; return x * x + x + x + 1; }
  return 0;
}

// Makes [left, right] for a song. Pauses between bars so the page stays
// responsive, and reports progress from 0 to 1. Stops early, with nothing,
// if isWanted() says the player has moved on to another song.
async function buildSong(song, onProgress, isWanted) {
  const BEAT = 60 / song.bpm, BAR = BEAT * 4;
  const left = new Float32Array(Math.ceil(BAR * song.bars * RATE));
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

  for (let bar = 0; bar < song.bars; bar++) {
    song.play({ tone, kick, hiss, BEAT, BAR, length: BAR * song.bars }, bar, bar * BAR);
    onProgress((bar + 1) / song.bars);
    await new Promise(done => setTimeout(done));
    if (!isWanted()) return null;
  }

  // even out the loud moments
  for (const side of [left, right]) for (let i = 0; i < side.length; i++) side[i] = Math.tanh(side[i] * 1.1) * 0.85;
  return [left, right];
}
