// ---------------------------------------------------------------
// Pocket Pump: rules, sound, menus and keys.
// synth.js makes the sound, songs/ has the songs and their steps, screen.js draws.
// ---------------------------------------------------------------
const $ = id => document.getElementById(id);

// Tune the feel of the game here.
const PERFECT = 0.050;   // seconds early or late that still count
const GREAT = 0.110;
const LET_GO = 0.25;     // how long a hold can be released before it breaks
const LEAD_IN = 2;       // quiet seconds before the song starts
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// The chart being played. Notes are { time, lane, until? } and, once played, { result, held }.
let level = 1, notes, total;
function loadChart(i) {
  level = i;
  notes = readChart(song.charts[level].bars);
  total = notes.length + notes.filter(n => n.until).length; // a hold counts twice: press and hold
}

// ---------------------------------------------------------------
// 1. Settings, remembered on this phone.
// ---------------------------------------------------------------
const saved = { speed: 4, offset: null, song: "full-mode", level: 1, scores: {} };  // offset in ms, null = automatic
try { Object.assign(saved, JSON.parse(localStorage.getItem("pocket-pump"))); } catch {}
if (saved.best) { saved.scores["full-mode-7"] = saved.best; delete saved.best; } // from the first version
const scoreKey = () => song.id + "-" + song.charts[level].level;
function save() {
  try { localStorage.setItem("pocket-pump", JSON.stringify(saved)); } catch {}
  showSettings();
}
function showSettings() {
  $("speed").textContent = saved.speed;
  $("offset").textContent = saved.offset === null ? "Auto" : saved.offset + " ms";
  const best = saved.scores[scoreKey()];
  $("song-title").textContent = song.title;
  $("bpm").textContent = "BPM " + song.bpm;
  $("best").textContent = best ? `Best ${best.toLocaleString("en-US")} ${gradeOf(best)}` : "";
}

// Level balls
function pickLevel(i) {
  loadChart(Math.min(song.charts.length - 1, Math.max(0, i)));
  saved.level = level;
  save();
  [...$("balls").children].forEach((ball, n) => {
    ball.classList.toggle("on", n === level);
    ball.setAttribute("aria-pressed", n === level);
  });
}

// Songs. As in the arcade, you pick a song first and then its level.
let pickingSong = true;
function pickStage(isSong) {
  pickingSong = isSong;
  $("screen-select").classList.toggle("picking-song", isSong);
  $("to-songs").hidden = isSong;
  showStart();
}
const songAt = i => SONGS[(i + SONGS.length) % SONGS.length];
function pickSong(i) {
  const next = songAt(i), at = SONGS.indexOf(next);
  useSong(next);
  saved.song = song.id;
  $("balls").innerHTML = "";
  song.charts.forEach((chart, i) => {
    const ball = document.createElement("button");
    ball.type = "button";
    ball.textContent = chart.level;
    ball.setAttribute("aria-label", "Level " + chart.level);
    ball.addEventListener("click", () => { pickLevel(i); pickStage(false); });
    $("balls").append(ball);
  });
  pickLevel(saved.level);
  for (const [id, by] of [["prev-song", -1], ["this-song", 0], ["next-song", 1]]) {
    drawPicture($(id).firstElementChild, songAt(at + by));
    $(id).setAttribute("aria-label", songAt(at + by).title);
  }
  loadSong();
}
const moveSong = by => pickSong(SONGS.indexOf(song) + by);
$("prev-song").addEventListener("click", () => { moveSong(-1); pickStage(true); });
$("next-song").addEventListener("click", () => { moveSong(1); pickStage(true); });
$("this-song").addEventListener("click", () => pickStage(false));
$("to-songs").addEventListener("click", () => pickStage(true));

