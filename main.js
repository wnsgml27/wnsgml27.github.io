// ---------------------------------------------------------------
// 1. Pages. On the real site these are separate files; here we
//    show one <section> at a time based on the #hash in the URL.
// ---------------------------------------------------------------
const views = ["home", "about", "projects", "bookmarks", "kitchen", "reading"];
const FULL_MODE_VIEWS = ["kitchen", "reading"];
let unlocked = false; // has the secret sequence been entered? (resets on reload)

function showView(name) {
  if (!views.includes(name)) name = "home";
  if (FULL_MODE_VIEWS.includes(name) && !unlocked) {
    name = "home";
    // drop the locked #hash too, or its shortcut would do nothing after unlocking
    history.replaceState(null, "", "#home");
  }

  hideBookCard();
  for (const v of views) {
    document.getElementById("view-" + v).hidden = v !== name;
  }
  // mark the current link in the header
  document.querySelectorAll("nav.top a[data-view]").forEach(a => {
    if (a.dataset.view === name) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });

  const view = document.getElementById("view-" + name);
  view.classList.remove("enter");
  void view.offsetWidth;          // restart the animation
  view.classList.add("enter");
  window.scrollTo({ top: 0, behavior: "instant" });
  setupReveals(view);
}

window.addEventListener("hashchange", () => showView(location.hash.slice(1)));

// ---------------------------------------------------------------
// 2. Scroll reveals. Items on screen rise in right away, with a
//    small stagger. Items further down wait until you scroll to them.
// ---------------------------------------------------------------
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) {
      entry.target.classList.remove("pre");
      observer.unobserve(entry.target);
    }
  }
}, { rootMargin: "0px 0px -8% 0px" });

// once the rise animation ends, drop it so hover effects work again
document.addEventListener("animationend", e => {
  if (e.animationName === "rise") e.target.classList.remove("pop");
});

function setupReveals(root) {
  let i = 0;
  root.querySelectorAll(".reveal").forEach(el => {
    if (el.offsetParent === null) return;  // skip hidden items (other tab)
    el.classList.remove("pre", "pop");
    const onScreen = el.getBoundingClientRect().top < window.innerHeight * 0.92;
    if (onScreen) {
      el.style.animationDelay = (i++ * 60) + "ms";
      el.classList.add("pop");
    } else {
      el.classList.add("pre");
      observer.observe(el);
    }
  });
}

// ---------------------------------------------------------------
// 3. Tabs: click them, or press the key shown in brackets.
// ---------------------------------------------------------------
const TAB_GROUPS = [["math", "cs"], ["shelf", "calendar"]];

function selectTab(which) {
  hideBookCard();
  for (const t of TAB_GROUPS.find(group => group.includes(which))) {
    document.getElementById("tab-" + t).setAttribute("aria-selected", t === which);
    document.getElementById("panel-" + t).hidden = t !== which;
  }
  setupReveals(document.getElementById("panel-" + which));
}
for (const t of TAB_GROUPS.flat()) {
  document.getElementById("tab-" + t).addEventListener("click", () => selectTab(t));
}

// ---------------------------------------------------------------
// 4. Keyboard shortcuts + the Pump It Up secret.
//    Each keyboard key is one arrow on the pad.
//    The secret is written as arrows, like a step chart.
// ---------------------------------------------------------------
const PAD = { V: "↙", T: "↖", G: "●", Y: "↗", B: "↘" };
const SECRET = ["↙", "↖", "●", "↗", "↘", "↗", "●", "↖", "↙"];
let recent = [];

// fill the popup step chart, one <span> per arrow
const chart = document.getElementById("chart");
const stepsEl = document.getElementById("chart-steps");
stepsEl.innerHTML = SECRET.map(a => `<span>${a}</span>`).join("");
let chartOpen = false;
let closeTimer;

function openChart() {
  chartOpen = true;
  recent = [];
  chart.classList.add("open");
}
function closeChart(delay = 0) {
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => {
    chartOpen = false;
    recent = [];
    chart.classList.remove("open");
    stepsEl.querySelectorAll("span").forEach(s => s.classList.remove("on"));
  }, delay);
}

// how many steps of the chart have been hit in a row so far
function progress() {
  for (let n = Math.min(recent.length, SECRET.length); n > 0; n--) {
    if (recent.slice(-n).join("") === SECRET.slice(0, n).join("")) return n;
  }
  return 0;
}

