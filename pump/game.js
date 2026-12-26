// ---------------------------------------------------------------
// Pocket Pump: the game itself.
// song.js makes the music, chart.js holds the steps.
// ---------------------------------------------------------------
const $ = id => document.getElementById(id);

// Tune the feel of the game here.
const PERFECT = 0.050;   // seconds early or late that still count
const GREAT = 0.110;
const LEAD_IN = 2;       // quiet seconds before the song starts
const COLORS = ["#45a2ff", "#ff5263", "#ffd045", "#ff5263", "#45a2ff"]; // ↙ ↖ center ↗ ↘
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const notes = readChart(CHART);  // { time, lane } and, once played, { result }

// ---------------------------------------------------------------
// 1. Settings, remembered on this phone.
// ---------------------------------------------------------------
const saved = { speed: 4, offset: null, best: 0 };  // offset in ms, null = automatic
try { Object.assign(saved, JSON.parse(localStorage.getItem("pocket-pump"))); } catch {}
function save() {
  try { localStorage.setItem("pocket-pump", JSON.stringify(saved)); } catch {}
  showSettings();
}
function showSettings() {
  $("speed").textContent = saved.speed;
  $("offset").textContent = saved.offset === null ? "auto" : saved.offset + " ms";
  $("best").textContent = saved.best ? "Best score " + saved.best.toLocaleString("en-US") : "";
}
function changeSpeed(by) {
  saved.speed = Math.min(8, Math.max(1, saved.speed + by));
  save();
}
$("slower").addEventListener("click", () => changeSpeed(-1));
$("faster").addEventListener("click", () => changeSpeed(1));

// ---------------------------------------------------------------
// 2. Sound and the clock. The song is the clock: notes are placed by
//    how much of it has been heard, so they can't drift apart.
// ---------------------------------------------------------------
let samples = null;      // [left, right] from song.js
let audio, buffer, source;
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
let mode = "title";      // title, timing, playing, paused or results
function show(name) {
  mode = name;
  for (const s of ["title", "timing", "paused", "results"]) $("screen-" + s).hidden = s !== name;
  $("hud").hidden = name !== "playing" && name !== "paused";
  if (name === "title") { $("combo").textContent = $("judge").textContent = ""; }
}

// ---------------------------------------------------------------
// 4. Playing: start, hit, miss, finish
// ---------------------------------------------------------------
let tally, combo, maxCombo, errors, pausedAt;

async function startGame() {
  await wakeAudio();
  stopSong();
  notes.forEach(n => delete n.result);
  tally = { perfect: 0, great: 0, miss: 0 };
  combo = maxCombo = 0;
  errors = [];
  $("judge").textContent = $("combo").textContent = "";
  $("score").textContent = "0";
  sparks.length = 0;
  playSongFrom(-LEAD_IN);
  show("playing");
}

const score = () => Math.round(1000000 * (tally.perfect + tally.great * 0.6) / notes.length);

function judge(note, result) {
  note.result = result;
  tally[result]++;
  combo = result === "miss" ? 0 : combo + 1;
  maxCombo = Math.max(maxCombo, combo);
  if (result !== "miss") sparks.push({ lane: note.lane, at: performance.now(), result });

  $("score").textContent = score().toLocaleString("en-US");
  $("combo").textContent = combo >= 4 ? combo : "";
  const label = $("judge");
  label.textContent = result[0].toUpperCase() + result.slice(1);
  label.className = "judge " + result;
  void label.offsetWidth;            // restart the animation
  label.classList.add("pop");
}

// A panel was pressed. Take the oldest waiting note in that lane that is close enough.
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

function finish() {
  stopSong();
  const s = score(), all = tally.miss === 0;
  const isBest = s > saved.best;
  $("grade").textContent = s === 1000000 ? "SSS" : all && s >= 900000 ? "SS" : s >= 900000 ? "S" : s >= 800000 ? "A" : s >= 650000 ? "B" : s >= 500000 ? "C" : "D";
  $("final").textContent = s.toLocaleString("en-US");
  $("n-perfect").textContent = tally.perfect;
  $("n-great").textContent = tally.great;
  $("n-miss").textContent = tally.miss;
  $("n-combo").textContent = maxCombo;

  const drift = errors.length ? Math.round(1000 * middle(errors)) : 0;
  const off = errors.length >= 20 && Math.abs(drift) >= 12;
  $("drift").textContent = (isBest ? "New best score. " : "") +
    (off ? `Your steps were about ${Math.abs(drift)} ms ${drift > 0 ? "late" : "early"}.` : "");
  $("fix-drift").hidden = !off;
  $("fix-drift").onclick = () => {
    saved.offset = Math.round(delay() * 1000) + drift;
    save();
    $("fix-drift").hidden = true;
    $("drift").textContent = "Timing adjusted for your next play.";
  };
  if (isBest) { saved.best = s; save(); }
  $("combo").textContent = $("judge").textContent = "";
  show("results");
}