// Makes the picked song's sound. The last few songs are kept, so going back is instant.
const made = new Map();
let samples = null, buffer = null, progress = 0;
async function loadSong() {
  const wanted = song;
  samples = made.get(song.id) ?? null;
  buffer = null;
  progress = 0;
  showStart();
  if (samples) return;
  await new Promise(done => setTimeout(done, 250));       // skip songs that are only flicked past
  if (song !== wanted) return;
  const result = await buildSong(wanted, part => { if (song === wanted) { progress = part; showStart(); } }, () => song === wanted);
  if (!result || song !== wanted) return;
  made.set(wanted.id, result);
  if (made.size > 3) made.delete(made.keys().next().value);
  samples = result;
  showStart();
}
function showStart() {
  $("start-text").textContent = pickingSong ? "Select" : samples ? "Start" : `Loading ${Math.round(progress * 100)}%`;
  $("start").disabled = !pickingSong && !samples;
}
function confirm() {
  if (pickingSong) pickStage(false);
  else startGame();
}

// The option rows. by is +1 or -1.
const ROWS = {
  speed(by) { saved.speed = Math.min(8, Math.max(1, saved.speed + by)); },
  offset(by) {
    const from = saved.offset ?? (audio ? delay() * 1000 : 0);
    saved.offset = Math.min(500, Math.max(-100, Math.round(from / 5) * 5 + by * 5));
  },
  timing() { openTiming(); },
};
const rows = [...document.querySelectorAll(".row")];
let row = 0;
function pickRow(i) {
  row = (i + rows.length) % rows.length;
  rows.forEach((r, n) => r.classList.toggle("on", n === row));
}
function changeRow(by) { ROWS[rows[row].dataset.row](by); save(); }
rows.forEach((r, i) => {
  r.addEventListener("click", e => {
    pickRow(i);
    const button = e.target.closest("button");
    if (button) changeRow(+button.dataset.by);
  });
});

// ---------------------------------------------------------------
// 2. Sound and the clock. The song is the clock: notes are placed by
//    how much of it has been heard, so they can't drift apart.
// ---------------------------------------------------------------
let audio, source;
let songStart = 0;       // audio time at which the song's first beat plays
let clockGap = null;     // audio clock minus page clock, smoothed

function wakeAudio() {
  // play even when the iPhone's ring switch is on silent
  try { navigator.audioSession.type = "playback"; } catch {}
  audio ??= new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" });
  return audio.state === "running" ? Promise.resolve() : audio.resume();
}

// The audio clock moves in small jumps, so follow it smoothly.
function audioTime(pageMs = performance.now()) {
  const gap = audio.currentTime - performance.now() / 1000;
  if (clockGap === null || Math.abs(gap - clockGap) > 0.05) clockGap = gap;
  else clockGap += (gap - clockGap) * 0.05;
  return pageMs / 1000 + clockGap;
}
function delay() { // seconds between the phone playing a sound and you hearing it
  return saved.offset === null ? (audio.outputLatency || audio.baseLatency || 0) : saved.offset / 1000;
}
const songTime = pageMs => audioTime(pageMs) - songStart - delay();

function playSongFrom(position) {
  if (!buffer) {
    buffer = audio.createBuffer(2, samples[0].length, RATE);
    samples.forEach((side, i) => buffer.getChannelData(i).set(side));
  }
  clockGap = null;
  source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  const now = audio.currentTime + 0.05;
  songStart = now - position;
  source.start(Math.max(now, songStart), Math.max(0, position));
}
function stopSong() {
  try { source.stop(); } catch {}
  source = null;
}

// ---------------------------------------------------------------
// 3. Screens
// ---------------------------------------------------------------
let mode = "select";     // select, options, timing, playing, paused or results
let shownAt = 0;
function show(name) {
  mode = name;
  shownAt = performance.now();
  for (const s of ["select", "options", "timing", "paused", "results"]) $("screen-" + s).hidden = s !== name;
  $("pause").hidden = name !== "playing";
}

// ---------------------------------------------------------------
// 4. Playing: start, hit, miss, finish
// ---------------------------------------------------------------
let tally, combo, maxCombo, errors, pausedAt, word, wordAt, life;
const fingers = [new Set(), new Set(), new Set(), new Set(), new Set()]; // what is pressing each lane
const lit = [0, 0, 0, 0, 0];     // when each lane was last hit
const LIFE = { perfect: 0.02, great: 0.01, miss: -0.06 };  // the gauge is only for show: you always finish the song
const WORDS = { perfect: "PERFECT", great: "GREAT", miss: "MISS" };