function padStep(key) {
  recent.push(PAD[key]);
  recent = recent.slice(-SECRET.length);
  const btn = document.querySelector(`.pad [data-pad="${key}"]`);
  btn.classList.add("hit");
  setTimeout(() => btn.classList.remove("hit"), 180);

  // the chart only appears once someone presses the first step (V)
  if (!chartOpen) {
    if (PAD[key] !== SECRET[0]) { recent = []; return; }
    openChart();
    recent = [PAD[key]];
  }

  const done = progress();
  stepsEl.querySelectorAll("span").forEach((s, i) => s.classList.toggle("on", i < done));

  if (done === SECRET.length) {
    unlockFullMode();
    closeChart(150);
  } else if (done === 0) {
    // wrong step: shake and go away
    chart.classList.remove("miss");
    void chart.offsetWidth;
    chart.classList.add("miss");
    closeChart(450);
  } else {
    closeChart(4000);  // close if nobody presses anything for 4 seconds
  }
}

function unlockFullMode() {
  recent = [];
  // play the big animation (remove + re-add the class so it can replay)
  const fm = document.getElementById("fullmode");
  fm.classList.remove("play");
  document.body.classList.remove("shake-page");
  void fm.offsetWidth;
  fm.classList.add("play");
  document.body.classList.add("shake-page");
  setTimeout(() => {
    fm.classList.remove("play");
    document.body.classList.remove("shake-page");
  }, 2700);

  if (unlocked) return;
  unlocked = true;
  // the hidden links drop into the nav as the animation fades out
  setTimeout(() => {
    document.querySelectorAll(".nav-full").forEach(link => {
      link.hidden = false;
      link.classList.add("arrive");
    });
  }, 2100);
}

