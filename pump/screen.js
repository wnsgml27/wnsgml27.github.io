// ---------------------------------------------------------------
// Draws the machine's screen: background, arrows, gauge, judgment.
// ---------------------------------------------------------------
const COLORS = [                      // main color and its lit side
  ["#1c6fe0", "#4aa3ff"],             // ↙
  ["#e0162b", "#ff5262"],             // ↖
  ["#ffb700", "#ffdd3c"],             // center
  ["#e0162b", "#ff5262"],             // ↗
  ["#1c6fe0", "#4aa3ff"],             // ↘
];
const JUDGE_COLORS = { PERFECT: "#6fdcff", GREAT: "#63e06a", MISS: "#ff4658", READY: "#fff", CLEAR: "#ffc60a" };

// Shapes sit in a box from -1 to 1. The arrow points up left and is turned for the others.
const ARROW = "M-.92-.92H.46V-.4H.16L.92.36.36.92-.4.16V.46H-.92Z";
const SQUARE = "M-.86-.86H.86V.86H-.86Z";
const FEET = "M-.5-.2a.2.34 0 1 0 .4 0a.2.34 0 1 0-.4 0ZM-.46.42a.16.17 0 1 0 .32 0a.16.17 0 1 0-.32 0ZM.1-.2a.2.34 0 1 0 .4 0a.2.34 0 1 0-.4 0ZM.14.42a.16.17 0 1 0 .32 0a.16.17 0 1 0-.32 0Z";
const HALF = "M-1-1H1V1Z";            // the lit side
const TURN = [270, 0, 0, 90, 180];
const shape = lane => lane === 2 ? SQUARE : ARROW;

// a flat one, for the menus
const markSvg = lane => `<svg viewBox="-1 -1 2 2" aria-hidden="true"><path transform="rotate(${TURN[lane]})" fill="currentColor" d="${shape(lane)}"/></svg>`;
// the full one, for the pad
let clips = 0;
function panelSvg(lane) {
  const id = "clip" + clips++, [main, side] = COLORS[lane];
  return `<svg viewBox="-1 -1 2 2" aria-hidden="true"><clipPath id="${id}"><path d="${shape(lane)}"/></clipPath>
    <g transform="rotate(${TURN[lane]})"><g clip-path="url(#${id})"><path fill="${main}" d="M-1-1H1V1H-1Z"/><path fill="${side}" d="${HALF}"/></g>
    <path d="${shape(lane)}" fill="none" stroke="#fff" stroke-width=".07"/></g>${lane === 2 ? `<path fill="#3a2500" d="${FEET}"/>` : ""}</svg>`;
}

const canvas = document.getElementById("canvas"), pen = canvas.getContext("2d");
let width, height, size, pixels, noteArt = [], targetArt = [];

// Draw each arrow once, then stamp copies of it: much faster on a phone.
function makeArt(lane, isTarget) {
  const c = document.createElement("canvas");
  c.width = c.height = Math.ceil(size * pixels);
  const p = c.getContext("2d"), path = new Path2D(shape(lane)), [main, side] = COLORS[lane];
  p.translate(c.width / 2, c.height / 2);
  p.scale(c.width / 2.1, c.width / 2.1);
  p.save();
  p.rotate(TURN[lane] * Math.PI / 180);
  p.lineJoin = "round";
  p.strokeStyle = "#000"; p.lineWidth = 0.16; p.stroke(path);
  p.clip(path);
  p.fillStyle = isTarget ? "#23272b" : main; p.fillRect(-1, -1, 2, 2);
  p.fillStyle = isTarget ? "#343a40" : side; p.fill(new Path2D(HALF));
  p.strokeStyle = isTarget ? "#c9d1d8" : "#fff"; p.lineWidth = 0.17; p.stroke(path);
  p.restore();
  if (lane === 2) { p.fillStyle = isTarget ? "#c9d1d8" : "#3a2500"; p.fill(new Path2D(FEET)); }
  return c;
}