async function startGame() {
  if (!samples) return;
  await wakeAudio();
  stopSong();
  for (const n of notes) { delete n.result; delete n.held; delete n.lastHeld; }
  tally = { perfect: 0, great: 0, miss: 0 };
  combo = maxCombo = 0;
  errors = [];
  life = 0.5;
  word = "READY";
  wordAt = performance.now() + 600;  // shown a little longer than a judgment
  playSongFrom(-LEAD_IN);
  show("playing");
}

const score = () => Math.round(1000000 * (tally.perfect + tally.great * 0.6) / total);

function judge(note, result, part = "result") {  // part is "result" for the press, "held" for the hold
  note[part] = result;
  tally[result]++;
  combo = result === "miss" ? 0 : combo + 1;
  maxCombo = Math.max(maxCombo, combo);
  if (result !== "miss") lit[note.lane] = performance.now();
  life = Math.min(1, Math.max(0, life + LIFE[result]));
  word = WORDS[result];
  wordAt = performance.now();
}

// A key was pressed. Take the oldest waiting note in that lane that is close enough.
function step(lane, pageMs) {
  flash(lane);
  if (mode !== "playing") return;
  const now = songTime(pageMs);
  const note = notes.find(n => n.lane === lane && !n.result && Math.abs(n.time - now) <= GREAT);
  if (!note) return;                 // extra taps cost nothing
  const error = now - note.time;
  errors.push(error);
  judge(note, Math.abs(error) <= PERFECT ? "perfect" : "great");
}

// Holds: keep a finger on the key until the tail arrives.
// Slipping off for a moment is fine, and so is grabbing it late.
function checkHold(note, now) {
  if (fingers[note.lane].size) note.lastHeld = now;
  const since = Math.max(note.lastHeld ?? 0, note.time + GREAT);
  if (now - since > LET_GO) judge(note, "miss", "held");
  else if (now >= note.until) judge(note, "perfect", "held");
}

// Moves the game along to this point in the song.
function advance(now) {
  for (const n of notes) {
    if (n.time > now) break;
    if (!n.result && n.time < now - GREAT) judge(n, "miss");
    if (n.until && n.result && !n.held) checkHold(n, now);
  }
}

function pauseGame() {
  if (mode !== "playing") return;
  pausedAt = audioTime() - songStart;
  stopSong();
  show("paused");
}
async function resumeGame() {
  await wakeAudio();
  playSongFrom(Math.max(-LEAD_IN, pausedAt - 2)); // back up 2 seconds to find the beat
  show("playing");
}

let drift = 0;           // how late (or early, if negative) the last play was, in ms
function finish() {
  stopSong();
  const s = score(), best = saved.scores[scoreKey()] ?? 0, isBest = s > best;
  $("grade").textContent = gradeOf(s);
  $("grade").className = gradeOf(s).length > 1 ? "long" : "";
  $("final").textContent = s.toLocaleString("en-US");
  $("verdict").textContent = isBest ? "New best" : "Best " + best.toLocaleString("en-US");
  $("n-perfect").textContent = tally.perfect;
  $("n-great").textContent = tally.great;
  $("n-miss").textContent = tally.miss;
  $("n-combo").textContent = maxCombo;
  drift = errors.length >= 20 ? Math.round(1000 * middle(errors)) : 0;
  $("fix-drift").hidden = Math.abs(drift) < 12;
  $("drift").textContent = `You step ${Math.abs(drift)} ms ${drift > 0 ? "late" : "early"}. Fix it`;
  if (isBest) { saved.scores[scoreKey()] = s; save(); }
  show("results");
}
function fixDrift() {
  if ($("fix-drift").hidden) return;
  saved.offset = Math.round(delay() * 1000) + drift;
  save();
  $("fix-drift").hidden = true;
  $("verdict").textContent = "Timing fixed";
}