document.addEventListener("keydown", e => {
  // don't steal keys while typing (for example in the password box)
  if (e.target.matches("input, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toUpperCase();
  if (k in PAD) padStep(k);

  const current = location.hash.slice(1) || "home";
  if (k === "H") location.hash = "home";
  if (k === "A") location.hash = "about";
  if (k === "P") location.hash = "projects";
  if (k === "L") location.hash = "bookmarks";
  if (k === "K" && unlocked) location.hash = "kitchen";
  if (k === "R" && unlocked) location.hash = "reading";
  if (current === "projects" && k === "M") selectTab("math");
  if (current === "projects" && k === "C") selectTab("cs");
  if (current === "reading" && unlocked && k === "S") selectTab("shelf");
  if (current === "reading" && unlocked && k === "C") selectTab("calendar");
  if (e.key === "Escape") hideBookCard();
});

document.querySelectorAll(".pad button").forEach(btn => {
  btn.addEventListener("click", () => padStep(btn.dataset.pad));
});

// ---------------------------------------------------------------
// 5. Kitchen photo grid. Each dish is one tile; click it for the note.
//    Swap the colors for real photos later.
// ---------------------------------------------------------------
// Empty for now. Add one line per dish, for example:
//   { name: "Dish name", note: "A short note or recipe.", colors: ["#d9482b", "#f2a541"] },
const dishes = [
];

function buildKitchenGrid() {
  const grid = document.getElementById("kitchen-grid");
  grid.innerHTML = "";
  for (const d of dishes) {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "dish reveal";
    tile.style.background = `linear-gradient(145deg, ${d.colors[0]}, ${d.colors[1]})`;
    tile.innerHTML = `<span>${d.name}</span>`;
    tile.addEventListener("click", () => {
      document.getElementById("dish-name").textContent = d.name;
      document.getElementById("dish-note").textContent = d.note;
      document.getElementById("dish-dialog").showModal();
    });
    grid.appendChild(tile);
  }
}

// ---------------------------------------------------------------
// 6. Reading log: the shelf of years and the calendar.
//    The books themselves are in books.js.
// ---------------------------------------------------------------
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SPINE_COLORS = ["#2f7d5b", "#2456c9", "#f29a1f", "#d8342b", "#7c5cc4", "#5cc9b8", "#f5d547",
  "#ec5fa8", "#26242b", "#a9c7ee", "#9ccb3b", "#f3ead7", "#8c4a2f", "#c9b6ff"];

// Dates are handled as whole day numbers, so time zones never shift a book by a day.
const DAY = 86400000;
const toDay = text => {
  const ms = Date.parse(text + "T00:00:00Z");
  return text && !isNaN(ms) ? ms / DAY : null;
};
const fromDay = day => new Date(day * DAY);
const dayOf = (year, month, date) => Date.UTC(year, month, date) / DAY;
const now = new Date();
const today = dayOf(now.getFullYear(), now.getMonth(), now.getDate());

function prettyDate(day) {
  const d = fromDay(day);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

// a steady number from the title, so a book always gets the same look
function hash(text) {
  let h = 7;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h;
}

// black or white text, whichever reads better on the color
function inkOn(hex) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? "#1b1a1f" : "#ffffff";
}

const log = books.map(b => {
  const h = hash(b.title);
  const end = toDay(b.end);
  const color = /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : SPINE_COLORS[h % SPINE_COLORS.length];
  return {
    ...b, h, end, color,
    start: toDay(b.start) ?? end,
    last: end ?? today,             // last day of the calendar bar
    ink: inkOn(color),
  };
}).filter(b => b.start !== null && b.start <= b.last)
  .sort((a, b) => a.last - b.last || a.start - b.start);

function make(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function makeCover(b) {
  const cover = make("span", "cover");
  cover.style.setProperty("--book", b.color);
  cover.style.setProperty("--ink", b.ink);
  if (b.cover) {
    const img = make("img");
    img.src = b.cover;
    img.alt = "";
    img.addEventListener("error", () => img.remove());  // fall back to the plain cover
    cover.append(img);
  }
  cover.append(make("b", "", b.title), make("i", "", b.author || ""));
  return cover;
}

// --- the cover card ---
const bookCard = document.getElementById("book-card");

function showBookCard(b, anchor) {
  const note = make("div", "note");
  note.append(make("b", "", b.title));
  if (b.author) note.append(make("span", "", b.author));
  note.append(make("span", "", b.end === null ? "reading now" : prettyDate(b.end)));
  const stars = make("div", "stars");
  for (let i = 0; i < (b.rating || 0); i++) stars.append(make("span", "", "★"));
  note.append(stars);
  bookCard.style.setProperty("--book", b.color);
  bookCard.replaceChildren(makeCover(b), note);

  // sit beside the book, on whichever side has room
  const a = anchor.getBoundingClientRect();
  const w = bookCard.offsetWidth, h = bookCard.offsetHeight, gap = 18;
  const screenW = document.documentElement.clientWidth;
  let x = a.right + gap;
  if (x + w > screenW - 24) x = a.left - gap - w;
  x = Math.max(12, Math.min(x, screenW - w - 24));
  const y = Math.max(12, Math.min(a.top + a.height * 0.3, window.innerHeight - h - 24));
  bookCard.style.left = x + "px";
  bookCard.style.top = y + "px";
  bookCard.classList.add("open");
}
function hideBookCard() {
  document.getElementById("book-card").classList.remove("open");
}

// a button that shows the card on hover, keyboard focus or tap
function makeBookButton(b, className) {
  const btn = make("button", "book " + className);
  btn.type = "button";
  const when = b.end === null ? "reading now" : "finished " + prettyDate(b.end);
  btn.setAttribute("aria-label",
    [b.title, b.author, when, b.rating && `${b.rating} out of 5 stars`].filter(Boolean).join(", "));
  btn.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") showBookCard(b, btn); });
  btn.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") hideBookCard(); });
  btn.addEventListener("focus", () => { if (btn.matches(":focus-visible")) showBookCard(b, btn); });
  btn.addEventListener("blur", hideBookCard);
  btn.addEventListener("click", () => showBookCard(b, btn));
  return btn;
}
document.addEventListener("pointerdown", e => { if (!e.target.closest(".book")) hideBookCard(); });
window.addEventListener("scroll", hideBookCard, { passive: true });

// --- shelf of years: newest year first, books in the order they were finished ---
function buildShelves() {
  const finished = log.filter(b => b.end !== null);
  const yearOf = b => fromDay(b.end).getUTCFullYear();
  const years = [...new Set(finished.map(yearOf))].sort((a, b) => b - a);
  if (!years.length) years.push(now.getFullYear());  // no books yet: one empty shelf
  document.getElementById("panel-shelf").replaceChildren(...years.map(year => {
    const list = finished.filter(b => yearOf(b) === year);
    const section = make("section", "year reveal");
    const shelf = make("div", "shelf");
    for (const b of list) {
      const spine = makeBookButton(b, "spine");
      spine.style.setProperty("--book", b.color);
      spine.style.setProperty("--ink", b.ink);
      spine.style.width = Math.round(Math.max(15, Math.min(36, 11 + (b.pages || 240) / 24))) + "px";
      spine.style.setProperty("--tall", 0.8 + b.h % 20 / 100);
      if (b.h % 3 === 0) spine.classList.add("band");
      spine.append(make("span", "", b.title));
      shelf.append(spine);
    }

    const foot = make("div", "shelf-foot");
    const count = make("p");
    count.append(make("b", "", list.length), list.length === 1 ? " book" : " books");
    const goal = readingGoals[year];
    if (goal) count.append(make("span", "muted", ` (goal ${goal} · ${Math.round(list.length / goal * 100)}%)`));
    foot.append(count);

    const stats = [];
    const pages = list.reduce((sum, b) => sum + (b.pages || 0), 0);
    if (pages) stats.push(`${pages.toLocaleString("en")} pages`);
    if (list.length) {
      const perMonth = MONTHS.map((_, m) => list.filter(b => fromDay(b.end).getUTCMonth() === m).length);
      const most = Math.max(...perMonth);
      stats.push(`most in ${MONTHS.filter((_, m) => perMonth[m] === most).join(", ")} · ${most}`);
    }
    foot.append(make("p", "muted", stats.join("   ")));
    section.append(make("h2", "", year), shelf, foot);
    return section;
  }));
}

// --- calendar: a bar for the days of reading, ending at the cover ---
// books read at the same time get their own lane so the bars don't overlap
const laneEnds = [];
for (const b of [...log].sort((a, b) => a.start - b.start)) {
  let lane = laneEnds.findIndex(end => end < b.start);
  if (lane < 0) lane = laneEnds.length;
  laneEnds[lane] = b.last;
  b.lane = lane;
}

// open on this month, or on the latest month with a book if this one is empty
let calYear = now.getFullYear(), calMonth = now.getMonth();
if (log.length && !log.some(b => b.last >= dayOf(calYear, calMonth, 1) && b.start < dayOf(calYear, calMonth + 1, 1))) {
  const d = fromDay(log[log.length - 1].last);
  calYear = d.getUTCFullYear();
  calMonth = d.getUTCMonth();
}

function buildCalendar() {
  hideBookCard();
  document.getElementById("cal-title").textContent = `${MONTHS[calMonth]}' ${calYear}`;
  const first = dayOf(calYear, calMonth, 1);
  const next = dayOf(calYear, calMonth + 1, 1);
  const names = make("div", "cal-names");
  for (const n of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) names.append(make("span", "", n));
  const weeks = [names];

  const monday = first - (fromDay(first).getUTCDay() + 6) % 7;
  for (let w = monday; w < next; w += 7) {
    const week = make("div", "week");
    for (let day = w; day < w + 7; day++) {
      const cell = make("div", "day", String(fromDay(day).getUTCDate()).padStart(2, "0"));
      if (day < first || day >= next) cell.classList.add("out");
      if (day === today) cell.classList.add("today");
      week.append(cell);
    }

    const inWeek = log.filter(b => b.start < w + 7 && b.last >= w);
    for (const b of inWeek) {
      if (b.start === b.last) continue;
      const from = Math.max(b.start - w, 0);
      const to = b.last < w + 7 ? b.last - w + 0.5 : 7;  // stop behind the cover
      const bar = make("div", "bar");
      bar.style.setProperty("--book", b.color);
      bar.style.setProperty("--lane", b.lane);
      bar.style.left = from / 7 * 100 + "%";
      bar.style.width = (to - from) / 7 * 100 + "%";
      week.append(bar);
    }
    const sameDay = {};
    for (const b of inWeek.filter(b => b.last < w + 7)) {
      const nth = sameDay[b.last] = (sameDay[b.last] ?? -1) + 1;
      const btn = makeBookButton(b, "cal-book");
      btn.style.setProperty("--col", b.last - w);
      btn.style.setProperty("--nth", nth);
      if (b.end === null) btn.classList.add("reading-now");
      btn.append(makeCover(b));
      week.append(btn);
    }
    weeks.push(week);
  }
  document.getElementById("cal").replaceChildren(...weeks);
}

function moveMonth(step) {
  const d = new Date(Date.UTC(calYear, calMonth + step, 1));
  calYear = d.getUTCFullYear();
  calMonth = d.getUTCMonth();
  buildCalendar();
}
document.getElementById("cal-prev").addEventListener("click", () => moveMonth(-1));
document.getElementById("cal-next").addEventListener("click", () => moveMonth(1));
document.getElementById("cal-today").addEventListener("click", () => {
  calYear = now.getFullYear();
  calMonth = now.getMonth();
  buildCalendar();
});

// ---------------------------------------------------------------
// Start
// ---------------------------------------------------------------
// nothing is saved, so every reload starts in basic mode
buildKitchenGrid();
buildShelves();
buildCalendar();
showView(location.hash.slice(1));
