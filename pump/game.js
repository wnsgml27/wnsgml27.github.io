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
let practice = null;     // the part being looped, see section 5
function loadChart(i) {
  level = i;
  notes = practice ? [...practiceNotes(0), ...practiceNotes(1)] : readChart(song.charts[level].bars);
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
  partPicked = 0;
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
  practice() { openPractice(); },
  part(by) { pickPart(partPicked + by); },
  tempo(by) { tempo = Math.min(100, Math.max(40, tempo + by * 10)); showPractice(); },
};
// The rows on the open screen. One of them is always picked.
const rowsHere = () => [...$("screen-" + mode).querySelectorAll(".row")];
const pickedRow = () => rowsHere().findIndex(r => r.classList.contains("on"));
function pickRow(i) {
  const rows = rowsHere();
  rows.forEach((r, n) => r.classList.toggle("on", n === (i + rows.length) % rows.length));
}
function changeRow(by) { ROWS[rowsHere()[pickedRow()].dataset.row](by); save(); }
for (const r of document.querySelectorAll(".row")) r.addEventListener("click", e => {
  pickRow(rowsHere().indexOf(r));
  const button = e.target.closest("button");
  if (button) changeRow(+button.dataset.by);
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

function toBuffer(sides) {
  const made = audio.createBuffer(2, sides[0].length, RATE);
  sides.forEach((side, i) => made.getChannelData(i).set(side));
  return made;
}
function playSongFrom(position) {
  if (!practice) buffer ??= toBuffer(samples);
  clockGap = null;
  source = audio.createBufferSource();
  source.buffer = practice ? practice.buffer : buffer;
  source.loop = !!practice;
  source.loopEnd = SONG_LENGTH;
  source.connect(audio.destination);
  const now = audio.currentTime + 0.05;
  songStart = now - position;
  source.start(Math.max(now, songStart), Math.max(0, position) % SONG_LENGTH);
}
function stopSong() {
  try { source.stop(); } catch {}
  source = null;
}

// ---------------------------------------------------------------
// 3. Screens
// ---------------------------------------------------------------
let mode = "select";     // select, options, timing, practice, playing, paused or results
let shownAt = 0;
function show(name) {
  if (practice && (name === "select" || name === "practice")) endPractice();
  mode = name;
  shownAt = performance.now();
  for (const s of ["select", "options", "timing", "practice", "paused", "results"]) $("screen-" + s).hidden = s !== name;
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
  if (!samples && !practice) return;
  await wakeAudio();
  stopSong();
  if (practice) practice.loop = 0;
  loadChart(level);                  // a clean copy of the notes
  tally = { perfect: 0, great: 0, miss: 0 };
  combo = maxCombo = 0;
  errors = [];
  life = 0.5;
  word = "READY";
  wordAt = performance.now() + 600;  // shown a little longer than a judgment
  playSongFrom(practice ? -0.3 : -LEAD_IN);   // practice has its own count-in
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
  if (practice && now > (practice.loop + 1) * SONG_LENGTH + 0.2) nextLoop();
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
// 5. Practice: four bars go around until you leave, with four clicks before
//    each time. Nothing here counts towards your best score.
// ---------------------------------------------------------------
const PART_BARS = 4;
let partPicked = 0;      // 0 is the first four bars
let tempo = 70;          // percent of the song's real speed
const partCount = () => Math.floor(song.bars / PART_BARS);
function partBars(i) {   // the last part also takes the bars left over
  const from = i * PART_BARS;
  return { from, to: i === partCount() - 1 ? song.bars : from + PART_BARS };
}
const barsText = ({ from, to }) => `${from + 1}\u2013${to}`;

// Coming from a pause, start with the part you were in. From the results,
// start with the part you missed the most in.
function openPractice() {
  if (mode === "paused" && !practice) partPicked = Math.floor(pausedAt / BAR / PART_BARS);
  if (mode === "results") {
    const missed = Array(partCount()).fill(0);
    for (const n of notes) {
      const part = Math.min(partCount() - 1, Math.floor(n.time / BAR / PART_BARS + 0.001));
      missed[part] += (n.result === "miss") + (n.held === "miss");
    }
    if (Math.max(...missed)) partPicked = missed.indexOf(Math.max(...missed));
  }
  show("practice");
  const steps = Array(song.bars).fill(0);
  for (const n of notes) steps[Math.floor(n.time / BAR + 0.001)]++;
  $("strip").innerHTML = steps.map((n, bar) => `<button type="button" aria-label="Bar ${bar + 1}"><b style="height:${8 + 92 * n / Math.max(...steps)}%"></b></button>`).join("");
  [...$("strip").children].forEach((block, bar) => block.addEventListener("click", () => pickPart(Math.floor(bar / PART_BARS))));
  pickPart(partPicked);
}
function pickPart(i) {
  partPicked = Math.min(partCount() - 1, Math.max(0, i));
  showPractice();
}
function showPractice() {
  const { from, to } = partBars(partPicked), name = song.partOf(from);
  $("practice-song").textContent = `${song.title}  Lv.${song.charts[level].level}`;
  $("part-name").textContent = name[0].toUpperCase() + name.slice(1);
  $("part").textContent = barsText({ from, to });
  $("tempo").textContent = tempo + "%";
  [...$("strip").children].forEach((block, bar) => block.classList.toggle("on", bar >= from && bar < to));
}

let making = false;
async function startPractice() {
  if (making) return;
  making = true;
  try {
    await wakeAudio();
    const part = { ...partBars(partPicked), tempo: tempo / 100 }, stillHere = () => mode === "practice";
    const sides = await buildSong(song, () => {}, stillHere, part);
    if (!sides || !stillHere()) return;
    practice = { ...part, buffer: toBuffer(sides), loop: 0 };
    setTempo(song.bpm * part.tempo, 1 + part.to - part.from);   // one bar of clicks, then the part
    await startGame();
  } finally { making = false; }
}
function endPractice() {
  practice = null;
  useSong(song);
  loadChart(level);
}
// The notes for one time around. Two are kept ready, so the next one is already on its way up.
function practiceNotes(loop) {
  const bars = [".", ...song.charts[level].bars.slice(practice.from, practice.to)], start = loop * SONG_LENGTH;
  return readChart(bars).map(n => ({
    lane: n.lane, loop, time: start + n.time, ...(n.until && { until: start + Math.min(n.until, SONG_LENGTH) }),
  }));
}
function nextLoop() {
  const done = notes.filter(n => n.loop === practice.loop);
  const missed = done.reduce((sum, n) => sum + (n.result === "miss") + (n.held === "miss"), 0);
  word = missed ? missed + " MISS" : "CLEAR";
  wordAt = performance.now() + 500;
  practice.loop++;
  notes = [...notes.filter(n => n.loop >= practice.loop), ...practiceNotes(practice.loop + 1)];
}

// ---------------------------------------------------------------
// 6. Sound delay: tap along to clicks, and measure how late you hear them.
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
// 7. The pad. In the menus each panel does what the screen says next to its arrow.
// ---------------------------------------------------------------
const MENU_KEYS = {        // lanes: 0 ↙  1 ↖  2 center  3 ↗  4 ↘
  select: {
    0: () => pickingSong ? moveSong(-1) : pickLevel(level - 1),
    4: () => pickingSong ? moveSong(1) : pickLevel(level + 1),
    1: () => pickStage(true), 3: () => show("options"), 2: () => confirm(),
  },
  options: { 1: () => pickRow(pickedRow() - 1), 0: () => pickRow(pickedRow() + 1), 3: () => changeRow(1), 4: () => changeRow(-1), 2: () => show("select") },
  timing: { 0: closeTiming },
  practice: { 1: () => pickRow(pickedRow() + 1), 0: () => show("select"), 3: () => changeRow(1), 4: () => changeRow(-1), 2: startPractice },
  paused: { 2: resumeGame, 1: startGame, 3: openPractice, 0: () => show("select") },
  results: { 2: startGame, 0: () => show("select"), 1: openPractice, 3: fixDrift },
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
  "start-practice": startPractice, "leave-practice": () => show("select"), "paused-practice": openPractice, "results-practice": openPractice,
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
// 8. Every frame
// ---------------------------------------------------------------
function frame(ms) {
  requestAnimationFrame(frame);
  if (!width) return;
  if (mode !== "playing") return drawMenu(calm.matches ? 0.6 : ms / 1000);
  const now = songTime();
  advance(now);
  let bar = Math.max(0, Math.floor(now / BAR)), footer = [`${song.title}  Lv.${song.charts[level].level}`, score().toLocaleString("en-US")];
  if (practice) {
    bar = practice.from + Math.max(0, bar % SONG_BARS - 1);
    footer = [`Bars ${barsText(practice)}  ${practice.tempo * 100}%`, `Loop ${practice.loop + 1}`];
  }
  drawPlay({
    now, speed: saved.speed, notes, lit, life, word, wordAt, combo, footer,
    progress: now / SONG_LENGTH - (practice?.loop ?? 0), part: song.partOf(bar), calm: calm.matches,
    isGone: n => n.result && n.result !== "miss", isOn: n => n.until && n.result && !n.held,
    isBroken: n => n.held === "miss", isPressed: lane => fingers[lane].size > 0,
  });
  if (!practice && now > SONG_LENGTH - BAR * 0.25) finish();
}

// ---------------------------------------------------------------
// Start
// ---------------------------------------------------------------
const lastSong = () => Math.max(0, SONGS.findIndex(s => s.id === saved.song));
pickSong(lastSong());
pickStage(true);
resize();
document.fonts?.load("italic 800 40px Kanit").then(() => {   // draw the pictures again once the lettering has loaded
  const at = SONGS.indexOf(song);
  for (const [id, by] of [["prev-song", -1], ["this-song", 0], ["next-song", 1]]) drawPicture($(id).firstElementChild, songAt(at + by));
});
requestAnimationFrame(frame);