function resize() {
  pixels = Math.min(2, devicePixelRatio || 1);
  width = canvas.clientWidth; height = canvas.clientHeight;
  canvas.width = width * pixels; canvas.height = height * pixels;
  pen.setTransform(pixels, 0, 0, pixels, 0, 0);
  size = Math.min((width - 8) / 5, 78);          // arrows sit right next to each other
  noteArt = COLORS.map((_, lane) => makeArt(lane, false));
  targetArt = COLORS.map((_, lane) => makeArt(lane, true));
}
new ResizeObserver(resize).observe(canvas);

const laneX = lane => width / 2 + (lane - 2) * size;
const stamp = (img, x, y, s = size) => pen.drawImage(img, x - s / 2, y - s / 2, s, s);

// ---------------------------------------------------------------
// The background: a tunnel of turning squares that moves with the beat.
// Each part of a song has its own two colors, set in the song's file.
// ---------------------------------------------------------------
function drawTunnel(p, w, h, beats, colors, rings = 12) {
  const move = beats / 2, step = Math.floor(move), part = move - step;
  p.fillStyle = colors[1];
  p.fillRect(0, 0, w, h);
  for (let i = 0; i < rings; i++) {
    const r = Math.hypot(w, h) * 0.95 * 0.74 ** (i - part + 1);
    p.save();
    p.translate(w / 2, h * 0.5);
    p.rotate((step - i + part) * 0.13 + 0.5);
    p.fillStyle = colors[((i - step) % 2 + 2) % 2];
    p.fillRect(-r, -r, r * 2, r * 2);
    p.restore();
  }
}
function drawMenu(beats) { drawTunnel(pen, width, height, beats, song.colors.verse); }

// The song pictures on the select screen. Each song draws its own.
function drawPicture(c, song) {
  c.width = 640; c.height = 480;
  song.picture(c.getContext("2d"));
}
// Slanted lettering for the pictures. lines: [[text, size], ...], middle: how far down it sits
function drawTitle(p, lines, middle = 240) {
  p.save();
  p.textAlign = "center"; p.textBaseline = "alphabetic"; p.lineJoin = "round";
  p.transform(1, -0.12, 0, 1, 320, middle);
  let y = -lines.reduce((sum, [, px]) => sum + px * 0.85, 0) / 2;
  for (const [text, px] of lines) {
    y += px * 0.85;
    p.font = `italic 800 ${px}px Kanit, "Arial Black", sans-serif`;
    p.strokeStyle = "#000"; p.lineWidth = px * 0.18; p.strokeText(text, -8, y - px * 0.08);
    p.fillStyle = "#fff"; p.fillText(text, -8, y - px * 0.08);
  }
  p.restore();
}

// ---------------------------------------------------------------
// Playing
// ---------------------------------------------------------------
function letters(text, x, y, px, color, align = "center") {
  pen.font = `italic 800 ${px}px Kanit, "Arial Black", sans-serif`;
  pen.textAlign = align; pen.textBaseline = "middle"; pen.lineJoin = "round";
  pen.strokeStyle = "#000"; pen.lineWidth = Math.max(4, px * 0.2); pen.strokeText(text, x, y);
  pen.fillStyle = color; pen.fillText(text, x, y);
}

// The life gauge: slanted blocks, red at the low end and green at the high end.
function drawGauge(life, beat) {
  const x = 8, y = 9, w = width - 62, h = 18, blocks = 24, b = w / blocks;
  pen.fillStyle = "#000"; pen.fillRect(x - 4, y - 4, w + 8, h + 8);
  pen.strokeStyle = "#fff"; pen.lineWidth = 2; pen.strokeRect(x - 3, y - 3, w + 6, h + 6);
  for (let i = 0; i < blocks; i++) {
    const on = i < life * blocks - (beat < 0.5 ? 0 : 1) || life >= 1;   // the end of the bar bounces
    pen.fillStyle = !on ? "#24282b" : i < 5 ? "#ec1f33" : i < 13 ? "#ffc60a" : "#4fd257";
    pen.beginPath();
    pen.moveTo(x + i * b + 4, y); pen.lineTo(x + i * b + b + 2, y);
    pen.lineTo(x + i * b + b - 2, y + h); pen.lineTo(x + i * b, y + h);
    pen.fill();
  }
}