function gradeOf(s) {
  return s === 1000000 ? "SSS" : s >= 950000 ? "SS" : s >= 900000 ? "S" : s >= 800000 ? "A" : s >= 650000 ? "B" : s >= 500000 ? "C" : "D";
}

function middle(list) { // the median, so one wild tap doesn't matter
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// phone locked, call came in, switched apps
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  pauseGame();
  if (mode === "timing") closeTiming();
});

// ---------------------------------------------------------------
// 5. Sound delay: tap along to clicks, and measure how late you hear them.
// ---------------------------------------------------------------
const CLICK_GAP = 0.6;   // seconds between clicks
const TAPS = 12;
let firstClick, nextClick, clickTimer, taps;

function showTaps() {
  $("dots").innerHTML = Array.from({ length: TAPS }, (_, i) => `<b class="${i < taps.length ? "on" : ""}"></b>`).join("");
}
async function openTiming() {
  await wakeAudio();
  clockGap = null;
  taps = [];
  showTaps();
  $("timing-note").textContent = "";
  firstClick = nextClick = audio.currentTime + 0.5;
  clearInterval(clickTimer);
  clickTimer = setInterval(() => {   // always keep the next second of clicks lined up
    while (nextClick < audio.currentTime + 1) { click(nextClick); nextClick += CLICK_GAP; }
  }, 200);
  show("timing");
}
function click(time) {
  const tone = audio.createOscillator(), level = audio.createGain();
  tone.frequency.value = 1100;
  level.gain.setValueAtTime(0.5, time);
  level.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
  tone.connect(level).connect(audio.destination);
  tone.start(time);
  tone.stop(time + 0.07);
}
function closeTiming() {
  clearInterval(clickTimer);
  show("options");
}
function timingTap(pageMs) {
  // how long after the nearest click, counting up to 450 ms late and 150 ms early
  const since = audioTime(pageMs) - firstClick + 0.15;
  taps.push(since - Math.floor(since / CLICK_GAP) * CLICK_GAP - 0.15);
  showTaps();
  $("timing-note").textContent = "";
  if (taps.length < TAPS) return;
  const good = taps.slice(3);        // the first few are for finding the beat
  const mid = middle(good);
  const steady = good.filter(t => Math.abs(t - mid) < 0.06).length >= 6;
  if (steady) { saved.offset = Math.round(mid * 1000); save(); }
  $("timing-note").textContent = steady
    ? `Set to ${saved.offset} ms. Redo it if you change earbuds.`
    : "Too uneven to use. Try again.";
  taps = [];
}

// ---------------------------------------------------------------
// 6. The pad. In the menus each panel does what the screen says next to its arrow.
// ---------------------------------------------------------------
const MENU_KEYS = {        // lanes: 0 ↙  1 ↖  2 center  3 ↗  4 ↘
  select: {
    0: () => pickingSong ? moveSong(-1) : pickLevel(level - 1),
    4: () => pickingSong ? moveSong(1) : pickLevel(level + 1),
    1: () => pickStage(true), 3: () => show("options"), 2: () => confirm(),
  },
  options: { 1: () => pickRow(row - 1), 0: () => pickRow(row + 1), 3: () => changeRow(1), 4: () => changeRow(-1), 2: () => show("select") },
  timing: { 0: closeTiming },
  paused: { 2: resumeGame, 1: startGame, 0: () => show("select") },
  results: { 2: startGame, 0: () => show("select"), 3: fixDrift },
};
function menuKey(lane) {
  if (mode === "results" && performance.now() - shownAt < 900) return; // still tapping the last notes
  MENU_KEYS[mode]?.[lane]?.();
}

const pads = [...document.querySelectorAll(".pads button")];
for (const pad of pads) pad.innerHTML = panelSvg(+pad.dataset.lane);
for (const mark of document.querySelectorAll("i[data-key]")) mark.innerHTML = markSvg(+mark.dataset.key);