function middle(list) { // the median, so one wild tap doesn't matter
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

$("start").addEventListener("click", startGame);
$("again").addEventListener("click", startGame);
$("restart").addEventListener("click", startGame);
$("pause").addEventListener("click", pauseGame);
$("resume").addEventListener("click", resumeGame);
$("quit").addEventListener("click", () => show("title"));
$("to-title").addEventListener("click", () => show("title"));
// phone locked, call came in, switched apps
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  pauseGame();
  if (mode === "timing") closeTiming();
});

// ---------------------------------------------------------------
// 5. Set timing: tap along to clicks, and measure how late you hear them.
// ---------------------------------------------------------------
const CLICK_GAP = 0.6;   // seconds between clicks
const TAPS = 12;
let firstClick, nextClick, clickTimer, taps;

async function openTiming() {
  await wakeAudio();
  clockGap = null;
  taps = [];
  $("timing-note").textContent = "";
  $("tapper").textContent = "Tap to the clicks";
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
  show("title");
}
function timingTap(pageMs) {
  // how long after the nearest click, counting up to 450 ms late and 150 ms early
  const since = audioTime(pageMs) - firstClick + 0.15;
  taps.push(since - Math.floor(since / CLICK_GAP) * CLICK_GAP - 0.15);
  if (taps.length < TAPS) {
    $("tapper").textContent = `${TAPS - taps.length} more`;
    $("timing-note").textContent = "";
    return;
  }
  const good = taps.slice(3);        // the first few are for finding the beat
  const mid = middle(good);
  const steady = good.filter(t => Math.abs(t - mid) < 0.06).length >= 6;
  if (steady) { saved.offset = Math.round(mid * 1000); save(); }
  $("timing-note").textContent = steady
    ? `Set to ${saved.offset} ms. Do this again if you change earbuds or speakers.`
    : "Those taps were too uneven to use. Try once more.";
  $("tapper").textContent = "Tap to try again";
  taps = [];
}
$("open-timing").addEventListener("click", openTiming);
$("close-timing").addEventListener("click", closeTiming);
$("tapper").addEventListener("pointerdown", e => timingTap(e.timeStamp));
$("tapper").addEventListener("keydown", e => {
  if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); timingTap(e.timeStamp); }
});

// ---------------------------------------------------------------
// 6. The panels: touch and keyboard
// ---------------------------------------------------------------
const ARROW = "M-.88-.88H.42V-.42H.12L.88.34.34.88-.42.12V.42H-.88Z";  // points up left
const CENTER = "M-.55-.85H.55Q.85-.85.85-.55V.55Q.85.85.55.85H-.55Q-.85.85-.85.55V-.55Q-.85-.85-.55-.85ZM0-.38A.38.38 0 1 0 0 .38 .38.38 0 1 0 0-.38Z";
const TURN = [270, 0, 0, 90, 180];
const shape = lane => lane === 2 ? CENTER : ARROW;

const pads = [...document.querySelectorAll(".pads button")];
for (const pad of pads) {
  const lane = +pad.dataset.lane;
  pad.innerHTML = `<svg viewBox="-1 -1 2 2" aria-hidden="true"><path transform="rotate(${TURN[lane]})" fill="currentColor" fill-rule="evenodd" d="${shape(lane)}"/></svg>`;
}

const flashTimers = [];
function flash(lane) {
  const lit = pads.filter(p => +p.dataset.lane === lane);
  lit.forEach(p => p.classList.add("hit"));
  clearTimeout(flashTimers[lane]);
  flashTimers[lane] = setTimeout(() => lit.forEach(p => p.classList.remove("hit")), 110);
}

// One listener for the whole area. A touch in a gap goes to the nearest panel.
$("pads").addEventListener("pointerdown", e => {
  if (mode !== "playing") return;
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
  step(+pad.dataset.lane, e.timeStamp);
});
$("pads").addEventListener("contextmenu", e => e.preventDefault());

document.addEventListener("keydown", e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Escape") {
    if (mode === "playing") pauseGame();
    else if (mode === "paused") resumeGame();
    return;
  }
  const lane = LANES.indexOf(e.key.toUpperCase());
  if (lane >= 0 && mode === "playing") step(lane, e.timeStamp);
});

// ---------------------------------------------------------------
// 7. Drawing the field
// ---------------------------------------------------------------
const canvas = $("canvas"), pen = canvas.getContext("2d");
let width, height, size, sprites = [], targets = [];
const sparks = [];       // bursts where a note was just hit

const paths = [ARROW, CENTER].map(d => new Path2D(d));