// The long body of a hold, from its arrow down to its tail.
function drawBody(note, y, tail, isHeld, isBroken) {
  const x = laneX(note.lane), w = size * 0.6, [main, side] = COLORS[note.lane];
  pen.globalAlpha = isBroken ? 0.3 : 1;
  pen.fillStyle = "#000"; pen.fillRect(x - w / 2 - 3, y, w + 6, Math.max(0, tail - y) + 3);
  pen.fillStyle = "#fff"; pen.fillRect(x - w / 2, y, w, Math.max(0, tail - y));
  pen.fillStyle = isHeld ? side : main; pen.fillRect(x - w / 2 + 4, y, w - 8, Math.max(0, tail - y - 4));
  pen.globalAlpha = 1;
}

// view: { now, speed, notes, isGone(note), isOn(note), isBroken(note), isPressed(lane), lit, life,
//         word, wordAt, combo, footer: [left, right], progress, part, calm }
function drawPlay(view) {
  const { now, notes } = view, ms = performance.now();
  const beats = now / BEAT, beat = ((beats % 1) + 1) % 1;
  drawTunnel(pen, width, height, view.calm ? 0.6 : beats, song.colors[view.part]);

  const top = 44 + size * 0.5;                               // where notes should be pressed
  const travel = Math.max(200, height - top) * view.speed / 3.6; // pixels per second
  for (let i = 0; i < 5; i++) stamp(targetArt[i], laneX(i), top);

  const visible = [];
  for (const n of notes) {
    if (top + (n.time - now) * travel > height + size) break;   // the rest are further down
    if ((n.until ?? n.time) >= now - 1) visible.push(n);
  }
  for (const n of visible) {
    if (!n.until || n.held === "perfect" || n.until <= now) continue;
    const y = top + (n.time - now) * travel, on = view.isOn(n);
    drawBody(n, on ? Math.max(y, top) : y, top + (n.until - now) * travel, on && view.isPressed(n.lane), view.isBroken(n));
    if (on && y < top) stamp(noteArt[n.lane], laneX(n.lane), top);
  }
  // latest notes first, so the next one to hit is always on top
  for (let i = visible.length - 1; i >= 0; i--) {
    const n = visible[i];
    if (!view.isGone(n)) stamp(noteArt[n.lane], laneX(n.lane), top + (n.time - now) * travel);
  }
  // a hit arrow stays on its target for a moment and bursts
  for (let i = 0; i < 5; i++) {
    const t = (ms - view.lit[i]) / 160;
    if (t >= 1) continue;
    pen.globalAlpha = 1 - t;
    stamp(noteArt[i], laneX(i), top, view.calm ? size : size * (1 + t * 0.35));
    pen.globalAlpha = 1;
  }

  drawGauge(view.life, beat);

  // judgment and combo, big in the middle
  const age = (ms - view.wordAt) / 1000, middle = Math.max(top + size + 20, height * 0.5);
  if (view.word && age < 0.9) {
    const grow = view.calm ? 1 : 1 + 0.3 * Math.max(0, 1 - age / 0.09);
    pen.globalAlpha = Math.min(1, (0.9 - age) / 0.25);
    letters(view.word, width / 2, middle, 40 * grow, JUDGE_COLORS[view.word] ?? JUDGE_COLORS.MISS);
    if (view.combo >= 4) {
      letters("COMBO", width / 2, middle + 32, 15, "#fff");
      letters(view.combo, width / 2, middle + 62, 42 * grow, "#fff");
    }
    pen.globalAlpha = 1;
  }

  // song, level and score along the bottom (bars, tempo and loop in practice)
  pen.fillStyle = "#0b0c0d"; pen.fillRect(0, height - 28, width, 28);
  pen.fillStyle = "#ffc60a"; pen.fillRect(0, height - 28, width * Math.min(1, Math.max(0, view.progress)), 3);
  pen.fillStyle = "#fff"; pen.textBaseline = "middle";
  pen.font = '500 15px Kanit, sans-serif';
  pen.textAlign = "left"; pen.fillText(view.footer[0], 10, height - 12);
  pen.textAlign = "right"; pen.fillText(view.footer[1], width - 10, height - 12);
}
