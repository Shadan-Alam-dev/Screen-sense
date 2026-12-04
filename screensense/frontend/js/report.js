// report.js: page 3 (the report)
//
// Reads what check.js saved:
//   sessionStorage "screensense-input"  → the 14 model inputs + labels
//   sessionStorage "screensense-result" → the /api/predict answer, if the backend replied
// If the backend didn't reply, the risk is estimated in the browser with score.js
// and the card says so.

(function () {
  const INPUT_KEY = "screensense-input";
  const RESULT_KEY = "screensense-result";
  const LAST_KEY = "screensense-last-report";
  const CHALLENGE_KEY = "screensense-challenge";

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
  const oneDecimal = (n) => (Math.round(n * 10) / 10).toString();
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  // ---------- risk ----------

  const assessment = Score.assess(f);
  const fromModel = result && typeof result.probability_high === "number";
  const p = fromModel ? result.probability_high : assessment.fallbackProbability;
  const level = Score.levelFor(p);

  const LEADS = {
    low: "Your habits look balanced. A few small tweaks will keep it that way.",
    moderate: "Some habits are starting to add up. One week of small changes can move you down a level.",
    high: "Your phone use is likely affecting how you feel. Start with the one habit below, not everything at once.",
  };

  const created = input.createdAt ? new Date(input.createdAt) : new Date();
  $("reportDate").textContent = "Report · " + created.toLocaleString("en-IN", {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
  });
  $("reportLead").textContent = LEADS[level.id];

  const riskCard = document.querySelector(".risk");
  riskCard.classList.add(`is-${level.id}`);
  $("riskLevel").textContent = level.name;
  const pct = p > 0.99 ? ">99%" : p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`;
  const pctEl = el("span", "", pct);
  $("riskConf").replaceChildren(pctEl, " chance of high risk · Low under 40%, High over 70%");

  const tag = $("sourceTag");
  if (fromModel) {
    tag.textContent = "ML model";
  } else {
    tag.textContent = "Estimate · model offline";
    tag.classList.add("is-estimate");
    tag.title = "The prediction server didn't answer, so this was worked out in your browser with the same scoring rules.";
  }

  // gauge arcs: t = 0 (left) … 1 (right) on a half circle
  const CX = 140, CY = 140, R = 110;
  const pt = (t) => {
    const a = Math.PI * t;
    return `${(CX - R * Math.cos(a)).toFixed(1)} ${(CY - R * Math.sin(a)).toFixed(1)}`;
  };
  const arc = (t0, t1) => `M${pt(t0)} A${R} ${R} 0 0 1 ${pt(t1)}`;
  const GAP = 0.012;
  $("segLow").setAttribute("d", arc(0, 0.4 - GAP));
  $("segMid").setAttribute("d", arc(0.4 + GAP, 0.7 - GAP));
  $("segHigh").setAttribute("d", arc(0.7 + GAP, 1));
  ({ low: $("segLow"), moderate: $("segMid"), high: $("segHigh") })[level.id].classList.add("is-active");
  $("gaugeImg").setAttribute("aria-label", `Risk gauge: ${level.name}, ${pct} chance of high risk`);
  // needle + number: GSAP animation (motion.js) if loaded, else CSS
  const angle = -90 + p * 180;
  window.SSMotion && SSMotion.countUp(pctEl, Math.round(p * 100), pct);
  if (!(window.SSMotion && SSMotion.needle($("needle"), angle))) {
    requestAnimationFrame(() => {
      setTimeout(() => { $("needle").style.transform = `rotate(${angle}deg)`; }, 150);
    });
  }

  // ---------- biggest habit ----------

  const HABIT_TEXT = {
    screen: () => `${fmtTime(screenMinutes)} of screen time a day`,
    avg: () => `${fmtTime(screenMinutes)} of screen time a day`,
    hooked: () => "Feeling hooked on your phone",
    unlocks: () => `Unlocking your phone ${f["Unlocks"]} times a day`,
    notifs: () => `${f["Notifications"]} notifications a day`,
    bed: () => "Phone in bed with the lights off",
    scroll: () => "Scrolling without a reason",
  };

  const topHabit = assessment.factors.find((x) => x.kind === "habit" && x.points > 0);
  const habitId = topHabit ? (topHabit.id === "avg" ? "screen" : topHabit.id) : null;
  $("habitName").textContent = habitId ? HABIT_TEXT[habitId]() : "Nothing stands out. Nice.";

  // ---------- life clock ----------

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const AGE_MID = [10, 16, 22, 33, 50]; // middle of each age group
  const days = Math.round((screenMinutes / 60) * 365 / 24);
  const yearsTo60 = 60 - (AGE_MID[f["Age Group"]] ?? 22);
  const yearsLost = (days / 365) * yearsTo60;

  const title = $("clockTitle");
  title.append("At ", el("strong", "", fmtTime(screenMinutes)), " a day, your phone takes ",
    el("span", "hl", `${days} days`), " of every year.");

  const yearEl = $("year");
  let dayIndex = 0;
  MONTHS.forEach((name, m) => {
    const row = el("div", "month");
    const dotsRow = el("div", "month-days");
    for (let d = 0; d < MONTH_LENGTHS[m]; d++) {
      const dot = el("span", "dot");
      if (dayIndex < days) dot.classList.add("is-on");
      dotsRow.appendChild(dot);
      dayIndex++;
    }
    if (dayIndex - MONTH_LENGTHS[m] < days) row.classList.add("has-on");
    row.append(el("span", "month-name", name), dotsRow);
    yearEl.appendChild(row);
  });
  yearEl.setAttribute("aria-label", `A year as dots; ${days} of 365 days are filled for time on the phone`);

  $("statDays").textContent = `${days} days`;
  $("statYearsLabel").textContent = yearsTo60 > 0 ? "From now to age 60" : "Over 10 years";
  $("statYears").textContent = `${oneDecimal(yearsTo60 > 0 ? yearsLost : (days / 365) * 10)} years`;
  $("statBack").textContent = "+15 days";
  $("statBack").classList.add("good");

  // ---------- body map ----------

  const hours = screenMinutes / 60;
  const ICONS = {
    sleep: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    stress: '<path d="M3 12h4l2-6 4 12 2-6h6"/>',
    head: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    eyes: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    heart: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>',
  };

  const AREAS = [
    {
      id: "sleep", name: "Sleep", x: 80, y: 7,
      ...(f["Sleep Difficulty"] === 1
        ? { status: "affected", text: `You find it hard to fall asleep${f["Dark/Bedtime Use"] === 1 ? ", and you use your phone in bed with the lights off" : ""}. Bright screens late at night push back the body's sleep signal.` }
        : f["Dark/Bedtime Use"] === 1
          ? { status: "mild", text: "Sleep is okay for now, but phone in bed with the lights off is the habit most linked to sleep trouble." }
          : { status: "okay", text: "No sleep trouble reported. Keep screens out of the last half hour before bed to keep it that way." }),
    },
    {
      id: "stress", name: "Stress", x: 22, y: 16,
      ...(f["Anxious/Stressed"] === 1
        ? { status: "affected", text: "You often feel anxious or stressed. Endless feeds and constant pings keep the mind switched on." }
        : f["Addiction (1-10)"] >= 7
          ? { status: "mild", text: "No stress reported, but feeling this hooked often comes before it. Watch how you feel after long scrolling." }
          : { status: "okay", text: "No anxiety or stress reported." }),
    },
    {
      id: "head", name: "Headaches", x: 50, y: 10.5,
      ...(f["Headaches/Week"] >= 4
        ? { status: "affected", text: "3 or more headaches a week. Screen glare, posture and short sleep often play a part. If they're frequent or severe, see a doctor." }
        : f["Headaches/Week"] > 0
          ? { status: "mild", text: "1–2 headaches a week. Lower brightness and take short breaks from the screen." }
          : { status: "okay", text: "No regular headaches reported." }),
    },
    {
      id: "eyes", name: "Eyes", x: 50, y: 21.5,
      ...(f["Dry/Watery Eyes"] === 1
        ? { status: "affected", text: "Dry or watery eyes are a common sign of eye strain. We blink far less while looking at a screen." }
        : hours >= 6
          ? { status: "mild", text: `No eye strain yet, but ${fmtTime(screenMinutes)} a day is a lot of close-up focus. Try the 20-20-20 rule.` }
          : { status: "okay", text: "No eye strain reported." }),
    },
    {
      id: "heart", name: "Heart", x: 57, y: 45,
      ...(f["Cardiovascular"] === 1
        ? { status: "affected", text: "A racing heart or chest discomfort should be checked by a doctor, especially if it happens at rest. Please don't wait on this one." }
        : { status: "okay", text: "No racing heart or chest discomfort reported." }),
    },
  ];
  const STATUS_TEXT = { affected: "Affected", mild: "Watch", okay: "Okay" };

  const affected = AREAS.filter((a) => a.status === "affected");
  const bodyTitle = $("bodyTitle");
  if (affected.length === 0) bodyTitle.textContent = "Your body looks okay for now";
  else if (affected.length === 1) bodyTitle.textContent = `${affected[0].name} is taking the hit`;
  else if (affected.length === 2) bodyTitle.textContent = `${affected[0].name} and ${affected[1].name.toLowerCase()} are taking the hit`;
  else bodyTitle.textContent = `${affected.length} areas are taking the hit`;

  const areasEl = $("areas");
  const spotsEl = $("hotspots");
  const tabs = {};
  const spots = {};

  function select(id) {
    AREAS.forEach((a) => {
      const on = a.id === id;
      tabs[a.id].setAttribute("aria-selected", String(on));
      tabs[a.id].tabIndex = on ? 0 : -1;
      spots[a.id].classList.toggle("is-selected", on);
    });
    const a = AREAS.find((x) => x.id === id);
    $("detailName").textContent = `${a.name} · ${STATUS_TEXT[a.status]}`;
    $("detailText").textContent = a.text;
  }

  AREAS.forEach((a, i) => {
    const tab = el("button", "area");
    tab.type = "button";
    tab.setAttribute("role", "tab");
    tab.id = `tab-${a.id}`;
    tab.setAttribute("aria-controls", "areaDetail");
    const text = el("span", "area-text");
    text.append(el("span", "area-name", a.name), el("span", "area-status", STATUS_TEXT[a.status]));
    tab.append(el("span", `area-dot s-${a.status}`), text);
    tab.addEventListener("click", () => select(a.id));
    tab.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const next = AREAS[(i + (e.key === "ArrowRight" ? 1 : AREAS.length - 1)) % AREAS.length];
      select(next.id);
      tabs[next.id].focus();
    });
    areasEl.appendChild(tab);
    tabs[a.id] = tab;

    const spot = el("button", `spot s-${a.status}`);
    spot.type = "button";
    spot.style.left = `${a.x}%`;
    spot.style.top = `${a.y}%`;
    spot.setAttribute("aria-label", `${a.name}: ${STATUS_TEXT[a.status]}`);
    spot.tabIndex = -1;
    spot.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[a.id]}</svg>`;
    spot.addEventListener("click", () => select(a.id));
    spotsEl.appendChild(spot);
    spots[a.id] = spot;
  });
  $("areaDetail").setAttribute("aria-labelledby", "detailName");
  select((affected[0] || AREAS.find((a) => a.status === "mild") || AREAS[0]).id);

  // ---------- challenge ----------

  const CHALLENGES = {
    screen: {
      title: `Under ${fmtTime(Math.max(60, Math.round((screenMinutes - 60) / 30) * 30))} of screen time a day, for 7 days.`, // same as goalMin below
      why: `Your biggest habit is ${fmtTime(screenMinutes)} a day. One hour less is a big, doable first step.`,
    },
    hooked: {
      title: "Move your 3 most-opened apps off the home screen for 7 days.",
      why: "You feel hooked. When an app takes two taps instead of one, opening it becomes a choice.",
    },
    unlocks: {
      title: "One focused hour a day with your phone in another room, for 7 days.",
      why: `You unlock your phone ${f["Unlocks"]} times a day. Distance is the simplest way to break the reflex.`,
    },
    notifs: {
      title: "Notifications from people only, for 7 days.",
      why: `${f["Notifications"]} notifications a day pull you back in. Turn off everything that isn't a real person.`,
    },
    bed: {
      title: "Phone out of bed by 11 PM, 7 nights in a row.",
      why: "Your biggest habit is using your phone in bed with the lights off. Charge it outside the bedroom.",
    },
    scroll: {
      title: "Say why before you open an app. Close it when that's done. 7 days.",
      why: "You often scroll without a reason. Naming the reason turns autopilot into a choice.",
    },
    none: {
      title: "Keep one phone-free hour every day for 7 days.",
      why: "Nothing big stands out, so this keeps your habits where they are.",
    },
  };
  const challenge = CHALLENGES[habitId || "none"];
  // daily screen-time goal used by the Today page (battery + chart line)
  const goalMin = Math.max(60, Math.round((screenMinutes - 60) / 30) * 30);
  $("challengeTitle").textContent = challenge.title;
  $("challengeWhy").textContent = challenge.why;

  $("startChallenge").addEventListener("click", () => {
    const now = new Date();
    const local = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    try {
      localStorage.setItem(CHALLENGE_KEY, JSON.stringify({
        id: habitId || "none", title: challenge.title, startedOn: local, goalMin, doneDays: [], skippedDays: [],
      }));
    } catch { /* storage off */ }
  });

  // ---------- three small fixes ----------

  const FIXES = {
    heart: ["Talk to a doctor about your heart", "A racing heart or chest discomfort should be checked, whatever the cause."],
    screen: ["Set a daily limit on your top 2 apps", `Put it about an hour below today's ${fmtTime(screenMinutes)}.`],
    hooked: ["Move tempting apps off the home screen", "Opening them should take a decision, not a reflex."],
    unlocks: ["Leave your phone in another room for one hour", `You unlock it ${f["Unlocks"]} times a day. Distance breaks the habit.`],
    notifs: ["Keep notifications for people only", "Turn off alerts from apps, shopping and games."],
    bed: ["Charge your phone outside the bedroom", "A cheap alarm clock does the morning job instead."],
    scroll: ["Name what you came for", "Before opening an app, say why. Close it when that's done."],
    sleep: ["Screens off 30 minutes before bed", "Turn on night mode after sunset too."],
    stress: ["Mute one feed that leaves you stressed", "Notice how you feel after a weekend without it."],
    head: ["Lower brightness and take short breaks", "Look away from the screen every 20 minutes."],
    eyes: ["Use the 20-20-20 rule", "Every 20 minutes, look 20 feet away for 20 seconds."],
    prod: ["Do Not Disturb for your most important task", "Protect one hour each day from the phone."],
    alerts: ["Tick your time-wasting apps in App alerts", "Get a nudge every 15 min, 30 min or 1 hour while one is open."],
  };

  const order = [];
  if (f["Cardiovascular"] === 1) order.push("heart");
  assessment.factors.forEach((x) => {
    if (x.points <= 0) return;
    const id = x.id === "avg" ? "screen" : x.id;
    if (id === habitId || order.includes(id) || !FIXES[id]) return;
    order.push(id);
  });
  ["alerts", "eyes", "prod"].forEach((id) => { if (!order.includes(id)) order.push(id); });

  const list = $("fixList");
  order.slice(0, 3).forEach((id, i) => {
    const li = el("li", "fix");
    const body = el("div", "fix-body");
    body.append(el("span", "fix-title", FIXES[id][0]), el("span", "fix-why", FIXES[id][1]));
    li.append(el("span", "fix-num", String(i + 1)), body);
    list.appendChild(li);
  });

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
    document.querySelector(".inputs").open = true;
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
    ctx.fillText("My 7-day challenge", 80, y);
    ctx.fillStyle = "#F6F5F1";
    ctx.font = `600 42px ${display}`;
    wrap(ctx, challenge.title, 80, y + 60, 920, 54);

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