// Draw each arrow once, then stamp copies of it: much faster on a phone.
function makeSprite(lane, isTarget, ratio) {
  const c = document.createElement("canvas");
  c.width = c.height = Math.ceil(size * ratio);
  const p = c.getContext("2d"), path = paths[lane === 2 ? 1 : 0];
  p.translate(c.width / 2, c.height / 2);
  p.scale(c.width / 2.3, c.width / 2.3);
  // light always comes from the top, so make the gradient before turning
  const angle = TURN[lane] * Math.PI / 180;
  const up = [Math.sin(-angle) * -1, -Math.cos(-angle)].map(v => +v.toFixed(3));
  const light = p.createLinearGradient(up[0], up[1], -up[0], -up[1]);
  p.rotate(angle);
  p.lineJoin = "round";
  if (isTarget) {
    p.fillStyle = "rgb(18 16 22 / 0.6)"; p.fill(path, "evenodd");
    p.strokeStyle = "#c9b6ff"; p.lineWidth = 0.1; p.stroke(path);
    return c;
  }
  p.strokeStyle = "#0b090f"; p.lineWidth = 0.24; p.stroke(path);
  light.addColorStop(0, "#fff"); light.addColorStop(0.3, COLORS[lane]); light.addColorStop(1, COLORS[lane]);
  p.fillStyle = light; p.fill(path, "evenodd");
  p.strokeStyle = "rgb(255 255 255 / 0.85)"; p.lineWidth = 0.07; p.stroke(path);
  return c;
}

function resize() {
  const ratio = Math.min(2, devicePixelRatio || 1);
  width = canvas.clientWidth; height = canvas.clientHeight;
  canvas.width = width * ratio; canvas.height = height * ratio;
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  size = Math.min(width / 5.3, 76);
  sprites = COLORS.map((_, lane) => makeSprite(lane, false, ratio));
  targets = COLORS.map((_, lane) => makeSprite(lane, true, ratio));
}
new ResizeObserver(resize).observe(canvas);

const laneX = lane => width / 2 + (lane - 2) * size * 1.02;
const stamp = (img, x, y, s = size) => pen.drawImage(img, x - s / 2, y - s / 2, s, s);

function draw(now, isPlayed) {
  pen.clearRect(0, 0, width, height);
  const top = Math.max(size * 0.62, 62) + size * 0.3;      // where notes should be pressed
  const travel = (height - top) * saved.speed / 3.6;       // pixels per second
  const beat = calm.matches ? 1 : ((now / BEAT) % 1 + 1) % 1;

  // a soft lane behind the arrows, and a line that pulses on every beat
  pen.fillStyle = "rgb(18 16 22 / 0.45)";
  pen.fillRect(laneX(0) - size * 0.6, 0, laneX(4) - laneX(0) + size * 1.2, height);
  pen.fillStyle = `rgb(201 182 255 / ${0.10 + 0.25 * (1 - beat) ** 2})`;
  pen.fillRect(laneX(0) - size * 0.6, top - size * 0.56, laneX(4) - laneX(0) + size * 1.2, size * 1.12);
  for (let lane = 0; lane < 5; lane++) stamp(targets[lane], laneX(lane), top);

  for (const n of notes) {
    const y = top + (n.time - now) * travel;
    if (y > height + size) break;                          // the rest are further down
    if (y < -size || isPlayed(n)) continue;
    stamp(sprites[n.lane], laneX(n.lane), y);
  }

  const ms = performance.now();
  while (sparks.length && ms - sparks[0].at > 260) sparks.shift();
  for (const s of sparks) {
    const t = (ms - s.at) / 260;
    pen.globalAlpha = 1 - t;
    stamp(sprites[s.lane], laneX(s.lane), top, calm.matches ? size : size * (1 + 0.5 * t));
    pen.globalAlpha = 1;
  }
}

// behind the title, the chorus plays itself
let demoLast = 0;
function drawDemo(ms) {
  const from = 12 * BAR, length = 8 * BAR;
  const now = calm.matches ? from + 0.6 : from + (ms / 1000) % length;
  if (!calm.matches) for (const n of notes) {
    if (n.time > demoLast && n.time <= now) { flash(n.lane); sparks.push({ lane: n.lane, at: ms }); }
  }
  demoLast = now;
  draw(now, n => n.time <= now);
}

function frame(ms) {
  requestAnimationFrame(frame);
  if (!width) return;
  if (mode === "title") return drawDemo(ms);
  if (mode !== "playing") return;
  const now = songTime();
  for (const n of notes) {
    if (n.time > now - GREAT) break;
    if (!n.result) judge(n, "miss");
  }
  draw(now, n => n.result && n.result !== "miss");
  $("progress").style.transform = `scaleX(${Math.min(1, Math.max(0, now / SONG_LENGTH))})`;
  if (now > SONG_LENGTH - BAR * 0.25) finish();
}

// ---------------------------------------------------------------
// Start
// ---------------------------------------------------------------
showSettings();
resize();
requestAnimationFrame(frame);
buildSong(part => { $("start").textContent = `Loading song ${Math.round(part * 100)}%`; }).then(result => {
  samples = result;
  $("start").textContent = "Start";
  $("start").disabled = false;
});
