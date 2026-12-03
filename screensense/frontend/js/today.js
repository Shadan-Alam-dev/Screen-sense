// today.js: page 4 (Today)
//
// Everything here comes from this browser:
//   screensense-days            daily logs { "YYYY-MM-DD": { screenMin, socialMin, unlocks } }
//   screensense-challenge       the 7-day challenge started on the report page
//   screensense-last-report     the last report (baseline numbers)
// News comes from /api/news (backend). If that isn't running, the cards link to
// a Google News search instead, so no headline is ever made up.

(function () {
  const S = window.ScreenSenseStore;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  const TODAY = S.dateKey();
  const last = S.getLastReport();
  const baseline = last && last.input
    ? {
        screenMin: last.input.screenMinutes,
        unlocks: last.input.features ? last.input.features["Unlocks"] : null,
        savedOn: last.savedAt ? S.dateKey(new Date(last.savedAt)) : null,
      }
    : null;

  // the report's numbers count as today's log if the report was made today
  (function seedFromReport() {
    const logs = S.getLogs();
    if (!logs[TODAY] && baseline && baseline.savedOn === TODAY) {
      S.saveLog(TODAY, { screenMin: baseline.screenMin, unlocks: baseline.unlocks, socialMin: null, fromReport: true });
    }
  })();

  function goalMin() {
    const ch = S.getChallenge();
    if (ch && ch.goalMin) return ch.goalMin;
    if (baseline && baseline.screenMin) return Math.max(60, Math.round((baseline.screenMin - 60) / 30) * 30);
    return 240;
  }

  // ---------- title ----------

  const now = new Date();
  $("todayDate").textContent = now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
  const hour = now.getHours();
  $("greeting").textContent = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  // ---------- battery ----------
  // starts at 85, social apps drain 1% per 4 minutes, going over the goal drains
  // 1% per 10 minutes, staying under the goal recharges +15%

  function renderBattery() {
    const log = S.getLogs()[TODAY];
    const fill = $("batteryFill");
    const note = $("batteryNote");
    note.textContent = "";

    if (!log || log.screenMin === null || log.screenMin === undefined) {
      fill.style.height = "0%";
      fill.className = "battery-fill";
      $("batteryValue").textContent = "–";
      $("batteryBolt").classList.remove("is-on");
      note.textContent = "Log today's numbers to see your battery.";
      return;
    }

    const goal = goalMin();
    const social = log.socialMin || 0;
    const socialDrain = Math.min(70, Math.round(social / 4));
    const overDrain = Math.round(Math.max(0, log.screenMin - goal) / 10);
    const kept = log.screenMin <= goal;
    const value = Math.max(5, Math.min(100, 85 - socialDrain - overDrain + (kept ? 15 : 0)));

    $("batteryValue").textContent = `${value}%`;
    fill.className = "battery-fill " + (value > 60 ? "is-good" : value > 30 ? "is-mid" : "is-low");
    requestAnimationFrame(() => { fill.style.height = `${value}%`; });
    $("batteryBolt").classList.toggle("is-on", kept);

    if (log.socialMin === null || log.socialMin === undefined) {
      note.append("Add your social app time for an exact reading. ");
    } else if (socialDrain > 0) {
      note.append("Social apps drained ", el("b", "", `${socialDrain}%`), " today. ");
    }
    if (kept) {
      note.append("You're under your ", el("b", "", S.fmtTime(goal)), " goal: ", el("b", "", "+15% recharge"), ".");
    } else {
      note.append("Get back under ", el("b", "", S.fmtTime(goal)), " to recharge +15%.");
    }
  }

  // ---------- today's numbers ----------

  function delta(elId, now, before, fmt) {
    const d = $(elId);
    d.className = "num-delta";
    d.textContent = "";
    if (now === null || now === undefined || before === null || before === undefined) return;
    const diff = now - before;
    if (diff === 0) { d.textContent = "Same as your report"; return; }
    d.classList.add(diff < 0 ? "is-down" : "is-up");
    d.textContent = `${diff < 0 ? "↓" : "↑"} ${fmt(Math.abs(diff))} vs report`;
  }

  function renderNums() {
    const log = S.getLogs()[TODAY] || {};
    $("numScreen").textContent = log.screenMin != null ? S.fmtTime(log.screenMin) : "–";
    $("numSocial").textContent = log.socialMin != null ? S.fmtTime(log.socialMin) : "–";
    $("numUnlocks").textContent = log.unlocks != null ? String(log.unlocks) : "–";
    $("numsHint").textContent = log.fromReport ? "From your report" : (log.screenMin != null ? "Logged today" : "Not logged yet");
    if (baseline && baseline.savedOn !== TODAY) {
      delta("deltaScreen", log.screenMin, baseline.screenMin, S.fmtTime);
      delta("deltaUnlocks", log.unlocks, baseline.unlocks, String);
    } else {
      $("deltaScreen").textContent = "";
      $("deltaUnlocks").textContent = "";
    }
  }

  // ---------- challenge + streak ----------

  function renderChallenge() {
    const box = $("challengeBox");
    box.textContent = "";
    const ch = S.getChallenge();

    if (!ch) {
      const p = el("p", "ch-empty");
      p.append("No challenge yet. ");
      const a = el("a", "", "Take the check");
      a.href = "check.html";
      p.append(a, " and start one from your report.");
      box.appendChild(p);
      renderStreak([]);
      return;
    }

    const done = ch.doneDays || [];
    const skipped = ch.skippedDays || [];
    const dayN = S.daysBetween(ch.startedOn, TODAY) + 1;

    const top = el("div", "ch-top");
    top.append(el("span", "ch-title", ch.title));
    top.append(el("span", "ch-day", dayN > 7 ? `Done · ${done.length} of 7 kept` : `Day ${Math.max(1, dayN)} of 7`));
    box.appendChild(top);

    const days = el("div", "ch-days");
    for (let i = 0; i < 7; i++) {
      const key = S.addDays(ch.startedOn, i);
      const cell = el("span", "ch-cell", String(i + 1));
      if (done.includes(key)) cell.classList.add("is-done");
      else if (key < TODAY) cell.classList.add("is-missed");
      else if (key === TODAY) cell.classList.add("is-today");
      cell.title = S.fromKey(key).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
      days.appendChild(cell);
    }
    box.appendChild(days);

    if (dayN >= 1 && dayN <= 7) {
      const ask = el("div", "ch-ask");
      if (done.includes(TODAY)) {
        ask.append(el("span", "ch-done-msg", "Kept today. Nice work."));
        const undo = el("button", "ch-btn", "Undo");
        undo.type = "button";
        undo.addEventListener("click", () => markToday(null));
        ask.append(undo);
      } else if (skipped.includes(TODAY)) {
        ask.append(el("span", "", "Not today. Tomorrow is a fresh start."));
        const undo = el("button", "ch-btn", "Undo");
        undo.type = "button";
        undo.addEventListener("click", () => markToday(null));
        ask.append(undo);
      } else {
        ask.append(el("span", "", "Did you keep it today?"));
        const btns = el("div", "ch-btns");
        const yes = el("button", "ch-btn yes", "Yes, kept it");
        const no = el("button", "ch-btn", "Not today");
        yes.type = no.type = "button";
        yes.addEventListener("click", () => markToday(true));
        no.addEventListener("click", () => markToday(false));
        btns.append(yes, no);
        ask.append(btns);
      }
      box.appendChild(ask);
    } else if (dayN > 7) {
      const p = el("p", "ch-empty");
      p.append("Challenge finished. ");
      const a = el("a", "", "Take a new check");
      a.href = "check.html";
      p.append(a, " to see how far you've come.");
      box.appendChild(p);
    }

    renderStreak(done);
  }

  function markToday(kept) {
    const ch = S.getChallenge();
    if (!ch) return;
    ch.doneDays = (ch.doneDays || []).filter((d) => d !== TODAY);
    ch.skippedDays = (ch.skippedDays || []).filter((d) => d !== TODAY);
    if (kept === true) ch.doneDays.push(TODAY);
    if (kept === false) ch.skippedDays.push(TODAY);
    S.saveChallenge(ch);
    renderChallenge();
  }

  function renderStreak(doneDays) {
    // count back from today (or yesterday, if today isn't marked yet)
    let day = doneDays.includes(TODAY) ? TODAY : S.addDays(TODAY, -1);
    let n = 0;
    while (doneDays.includes(day)) { n++; day = S.addDays(day, -1); }
    $("streakText").textContent = `${n}-day streak`;
    $("streakPill").classList.toggle("is-on", n > 0);
  }

  // ---------- this week ----------

  function avg(list) {
    const vals = list.filter((v) => v != null);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  }

  function renderWeek() {
    const logs = S.getLogs();
    const keys = [];
    for (let i = 6; i >= 0; i--) keys.push(S.addDays(TODAY, -i));
    const vals = keys.map((k) => (logs[k] ? logs[k].screenMin : null));
    const prev = [];
    for (let i = 13; i >= 7; i--) {
      const k = S.addDays(TODAY, -i);
      prev.push(logs[k] ? logs[k].screenMin : null);
    }

    const chart = $("chart");
    chart.textContent = "";
    const logged = vals.filter((v) => v != null).length;
    $("weekEmpty").hidden = logged > 0;
    chart.hidden = logged === 0;
    $("goalKey").hidden = true;
    const summary = $("weekSummary");
    summary.textContent = "";
    if (!logged) return;

    const goal = goalMin();
    const top = Math.max(goal, ...vals.filter((v) => v != null)) * 1.15;
    const BAR_MAX = 150;

    keys.forEach((k, i) => {
      const v = vals[i];
      const col = el("div", "bar-col");
      const isToday = k === TODAY;
      col.append(el("span", "bar-val", v != null ? S.fmtTime(v) : "–"));
      const bar = el("div", "bar");
      if (v == null) {
        bar.classList.add("is-empty");
        bar.style.height = "18px";
      } else {
        if (isToday) bar.classList.add("is-today");
        else if (v > goal) bar.classList.add("is-over");
        bar.style.height = "4px";
        requestAnimationFrame(() => { bar.style.height = `${Math.max(6, (v / top) * BAR_MAX)}px`; });
      }
      col.append(bar);
      const day = el("span", "bar-day", isToday ? "Today" : S.fromKey(k).toLocaleDateString("en-IN", { weekday: "short" }));
      if (isToday) day.classList.add("is-today");
      col.append(day);
      chart.appendChild(col);
    });

    // dashed goal line across the bars (bar area starts above the day labels)
    const line = el("div", "goal-line");
    line.style.bottom = `${29 + (goal / top) * BAR_MAX}px`;
    chart.appendChild(line);
    $("goalKey").hidden = false;
    $("goalKeyText").textContent = `Your goal: under ${S.fmtTime(goal)} a day`;

    const thisAvg = avg(vals);
    const lastAvg = avg(prev);
    summary.append("Average ", el("b", "", `${S.fmtTime(thisAvg)} a day`));
    if (lastAvg != null) {
      const diff = Math.round(thisAvg - lastAvg);
      summary.append(" · ");
      if (diff === 0) summary.append("same as last week");
      else summary.append(el("span", diff < 0 ? "good" : "bad", `${S.fmtTime(Math.abs(diff))} ${diff < 0 ? "less" : "more"} than last week`));
    } else {
      summary.append(` · ${logged} of 7 days logged`);
    }
    chart.setAttribute("aria-label",
      `Screen time for the last 7 days. ${keys.map((k, i) => `${S.fromKey(k).toLocaleDateString("en-IN", { weekday: "long" })}: ${vals[i] != null ? S.fmtTime(vals[i]) : "not logged"}`).join(". ")}.`);
  }

  // ---------- reality check ----------

  const TRY = {
    sleep: "Charge your phone outside the bedroom tonight.",
    eyes: "Every 20 minutes, look 20 feet away for 20 seconds.",
    mind: "Mute one feed that leaves you stressed.",
    focus: "Put your phone on Do Not Disturb for your main task.",
  };
  const TOPIC_NAMES = { sleep: "Sleep", eyes: "Eyes", mind: "Mind", focus: "Focus" };
  const FALLBACK = [
    { topic: "sleep", q: "smartphone use sleep study" },
    { topic: "mind", q: "social media screen time mental health" },
    { topic: "eyes", q: "digital eye strain screen time" },
  ];

  function newsCard(item) {
    const card = el("article", "news-card");
    card.append(el("span", "news-topic", TOPIC_NAMES[item.topic] || "Health"));
    const a = el("a", "news-headline", item.title);
    a.href = item.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    card.append(a);
    card.append(el("span", "news-meta", item.meta));
    const tryRow = el("p", "news-try");
    tryRow.append(el("b", "", "Try today"), el("span", "", TRY[item.topic] || TRY.focus));
    card.append(tryRow);
    return card;
  }

  async function renderNews() {
    const grid = $("newsGrid");
    grid.textContent = "";
    for (let i = 0; i < 3; i++) {
      const sk = el("div", "news-card is-loading");
      sk.append(el("span", "news-topic", "Loading"), el("span", "news-headline", "Loading the latest headline"), el("span", "news-meta", "Source"));
      grid.appendChild(sk);
    }

    let items = null;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6000);
      const res = await fetch("/api/news", { signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.items) && data.items.length) {
          items = data.items.slice(0, 3).map((n) => ({
            topic: String(n.topic || "focus"),
            title: String(n.title || ""),
            url: String(n.url || "#"),
            meta: [n.source, n.published && new Date(n.published).toLocaleDateString("en-IN", { day: "numeric", month: "short" })]
              .filter(Boolean).map(String).join(" · "),
          }));
        }
      }
    } catch { /* backend not running */ }

    if (!items) {
      items = FALLBACK.map((f) => ({
        topic: f.topic,
        title: `Latest news on ${f.q.replace("smartphone use ", "phone use and ").replace("digital ", "")}`,
        url: `https://news.google.com/search?q=${encodeURIComponent(f.q)}&hl=en-IN&gl=IN&ceid=IN:en`,
        meta: "Opens Google News",
      }));
    }

    grid.textContent = "";
    items.forEach((it) => grid.appendChild(newsCard(it)));
  }

  // ---------- log sheet ----------

  const sheet = $("logSheet");
  const form = $("logForm");
  const f = {
    sh: $("logScreenH"), sm: $("logScreenM"),
    ch: $("logSocialH"), cm: $("logSocialM"),
    u: $("logUnlocks"),
  };
  let lastFocus = null;

  const val = (input) => (input.value === "" ? null : Number(input.value));
  const minutes = (h, m) => (val(h) === null && val(m) === null ? null : (val(h) || 0) * 60 + (val(m) || 0));
  const setTime = (h, m, min) => {
    h.value = min == null ? "" : Math.floor(min / 60);
    m.value = min == null ? "" : min % 60;
  };

  function openSheet() {
    lastFocus = document.activeElement;
    const log = S.getLogs()[TODAY] || {};
    setTime(f.sh, f.sm, log.screenMin);
    setTime(f.ch, f.cm, log.socialMin);
    f.u.value = log.unlocks ?? "";
    $("logError").textContent = "";
    $("logShotText").textContent = "Fill from a screenshot";
    sheet.hidden = false;
    f.sh.focus();
  }
  function closeSheet() {
    sheet.hidden = true;
    if (lastFocus) lastFocus.focus();
  }

  $("logBtn").addEventListener("click", openSheet);
  $("logClose").addEventListener("click", closeSheet);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) closeSheet(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) closeSheet(); });

  $("logShot").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const label = $("logShotText");
    label.textContent = "Reading your screenshot…";
    try {
      const r = await window.ScreenSenseOCR.read(file, (p) => {
        label.textContent = `Reading your screenshot… ${Math.round(p * 100)}%`;
      });
      if (r.screenMin !== null) setTime(f.sh, f.sm, r.screenMin);
      if (r.unlocks !== null) f.u.value = r.unlocks;
      const got = [r.screenMin !== null && "screen time", r.unlocks !== null && "unlocks"].filter(Boolean);
      label.textContent = got.length ? `Filled ${got.join(" and ")}. Add social app time.` : "Couldn't read it. Please type the numbers.";
    } catch {
      label.textContent = "Couldn't read it here. Please type the numbers.";
    }
    e.target.value = "";
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const screenMin = minutes(f.sh, f.sm);
    const socialMin = minutes(f.ch, f.cm);
    const unlocks = val(f.u);
    if (!screenMin) {
      $("logError").textContent = "Please add today's screen time.";
      f.sh.focus();
      return;
    }
    if (socialMin !== null && socialMin > screenMin) {
      $("logError").textContent = "Social app time can't be more than total screen time.";
      f.ch.focus();
      return;
    }
    S.saveLog(TODAY, { screenMin, socialMin, unlocks, fromReport: false });
    closeSheet();
    renderAll();
  });

  // ---------- go ----------

  function renderAll() {
    renderBattery();
    renderNums();
    renderChallenge();
    renderWeek();
  }
  renderAll();
  renderNews();
})();
