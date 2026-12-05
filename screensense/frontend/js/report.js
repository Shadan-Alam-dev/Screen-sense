// report.js: page 3 (the report)
//
// Reads what check.js saved:
//   sessionStorage "screensense-input"  → the 14 model inputs + labels
//   sessionStorage "screensense-result" → the /api/predict answer, if the backend replied
// If the backend didn't reply, the risk is estimated in the browser with score.js
// and the strip says so.
//
// This file: the alert strip, your answers, Save as PDF and Share.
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

  // ---------- 1. the alert strip ----------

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
  $("riskPct").textContent = `· ${pct}`;
  $("riskConf").textContent = "chance of high risk";

  const tag = $("sourceTag");
  if (fromModel) {
    tag.textContent = "ML model";
  } else {
    tag.textContent = "Estimate · model offline";
    tag.classList.add("is-estimate");
    tag.title = "The prediction server didn't answer, so this was worked out in your browser with the same scoring rules.";
  }

  // the habits and symptoms behind the result, worst first.
  // Red = strong signal, amber = some signal.
  const FLAG_TEXT = {
    screen: () => `Screen time ${fmtTime(screenMinutes)}`,
    hooked: (v) => `Feeling hooked ${v}/10`,
    unlocks: (v) => `${v} unlocks a day`,
    notifs: (v) => `${v} notifications a day`,
    bed: () => "Phone in bed at night",
    scroll: () => `Scrolling: ${answers.scroll || "often"}`,
    sleep: () => "Trouble sleeping",
    stress: () => "Anxious or stressed",
    head: () => `Headaches: ${answers.head || "often"}`,
    eyes: () => "Dry or watery eyes",
    heart: () => "Racing heart",
    prod: (v) => `Productivity ${v}/10`,
  };
  const flagsEl = $("flags");
  assessment.factors
    .filter((x) => x.points > 0 && FLAG_TEXT[x.id])
    .slice(0, 5)
    .forEach((x) => {
      const li = el("li", `flag ${x.share >= 0.6 ? "is-bad" : "is-warn"}`);
      li.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
      li.append(FLAG_TEXT[x.id](f[x.key]));
      flagsEl.appendChild(li);
    });
  if (!flagsEl.children.length) {
    flagsEl.appendChild(el("li", "flag is-ok", "Nothing stands out. Nice."));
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
