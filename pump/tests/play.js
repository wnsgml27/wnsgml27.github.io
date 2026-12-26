// Plays the game in a pretend phone and checks the results.
// Run from the site's folder:  node pump/tests/play.js
// Needs Node and Playwright. Screenshots go to the folder in SHOTS (default /tmp/pump-shots).
const { chromium, devices } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const SHOTS = process.env.SHOTS || "/tmp/pump-shots";
const ROOT = path.join(__dirname, "..", "..");
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript" };
let failures = 0;
function check(name, ok, detail = "") {
  if (!ok) failures++;
  console.log(ok ? "ok  " : "FAIL", name, detail);
}

async function open(browser, url, size) {
  const context = await browser.newContext({ ...devices["iPhone 13"], deviceScaleFactor: 1, ...(size && { viewport: size }) });
  const page = await context.newPage();
  page.on("pageerror", e => check("no script errors", false, e.message));
  await page.goto(url);
  await page.waitForFunction(() => samples);
  return page;
}

// Plays through the chart with a pretend clock, so a one minute song takes a moment.
// how: "perfect", "late" (80 ms), "tap" (lets go of holds at once) or "none"
// or "gap" (misses everything in bars 17 to 20)
const simulate = (page, how) => page.evaluate(async how => {
  const realAudioTime = window.audioTime;
  await startGame();
  stopSong();
  let clock = 0;
  songStart = 0;
  window.audioTime = () => clock + delay();
  const lag = how === "late" ? 0.08 : 0.004;
  const presses = how === "none" ? [] : notes.filter(n => how !== "gap" || n.time < BAR * 16 - 0.01 || n.time > BAR * 20 - 0.01).map((n, i) => ({ n, id: "bot" + i, at: n.time + lag, off: how !== "tap" && n.until ? n.until : n.time + lag + 0.05 }));
  for (clock = -1; mode === "playing" && clock < 600; clock += 0.004) {
    for (const p of presses) {
      if (!p.down && clock >= p.at) { p.down = true; fingers[p.n.lane].add(p.id); step(p.n.lane, 0); }
      if (p.down && !p.up && clock >= p.off) { p.up = true; release(p.id); }
    }
    advance(clock);
    if (clock > SONG_LENGTH - BAR * 0.25) finish();
  }
  window.audioTime = realAudioTime;
  return { ...tally, score: score(), total, maxCombo, notes: notes.length, holds: notes.filter(n => n.until).length, mode };
}, how);