for (const [id, action] of Object.entries({
  start: () => confirm(), again: startGame, restart: startGame, resume: resumeGame, pause: pauseGame,
  "close-timing": closeTiming, "fix-drift": fixDrift, "open-options": () => show("options"), "close-options": () => show("select"),
  quit: () => show("select"), "to-select": () => show("select"),
})) $(id).addEventListener("click", action);

// Keys stay down while something is pressing them.
function release(id) {
  fingers.forEach((set, lane) => {
    if (set.delete(id) && !set.size) flash(lane);
  });
}
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, e => release(e.pointerId));
addEventListener("keyup", e => release(e.key.toUpperCase()));
addEventListener("blur", () => fingers.forEach(set => set.clear()));

const flashTimers = [];
function flash(lane) {
  const same = pads.filter(p => +p.dataset.lane === lane);
  same.forEach(p => p.classList.add("hit"));
  clearTimeout(flashTimers[lane]);
  flashTimers[lane] = setTimeout(() => {
    if (!fingers[lane].size) same.forEach(p => p.classList.remove("hit"));
  }, 90);
}

// One listener for the whole pad. A touch on a steel plate goes to the nearest panel,
// so your thumbs have more room than the arrows show.
$("pads").addEventListener("pointerdown", e => {
  e.preventDefault();
  let pad = e.target.closest("button");
  if (!pad) {
    const far = p => {
      const r = p.getBoundingClientRect();
      if (!r.width) return Infinity;
      return Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
    };
    pad = pads.reduce((a, b) => far(b) < far(a) ? b : a);
  }
  const lane = +pad.dataset.lane;
  fingers[lane].add(e.pointerId);
  step(lane, e.timeStamp);
  if (mode === "timing" && lane === 2) timingTap(e.timeStamp);
});
// Phones only allow sound to start from a finished tap, so menus wait for the click.
$("pads").addEventListener("click", e => {
  const pad = e.target.closest("button");
  if (pad && mode !== "playing") menuKey(+pad.dataset.lane);
});
$("pads").addEventListener("contextmenu", e => e.preventDefault());

// On a computer: V T G Y B are the five keys.
document.addEventListener("keydown", e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Escape") return mode === "playing" ? pauseGame() : mode === "paused" ? resumeGame() : undefined;
  const lane = LANES.indexOf(e.key.toUpperCase());
  if (e.key.length !== 1 || lane < 0) return;
  fingers[lane].add(e.key.toUpperCase());
  step(lane, e.timeStamp);
  if (mode === "timing" && lane === 2) timingTap(e.timeStamp);
  else if (mode !== "playing") menuKey(lane);
});

// ---------------------------------------------------------------
// 7. Every frame
// ---------------------------------------------------------------
function frame(ms) {
  requestAnimationFrame(frame);
  if (!width) return;
  if (mode !== "playing") return drawMenu(calm.matches ? 0.6 : ms / 1000);
  const now = songTime();
  advance(now);
  drawPlay({
    now, speed: saved.speed, notes, lit, life, word, wordAt, combo, score: score(), title: song.title, level: song.charts[level].level,
    progress: now / SONG_LENGTH, part: song.partOf(Math.max(0, Math.floor(now / BAR))), calm: calm.matches,
    isGone: n => n.result && n.result !== "miss", isOn: n => n.until && n.result && !n.held,
    isBroken: n => n.held === "miss", isPressed: lane => fingers[lane].size > 0,
  });
  if (now > SONG_LENGTH - BAR * 0.25) finish();
}

// ---------------------------------------------------------------
// Start
// ---------------------------------------------------------------
const lastSong = () => Math.max(0, SONGS.findIndex(s => s.id === saved.song));
pickSong(lastSong());
pickStage(true);
pickRow(0);
resize();
document.fonts?.load("italic 800 40px Kanit").then(() => {   // draw the pictures again once the lettering has loaded
  const at = SONGS.indexOf(song);
  for (const [id, by] of [["prev-song", -1], ["this-song", 0], ["next-song", 1]]) drawPicture($(id).firstElementChild, songAt(at + by));
});
requestAnimationFrame(frame);
