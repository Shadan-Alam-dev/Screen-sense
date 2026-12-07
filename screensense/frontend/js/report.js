// report.js: page 3 (the report)
//
// Reads what check.js saved:
//   sessionStorage "screensense-input"  → the 14 model inputs + labels
//   sessionStorage "screensense-result" → the /api/predict answer, if the backend replied
// If the backend didn't reply, the risk is estimated in the browser with score.js
// and the strip says so.
//
// This file: the result and "What I found", your answers, Save as PDF and Share.
// fix.js: the "Try a fix" sliders.  coach.js: the AI coach and plan.

(function () {
  const INPUT_KEY = "screensense-input";
  const RESULT_KEY = "screensense-result";
  const LAST_KEY = "screensense-last-report";

  const $ = (id) => document.getElementById(id);
  const Score = window.ScreenSenseScore;

  // ---------- load ----------

  function readJSON(store, key) {
    try { return JSON.parse(store.getItem(key)); } catch { return null; }
  }

  let input = readJSON(sessionStorage, INPUT_KEY);
  let result = readJSON(sessionStorage, RESULT_KEY);

  // coming back later in a new tab: use the last saved report
  if (!input) {
    const last = readJSON(localStorage, LAST_KEY);
    if (last) { input = last.input; result = last.result; }
  }

  if (!input || !input.features) {
    $("emptyState").hidden = false;
    return;
  }
  $("report").hidden = false;

  const f = input.features;
  const answers = input.answers || {};
  const screenMinutes = input.screenMinutes || Math.round(f["Screen Time (hrs)"] * 60);

  // ---------- helpers ----------

  const fmtTime = (min) => {
    const h = Math.floor(min / 60);
    const m = Math.round(min % 60);
    if (!h) return `${m}m`;
    return m ? `${h}h ${m}m` : `${h}h`;
  };
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  // ---------- 1. the result Dr. Sense presents ----------

  const assessment = Score.assess(f);
  const fromModel = result && typeof result.probability_high === "number";
  const p = fromModel ? result.probability_high : assessment.fallbackProbability;
  const level = Score.levelFor(p);
  const pct = p > 0.99 ? ">99%" : p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`;

  const created = input.createdAt ? new Date(input.createdAt) : new Date();
  $("reportDate").textContent = created.toLocaleString("en-IN", {
    day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });

  document.querySelector(".risk").classList.add(`is-${level.id}`);
  $("riskLevel").textContent = level.name;
  $("riskPct").textContent = pct;

  const tag = $("sourceTag");
  if (fromModel) {
    tag.textContent = "ML model";
  } else {
    tag.textContent = "Estimate · model offline";
    $("riskConf").textContent = "Worked out in your browser, because the model server did not answer. " +
      "Under 40% is Low, 40–70% is Moderate, over 70% is High.";
    tag.classList.add("is-estimate");
    tag.title = "The prediction server didn't answer, so this was worked out in your browser with the same scoring rules.";
  }

  // "What I found": the habits and symptoms behind the result, worst
  // first, as rows like the check page: icon square, name, value.
  // Red = strong signal, orange = some signal.
  const FOUND = {
    screen: ["blue", '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/>',
      "Screen time", () => fmtTime(screenMinutes)],
    hooked: ["red", '<path d="M9 15l6-6M10 6l2-2a4 4 0 0 1 6 6l-2 2M14 18l-2 2a4 4 0 0 1-6-6l2-2"/>',
      "Feeling hooked", (v) => `${v}/10`],
    unlocks: ["green", '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
      "Unlocks a day", (v) => String(v)],
    notifs: ["red", '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
      "Notifications a day", (v) => String(v)],
    bed: ["indigo", '<path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z"/>',
      "Phone in bed at night", () => "Yes"],
    scroll: ["orange", '<path d="M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5"/>',
      "Mindless scrolling", () => answers.scroll || "Often"],
    sleep: ["teal", '<path d="M4 9h6l-6 7h6M14 4h6l-6 7h6"/>',
      "Trouble sleeping", () => "Yes"],
    stress: ["purple", '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
      "Anxious or stressed", () => "Yes"],
    head: ["orange", '<circle cx="12" cy="12" r="8"/><path d="M9 10h.01M15 10h.01M9 16c2-1.5 4-1.5 6 0"/>',
      "Headaches a week", () => answers.head || "Often"],
    eyes: ["blue", '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
      "Dry or watery eyes", () => "Yes"],
    heart: ["pink", '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z"/>',
      "Racing heart", () => "Yes"],
    prod: ["green", '<path d="M5 13l4 4 10-10"/>',
      "Productivity", (v) => `${v}/10`],
  };
  const flagsEl = $("flags");
  assessment.factors
    .filter((x) => x.points > 0 && FOUND[x.id])
    .slice(0, 5)
    .forEach((x) => {
      const [color, drawing, name, value] = FOUND[x.id];
      const li = el("li", `found-row ${x.share >= 0.6 ? "is-bad" : "is-warn"}`);
      li.innerHTML = `<span class="row-icon i-${color}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${drawing}</svg></span>`;
      li.append(el("span", "found-name", name), el("span", "found-value", value(f[x.key])));
      flagsEl.appendChild(li);
    });
  if (!flagsEl.children.length) {
    flagsEl.appendChild(el("li", "found-row is-ok", "Nothing stands out. Nice work."));
  }

  // ---------- biggest habit (for the story card and the backup plan) ----------

  const HABIT_TEXT = {
    screen: () => `${fmtTime(screenMinutes)} of screen time a day`,
    hooked: () => "Feeling hooked on your phone",
    unlocks: () => `Unlocking your phone ${f["Unlocks"]} times a day`,
    notifs: () => `${f["Notifications"]} notifications a day`,
    bed: () => "Phone in bed with the lights off",
    scroll: () => "Scrolling without a reason",
  };
  const topHabit = assessment.factors.find((x) => x.kind === "habit" && x.points > 0);
  const habitId = topHabit ? (topHabit.id === "avg" ? "screen" : topHabit.id) : null;

  // life clock numbers, used by the story card
  const days = Math.round((screenMinutes / 60) * 365 / 24);

  // shared with fix.js and coach.js
  window.SSReport = {
    features: f, probability: p, fromModel, level, screenMinutes,
    habit: habitId ? HABIT_TEXT[habitId]() : null,
  };

  // ---------- inputs table ----------

  const SHOW = [
    ["Screen Time (hrs)", "Screen time today", () => fmtTime(screenMinutes)],
    ["Avg Daily Use (hrs)", "Daily average", (v) => fmtTime(v * 60)],
    ["Unlocks", "Unlocks", (v) => `${v} a day`],
    ["Notifications", "Notifications", (v) => `${v} a day`],
    ["Age Group", "Age group", () => answers.age],
    ["Dark/Bedtime Use", "Phone in bed, lights off", () => answers.bed],
    ["Scrolling Habit", "Scrolling without a reason", () => answers.scroll],
    ["Addiction (1-10)", "How hooked", () => answers.hooked],
    ["Sleep Difficulty", "Hard to fall asleep", () => answers.sleep],
    ["Dry/Watery Eyes", "Dry or watery eyes", () => answers.eyes],
    ["Anxious/Stressed", "Anxious or stressed", () => answers.stress],
    ["Cardiovascular", "Racing heart", () => answers.heart],
    ["Headaches/Week", "Headaches a week", () => answers.head],
    ["Productivity (1-10)", "Productivity", () => answers.prod],
  ];
  const grid = $("inputsGrid");
  SHOW.forEach(([key, label, show]) => {
    const cell = el("div", "input-cell");
    const val = el("span", "input-val", show(f[key]) || "–");
    val.append(" ", el("small", "", `(${f[key]})`));
    cell.append(el("span", "input-key", label), val);
    grid.appendChild(cell);
  });

  if (f["Cardiovascular"] === 1) {
    const d = $("disclaimer");
    d.textContent = "";
    d.append(el("strong", "", "You mentioned a racing heart or chest discomfort. Please see a doctor about it. "),
      "ScreenSense gives guidance, not a medical diagnosis.");
  }

  // ---------- remember this report (for Today and later visits) ----------

  try {
    localStorage.setItem(LAST_KEY, JSON.stringify({
      input, result: fromModel ? result : null, probability: p, level: level.id, habit: habitId,
      savedAt: new Date().toISOString(),
    }));
  } catch { /* storage off */ }

  // ---------- Download PDF ----------

  $("pdfBtn").addEventListener("click", () => {
    document.querySelector(".r-answers").open = true;
    window.print();
  });

  // ---------- Share story card (1080 × 1350 image) ----------

  const LEVEL_COLOR = { low: "#5FB3A8", moderate: "#E8B04B", high: "#F29B7F" };

  function wrap(ctx, text, x, y, maxW, lineH) {
    const words = text.split(" ");
    let line = "";
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, y);
        line = w;
        y += lineH;
      } else {
        line = test;
      }
    }
    ctx.fillText(line, x, y);
    return y + lineH;
  }

  async function drawStory() {
    if (document.fonts) {
      try {
        await Promise.all([
          document.fonts.load("700 120px 'Space Grotesk'"),
          document.fonts.load("500 34px Inter"),
        ]);
      } catch { /* fall back to system fonts */ }
    }
    const c = document.createElement("canvas");
    c.width = 1080;
    c.height = 1350;
    const ctx = c.getContext("2d");
    const display = "'Space Grotesk', sans-serif";
    const body = "Inter, sans-serif";

    ctx.fillStyle = "#15181D";
    ctx.fillRect(0, 0, c.width, c.height);

    // brand
    ctx.lineWidth = 12;
    ctx.strokeStyle = "#3A3F4A";
    ctx.beginPath(); ctx.arc(110, 110, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#5FB3A8";
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(110, 110, 30, -Math.PI / 2, Math.PI * 0.15); ctx.stroke();
    ctx.fillStyle = "#F6F5F1";
    ctx.font = `700 44px ${display}`;
    ctx.fillText("ScreenSense", 165, 126);

    ctx.fillStyle = "#A7ADB8";
    ctx.font = `500 34px ${body}`;
    ctx.fillText("My phone story", 80, 250);

    ctx.fillStyle = LEVEL_COLOR[level.id];
    ctx.font = `700 120px ${display}`;
    ctx.fillText(level.name, 80, 380);

    ctx.fillStyle = "#F6F5F1";
    ctx.font = `500 46px ${display}`;
    ctx.fillText(`${fmtTime(screenMinutes)} a day = ${days} days a year`, 80, 470);

    // the year: 25 × 15 dots
    const cols = 25, size = 26, gap = 10, x0 = 80, y0 = 530;
    for (let i = 0; i < 365; i++) {
      const cx = x0 + (i % cols) * (size + gap) + size / 2;
      const cy = y0 + Math.floor(i / cols) * (size + gap) + size / 2;
      ctx.fillStyle = i < days ? "#E8603C" : "#3A3F4A";
      ctx.beginPath(); ctx.arc(cx, cy, size / 2, 0, Math.PI * 2); ctx.fill();
    }

    let y = y0 + 15 * (size + gap) + 70;
    ctx.fillStyle = "#A7ADB8";
    ctx.font = `500 30px ${body}`;
    const plan = window.SSPlan && SSPlan.firstDay();
    ctx.fillText(plan ? "Day 1 of my AI plan" : "My biggest habit", 80, y);
    ctx.fillStyle = "#F6F5F1";
    ctx.font = `600 42px ${display}`;
    wrap(ctx, plan || window.SSReport.habit || "Nothing stands out", 80, y + 60, 920, 54);

    return c.toDataURL("image/png");
  }

  const sheet = $("shareSheet");
  let lastFocus = null;

  function closeSheet() {
    sheet.hidden = true;
    if (lastFocus) lastFocus.focus();
  }

  $("shareBtn").addEventListener("click", async () => {
    lastFocus = document.activeElement;
    const url = await drawStory();
    $("storyImg").src = url;
    $("storyDownload").href = url;
    sheet.hidden = false;
    $("sheetClose").focus();

    const shareBtn = $("storyShare");
    try {
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], "screensense-story.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        shareBtn.hidden = false;
        shareBtn.onclick = () => navigator.share({ files: [file], title: "My ScreenSense story" }).catch(() => {});
      }
    } catch { /* sharing not available */ }
  });

  $("sheetClose").addEventListener("click", closeSheet);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) closeSheet(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) closeSheet(); });
})();
