// fix.js: "Try a fix" on the report page
//
// Sliders for the habits a person can change. Every time one moves,
// the changed answers go to the ML model (POST /api/predict), and the
// new chance of High risk shows next to today's.
// If the server is offline, the browser estimate (score.js) is used.
//
// coach.js reads the picked fix (window.SSFix) to ask the AI for a plan.

(function () {
  const report = window.SSReport;
  if (!report) return; // no report on this page yet

  const $ = (id) => document.getElementById(id);
  const today = report.features;
  const Score = window.ScreenSenseScore;

  const pct = (p) => (p > 0.99 ? ">99%" : p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);
  const hoursText = (h) => {
    const whole = Math.floor(h);
    const min = Math.round((h - whole) * 60);
    if (!whole) return `${min}m`;
    return min ? `${whole}h ${min}m` : `${whole}h`;
  };

  // ---------- the habits you can change ----------

  const SLIDERS = [
    { key: "Screen Time (hrs)", id: "screen", label: "Screen time a day", min: 0, max: 14, step: 0.5,
      show: hoursText },
    { key: "Unlocks", id: "unlocks", label: "Unlocks a day", min: 0, max: 300, step: 5,
      show: (v) => String(v) },
    { key: "Notifications", id: "notifs", label: "Notifications a day", min: 0, max: 500, step: 10,
      show: (v) => String(v) },
  ];

  // the picked values, starting from today's answers
  const picked = {};
  SLIDERS.forEach((s) => { picked[s.key] = today[s.key]; });
  picked["Dark/Bedtime Use"] = today["Dark/Bedtime Use"];

  const box = $("sliders");
  const inputs = {};

  SLIDERS.forEach((s) => {
    const max = Math.max(s.max, today[s.key]);
    const row = document.createElement("div");
    row.className = "slider";
    row.innerHTML = `
      <div class="slider-top">
        <label for="s-${s.id}">${s.label}</label>
        <output id="o-${s.id}"></output>
      </div>
      <div class="slider-track" style="--today:${(today[s.key] / max) * 100}%">
        <input type="range" id="s-${s.id}" min="${s.min}" max="${max}" step="${s.step}">
      </div>`;
    box.appendChild(row);

    const range = row.querySelector("input");
    range.value = today[s.key];
    inputs[s.key] = range;
    range.addEventListener("input", () => {
      picked[s.key] = Number(range.value);
      paint();
      rescore();
    });
  });

  // phone in bed: two buttons, Yes / No
  const bed = document.createElement("div");
  bed.className = "slider slider-switch";
  bed.innerHTML = `
    <span class="slider-label" id="bedLabel">Phone in bed at night</span>
    <div class="switch" role="group" aria-labelledby="bedLabel">
      <button type="button" data-v="1">Yes</button>
      <button type="button" data-v="0">No</button>
    </div>`;
  box.appendChild(bed);
  const bedButtons = [...bed.querySelectorAll("button")];
  bedButtons.forEach((b) => b.addEventListener("click", () => {
    picked["Dark/Bedtime Use"] = Number(b.dataset.v);
    paint();
    rescore();
  }));

  // show the picked values: numbers, filled tracks, pressed buttons
  function paint() {
    SLIDERS.forEach((s) => {
      const range = inputs[s.key];
      range.value = picked[s.key];
      range.style.setProperty("--val", `${(picked[s.key] / range.max) * 100}%`);
      const out = $(`o-${s.id}`);
      const changed = picked[s.key] !== today[s.key];
      out.textContent = changed ? `${s.show(today[s.key])} → ${s.show(picked[s.key])}` : s.show(picked[s.key]);
      out.classList.toggle("is-changed", changed);
    });
    bedButtons.forEach((b) => b.setAttribute("aria-pressed",
      String(Number(b.dataset.v) === picked["Dark/Bedtime Use"])));
  }

  // today's answers with the picked changes
  function target() {
    const t = { ...today, ...picked };
    // the survey's "average use" follows screen time, like /api/explain does
    t["Avg Daily Use (hrs)"] = Math.min(today["Avg Daily Use (hrs)"], t["Screen Time (hrs)"]);
    return t;
  }

  // ---------- live score from the ML model ----------

  const now = report.probability;
  let after = now;
  let asked = 0;   // number of the latest question, so old answers are ignored
  let wait = null;

  // the model's chance of High risk for some answers
  async function score(answers) {
    if (report.fromModel) {
      try {
        const res = await fetch("/api/predict", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ features: answers }),
        });
        if (res.ok) return (await res.json()).probability_high;
      } catch { /* offline: use the estimate below */ }
    }
    return Score.assess(answers).fallbackProbability;
  }

  // wait a moment after the slider stops, then ask the model
  function rescore() {
    clearTimeout(wait);
    wait = setTimeout(async () => {
      const mine = ++asked;
      const p = await score(target());
      if (mine !== asked) return;
      after = p;
      showScore();
    }, 120);
  }

  const LEVEL_WORD = { low: "Low risk", moderate: "Moderate risk", high: "High risk" };

  function showScore() {
    $("liveNow").textContent = pct(now);
    $("liveAfter").textContent = pct(after);
    $("markNow").style.left = `${now * 100}%`;
    $("markAfter").style.left = `${after * 100}%`;

    const level = Score.levelFor(after).id;
    const live = $("live");
    live.dataset.level = level;
    const drop = Math.round((now - after) * 100);
    $("liveLevel").textContent = !changed()
      ? "Move a slider to try a change."
      : drop > 0 ? `${LEVEL_WORD[level]} · ${drop} points lower`
        : drop < 0 ? `${LEVEL_WORD[level]} · ${-drop} points higher`
          : `${LEVEL_WORD[level]} · no change`;
  }

  function changed() {
    return Object.keys(picked).some((k) => picked[k] !== today[k]);
  }

  // ---------- quick buttons ----------

  // the same small changes the model's "what if" uses on the server
  $("bestFix").addEventListener("click", () => {
    picked["Screen Time (hrs)"] = today["Screen Time (hrs)"] > 1 ? Math.max(1, today["Screen Time (hrs)"] - 2) : today["Screen Time (hrs)"];
    picked["Unlocks"] = today["Unlocks"] >= 30 ? Math.round(today["Unlocks"] / 2 / 5) * 5 : today["Unlocks"];
    picked["Notifications"] = today["Notifications"] >= 30 ? Math.round(today["Notifications"] / 2 / 10) * 10 : today["Notifications"];
    picked["Dark/Bedtime Use"] = 0;
    paint();
    rescore();
  });

  $("resetFix").addEventListener("click", () => {
    Object.keys(picked).forEach((k) => { picked[k] = today[k]; });
    after = now;
    paint();
    showScore();
  });

  paint();
  showScore();

  // for coach.js
  window.SSFix = {
    target,
    changed,
    now: () => now,
    after: () => after,
    // the score for the sliders right now (doesn't wait for the pause)
    scoreNow: async () => {
      clearTimeout(wait);
      after = await score(target());
      showScore();
      return after;
    },
  };
})();
