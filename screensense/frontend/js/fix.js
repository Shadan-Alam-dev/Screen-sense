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
    { key: "Screen Time (hrs)", id: "screen", label: "Screen time", min: 0, max: 14, step: 0.5,
      show: hoursText },
    { key: "Unlocks", id: "unlocks", label: "Unlocks", min: 0, max: 300, step: 5,
      show: (v) => String(v) },
    { key: "Notifications", id: "notifs", label: "Notifications", min: 0, max: 500, step: 10,
      show: (v) => String(v) },
  ];

  // the picked values, starting from today's answers
  const picked = {};
  SLIDERS.forEach((s) => { picked[s.key] = today[s.key]; });
  picked["Dark/Bedtime Use"] = today["Dark/Bedtime Use"];

  const box = $("sliders");
  const inputs = {};

  // small coloured icon squares, the same as on the check page
  const ICON = {
    screen: ["blue", '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/>'],
    unlocks: ["green", '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>'],
    notifs: ["red", '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>'],
    bed: ["indigo", '<path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z"/>'],
  };
  const icon = (id) => `<span class="mini-icon i-${ICON[id][0]}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ICON[id][1]}</svg></span>`;

  SLIDERS.forEach((s) => {
    const max = Math.max(s.max, today[s.key]);
    const row = document.createElement("div");
    row.className = "slider";
    row.innerHTML = `
      <div class="slider-top">
        ${icon(s.id)}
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

  // phone in bed: an iOS-style on/off switch
  const bed = document.createElement("div");
  bed.className = "slider slider-switch";
  bed.innerHTML = `
    ${icon("bed")}
    <span class="slider-label" id="bedLabel">Phone in bed at night</span>
    <button type="button" class="ios-switch" role="switch" aria-labelledby="bedLabel"><span></span></button>`;
  box.appendChild(bed);
  const bedSwitch = bed.querySelector(".ios-switch");
  bedSwitch.addEventListener("click", () => {
    picked["Dark/Bedtime Use"] = picked["Dark/Bedtime Use"] ? 0 : 1;
    paint();
    rescore();
  });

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
    bedSwitch.setAttribute("aria-checked", String(picked["Dark/Bedtime Use"] === 1));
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

  // ---------- the dial ----------
  // 41 small ticks from 0% (left) to 100% (right). Each tick's colour
  // comes from the colour stops below, so it fades green → yellow →
  // orange → red. Ticks up to the needle light up.

  const STOPS = [[0, [52, 199, 89]], [0.4, [255, 204, 0]], [0.7, [255, 149, 0]], [0.85, [255, 59, 48]], [1, [215, 38, 45]]];
  function colourAt(p) {
    for (let i = 1; i < STOPS.length; i++) {
      const [p1, c1] = STOPS[i - 1];
      const [p2, c2] = STOPS[i];
      if (p <= p2) {
        const t = (p - p1) / (p2 - p1);
        const mix = c1.map((v, k) => Math.round(v + (c2[k] - v) * t));
        return `rgb(${mix.join(",")})`;
      }
    }
    return "rgb(215,38,45)";
  }

  // a point on the dial: p from 0 to 1, r = distance from the centre
  const CX = 110, CY = 112;
  const pointAt = (p, r) => {
    const angle = Math.PI * (1 - p);
    return [CX + r * Math.cos(angle), CY - r * Math.sin(angle)];
  };

  const svgNS = "http://www.w3.org/2000/svg";
  const tickBox = $("dialTicks");
  const ticks = [];
  for (let i = 0; i <= 40; i++) {
    const p = i / 40;
    const big = p === 0.4 || p === 0.7;        // the Low/Moderate/High borders
    const [x1, y1] = pointAt(p, big ? 76 : 84);
    const [x2, y2] = pointAt(p, 100);
    const tick = document.createElementNS(svgNS, "line");
    tick.setAttribute("x1", x1.toFixed(1)); tick.setAttribute("y1", y1.toFixed(1));
    tick.setAttribute("x2", x2.toFixed(1)); tick.setAttribute("y2", y2.toFixed(1));
    tick.setAttribute("class", big ? "dial-tick is-big" : "dial-tick");
    tick.style.stroke = colourAt(p);
    tickBox.appendChild(tick);
    ticks.push({ p, tick });
  }
  // the border numbers inside the dial
  [[0.4, "40"], [0.7, "70"]].forEach(([p, text]) => {
    const [x, y] = pointAt(p, 64);
    const label = document.createElementNS(svgNS, "text");
    label.setAttribute("x", x.toFixed(1)); label.setAttribute("y", (y + 4).toFixed(1));
    label.setAttribute("class", "dial-num");
    label.textContent = text;
    tickBox.parentNode.insertBefore(label, tickBox);
  });

  // the needle points at a chance from 0 (left) to 1 (right);
  // the small triangle on top stays at today's risk
  const turn = (p) => `rotate(${(p - 0.5) * 180}deg)`;
  $("dialToday").style.transform = turn(now);

  function lightTicks(p) {
    ticks.forEach((t) => t.tick.classList.toggle("is-on", t.p <= p + 0.001));
  }

  function showScore() {
    $("liveAfter").textContent = pct(after);
    $("dialNeedle").style.transform = turn(after);
    lightTicks(after);

    const level = Score.levelFor(after).id;
    const live = $("live");
    live.dataset.level = level;
    live.dataset.idle = String(!changed());
    const drop = Math.round((now - after) * 100);
    const points = (n) => `${n} ${n === 1 ? "point" : "points"}`;
    const sameLevel = level === Score.levelFor(now).id;
    const levelText = `${sameLevel ? "still" : "now"} ${LEVEL_WORD[level]}`;
    $("liveLevel").textContent = !changed()
      ? "Move a slider below to see how your risk changes."
      : drop > 0 ? `${points(drop)} lower, ${levelText}`
        : drop < 0 ? `${points(-drop)} higher, ${levelText}`
          : `no change, ${levelText}`;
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