// Two thumbs: each side of the pad can only do one thing at a time, and the center is shared.
const unplayable = page => page.evaluate(() => {
  const bad = [];
  // each thumb needs a fifth of a second between steps
  const times = side => [...new Set(notes.filter(n => side ? n.lane > 2 : n.lane < 2).map(n => n.time))];
  for (const side of [0, 1]) times(side).forEach((t, i, all) => { if (i && t - all[i - 1] < 0.195) bad.push(`bar ${Math.floor(t / BAR) + 1} too fast for one thumb`); });
  for (const n of notes) {
    const busy = notes.filter(o => o !== n && (o.time === n.time || (o.until && o.time < n.time && o.until > n.time - 0.05)));
    const lanes = [n, ...busy].map(o => o.lane);
    const left = lanes.filter(l => l < 2).length, right = lanes.filter(l => l > 2).length;
    if (left > 1 || right > 1 || lanes.length > 2) bad.push(`bar ${Math.floor(n.time / BAR) + 1} lanes ${lanes}`);
    if (n.until && notes.some(o => o !== n && o.lane === n.lane && o.time > n.time && o.time <= n.until)) bad.push(`bar ${Math.floor(n.time / BAR) + 1} overlaps its own hold`);
  }
  return [...new Set(bad)];
});

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = http.createServer((req, res) => {
    let file = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
    if (file.endsWith("/")) file += "index.html";
    fs.readFile(file, (err, data) => {
      res.writeHead(err ? 404 : 200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
      res.end(data);
    });
  }).listen(0);
  const url = `http://localhost:${server.address().port}/pump/`;
  const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });

  // pretend clock: rules and scoring
  const rules = (async () => {
    const page = await open(browser, url);
    for (let n = 0; n < await page.evaluate(() => SONGS.length); n++) {
      await page.evaluate(n => pickSong(n), n);
      await page.waitForFunction(() => samples);
      const sound = await page.evaluate(() => {
        let peak = 0, sum = 0, bad = 0;
        for (const x of samples[0]) { peak = Math.max(peak, Math.abs(x)); sum += x * x; if (!Number.isFinite(x)) bad++; }
        return { title: song.title, peak: +peak.toFixed(2), loudness: +Math.sqrt(sum / samples[0].length).toFixed(3), bad };
      });
      check(`${sound.title} sound`, !sound.bad && sound.peak < 1 && sound.loudness > 0.1, JSON.stringify(sound));
      for (let i = 0; i < await page.evaluate(() => song.charts.length); i++) {
        await page.evaluate(i => pickLevel(i), i);
        const [name, bars, count, songBars] = await page.evaluate(() => [`${song.title} ${song.charts[level].level}`, song.charts[level].bars.length, notes.length, SONG_BARS]);
        check(`${name} covers the song`, bars === songBars, `${bars} bars, ${count} notes`);
        const bad = await unplayable(page);
        check(`${name} fits two thumbs`, !bad.length, bad.join("; "));
        const p = await simulate(page, "perfect");
        check(`${name} perfect play`, p.score === 1000000 && p.maxCombo === p.total, JSON.stringify(p));
        await page.evaluate(() => show("select"));
      }
    }
    await page.evaluate(() => pickSong(0));
    await page.evaluate(() => pickLevel(1));
    const l = await simulate(page, "late");
    check("late play is all Great, holds still count", l.great === l.notes && l.perfect === l.holds && !l.miss, JSON.stringify(l));
    const t = await simulate(page, "tap");
    check("letting go breaks every long hold", t.miss > 0 && t.miss <= t.holds && t.perfect + t.miss === t.total, JSON.stringify(t));
    const n = await simulate(page, "none");
    check("no play is all Miss", n.miss === n.total && n.score === 0, JSON.stringify(n));
    await simulate(page, "gap");
    const worst = await page.evaluate(() => { openPractice(); return $("part").textContent; });
    check("practice opens at the part you missed", worst === "17\u201320", worst);
  })();

  // real clock: loop one part, then pause it, change it and leave
  const loops = (async () => {
    const page = await open(browser, url);
    await page.evaluate(() => { pickSong(1); pickLevel(2); pickStage(false); openPractice(); pickPart(4); tempo = 80; showPractice(); });
    await page.screenshot({ path: `${SHOTS}/practice.png` });
    await page.evaluate(() => {
      window.hits = [];
      const bot = () => {
        requestAnimationFrame(bot);
        if (mode !== "playing") return;
        const now = songTime();
        for (const n of notes) {
          const id = "bot" + n.lane + n.time;
          if (!n.botDown && now >= n.time) { n.botDown = true; fingers[n.lane].add(id); step(n.lane, performance.now()); hits.push(n); }
          if (n.botDown && !n.botUp && now >= (n.until ?? n.time + 0.06)) { n.botUp = true; release(id); }
        }
      };
      bot();
    });
    await page.tap("#start-practice");
    await page.waitForFunction(() => mode === "playing" && songTime() > 4);
    await page.screenshot({ path: `${SHOTS}/practice-play.png` });
    await page.waitForFunction(() => practice.loop === 2 && songTime() > SONG_LENGTH * 2 + BAR * 1.5, null, { timeout: 60000 });
    const p = await page.evaluate(() => ({ miss: tally.miss, perfect: tally.perfect, loops: practice.loop, inPart: hits.filter(n => n.loop === 0).length, second: hits.filter(n => n.loop === 1).length,
      chart: song.charts[level].bars.slice(16, 20).join("").match(/[A-Z]/g).length }));
    check("practice loops the same part", !p.miss && p.inPart === p.chart && p.second === p.chart, JSON.stringify(p));
    await page.tap("#pause");
    await page.tap("#paused-practice");
    const kept = await page.evaluate(() => [mode, $("part").textContent, SONG_BARS, practice === null]);
    await page.tap("#leave-practice");
    const left = await page.evaluate(() => [mode, SONG_BARS, Math.round(SONG_LENGTH * 10) / 10, notes.length, Object.keys(saved.scores).length]);
    check("leaving practice brings the whole song back", kept.join() === "practice,17\u201320,37,true" && left.join() === "select,37,59.2,251,0", JSON.stringify([kept, left]));
  })();

  // real clock, real sound: one full play each way up
  const full = async (name, size, songNumber, chart) => {
    const page = await open(browser, url, size);
    await page.evaluate(([n, i]) => { pickSong(n); pickLevel(i); pickStage(false); }, [songNumber, chart]);
    await page.waitForFunction(() => samples);
    await page.evaluate(() => {
      const bot = () => {
        requestAnimationFrame(bot);
        if (mode !== "playing") return;
        const now = songTime();
        notes.forEach((n, i) => {
          if (!n.botDown && now >= n.time) { n.botDown = true; fingers[n.lane].add("bot" + i); step(n.lane, performance.now()); }
          if (n.botDown && !n.botUp && now >= (n.until ?? n.time + 0.06)) { n.botUp = true; release("bot" + i); }
        });
      };
      bot();
    });
    await page.tap("#start");
    for (const at of [5.8, 38.4]) {
      await page.waitForFunction(t => songTime() >= t, at, { timeout: 70000 });
      await page.screenshot({ path: `${SHOTS}/${name}-${at}.png` });
    }
    await page.waitForFunction(() => mode === "results", null, { timeout: 90000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/${name}-results.png` });
    const r = await page.evaluate(() => ({ ...tally, total, score: score() }));
    check(`full play, ${name}`, r.miss === 0 && r.perfect > r.total * 0.9, JSON.stringify(r));
  };

  // real touches: hold a panel with one finger, tap another, then let go
  const touch = (async () => {
    const page = await open(browser, url);
    await page.screenshot({ path: `${SHOTS}/select.png` });
    await page.tap("#start");         // pick this song
    await page.screenshot({ path: `${SHOTS}/level.png` });
    await page.tap("#start");
    await page.waitForFunction(() => mode === "playing");
    const cdp = await page.context().newCDPSession(page);
    const at = await page.evaluate(() => [0, 1, 2, 3, 4].map(l => {
      const r = pads.find(p => +p.dataset.lane === l).getBoundingClientRect();
      const x = l < 2 ? r.left + 30 : l > 2 ? r.right - 30 : r.left + r.width / 2;
      const y = l === 1 || l === 3 ? r.top + 25 : l === 2 ? r.top + r.height / 2 : r.bottom - 25;
      return { x, y };
    }));
    const send = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    const down = () => page.evaluate(() => fingers.map(f => f.size).join(""));
    await send("touchStart", [{ ...at[0], id: 1 }]);
    const one = await down();
    await send("touchStart", [{ ...at[0], id: 1 }, { ...at[4], id: 2 }]);
    const two = await down();
    await send("touchEnd", [{ ...at[0], id: 1 }]); // only the first finger lifts
    const left = await down();
    await send("touchEnd", []);
    check("fingers are tracked", [one, two, left, await down()].join() === "10000,10001,00001,00000", [one, two, left, await down()].join());
    await page.tap("#pause");
    const paused = await page.evaluate(() => mode);
    await page.screenshot({ path: `${SHOTS}/paused.png` });
    await page.tap("#resume");
    check("pause and resume", paused === "paused" && await page.evaluate(() => mode) === "playing");
    await page.tap("#pause");
    await page.tap("#quit");
    // the panels run the menus, as in the arcade
    const key = lane => page.touchscreen.tap(at[lane].x, at[lane].y);
    await key(1);                     // back to the songs
    await key(4);                     // next song
    const second = await page.evaluate(() => song === SONGS[1]);
    await page.screenshot({ path: `${SHOTS}/song2.png` });
    await key(2);                     // pick it
    await key(4);                     // next level
    await key(3);                     // options
    await key(3);                     // speed up
    await key(0);                     // next row
    await key(3);                     // more delay
    const set = await page.evaluate(() => [saved.speed, saved.offset % 5, level]);
    await page.screenshot({ path: `${SHOTS}/options.png` });
    await key(0);
    await key(3);                     // measure delay
    await page.waitForFunction(() => mode === "timing");
    await page.screenshot({ path: `${SHOTS}/timing.png` });
    await key(0);
    const back = await page.evaluate(() => mode);
    await key(2);
    await page.waitForFunction(() => samples);
    await key(2);
    await page.waitForFunction(() => mode === "playing", null, { timeout: 3000 }).catch(() => {});
    check("keys run the menus", set[0] === 5 && set[1] === 0 && set[2] === 2 && second && back === "options" && await page.evaluate(() => mode) === "playing", JSON.stringify([set, back]));
  })();

  await Promise.all([rules, loops, touch, full("upright", null, 1, 2), full("sideways", { width: 844, height: 390 }, 0, 1)]);
  await browser.close();
  server.close();
  console.log(failures ? `${failures} failed` : "all passed");
  process.exit(failures ? 1 : 0);
})();
