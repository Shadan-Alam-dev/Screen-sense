// alerts.js: page 5 (App alerts)
//
// The phone on this page is a live preview of the Android app's settings:
// tick apps, pick an interval, and the sample notification and the
// build-up timeline change to match. Choices are remembered in this browser.

(function () {
  const PREFS_KEY = "screensense-alert-prefs";
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  // example times for the preview only
  const APPS = [
    { name: "Instagram", today: 72 },
    { name: "YouTube", today: 48 },
    { name: "Facebook", today: 22 },
    { name: "Snapchat", today: 15 },
    { name: "WhatsApp", today: 35 },
  ];
  const INTERVALS = [[15, "15 min"], [30, "30 min"], [60, "1 hour"]];

  let prefs = { apps: ["Instagram", "YouTube", "Facebook"], every: 30 };
  try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(PREFS_KEY)) }; } catch { /* default */ }
  const save = () => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ } };

  const fmt = (min) => {
    const h = Math.floor(min / 60);
    const m = min % 60;
    if (!h) return `${m} min`;
    if (!m) return h === 1 ? "1 hour" : `${h} hours`;
    return `${h}h ${m}m`;
  };

  // ---------- app list ----------

  const list = $("appList");
  APPS.forEach((app) => {
    const row = el("label", "app-row");
    const cb = el("input");
    cb.type = "checkbox";
    cb.value = app.name;
    cb.checked = prefs.apps.includes(app.name);
    cb.addEventListener("change", () => {
      prefs.apps = APPS.map((a) => a.name).filter((n) => list.querySelector(`input[value="${n}"]`).checked);
      save();
      update(true);
    });
    const box = el("span", "app-box");
    box.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
    row.append(cb, box, el("span", "app-name", app.name), el("span", "app-time", `${fmt(app.today)} today`));
    list.appendChild(row);
  });

  // ---------- interval ----------

  const wrap = $("interval");
  INTERVALS.forEach(([min, label]) => {
    const opt = el("label", "int-opt");
    const r = el("input");
    r.type = "radio";
    r.name = "every";
    r.value = String(min);
    r.checked = prefs.every === min;
    r.addEventListener("change", () => { prefs.every = min; save(); update(true); });
    opt.append(r, el("span", "", label));
    wrap.appendChild(opt);
  });

  // ---------- preview + timeline ----------

  function update(pop) {
    const watched = APPS.filter((a) => prefs.apps.includes(a.name));
    const every = prefs.every;
    const first = watched[0];

    const foot = $("phFoot");
    foot.textContent = "";
    if (watched.length) {
      foot.append("Watching ", el("b", "", `${watched.length} app${watched.length === 1 ? "" : "s"}`),
        ". You'll get a nudge every ", el("b", "", fmt(every)), " while one of them is open.");
    } else {
      foot.append("Tick at least one app to get nudges.");
    }

    const notif = $("notif");
    if (first) {
      notif.hidden = false;
      $("notifTitle").textContent = `${fmt(every)} on ${first.name}`;
      $("notifText").textContent = `That's ${fmt(first.today)} today. Close it and take a 5-minute break?`;
      if (pop) {
        notif.classList.remove("is-pop");
        void notif.offsetWidth; // restart the animation
        notif.classList.add("is-pop");
      }
    } else {
      notif.hidden = true;
    }

    // timeline: 4 nudges, each one a little firmer
    const app = first ? first.name : "Instagram";
    const steps = [
      { at: every, title: "A gentle nudge", text: `"${fmt(every)} on ${app}. Wrap up soon?"` },
      { at: every * 2, title: "Your number", text: `"${fmt(every * 2)} on ${app}. That's your longest stretch today."` },
      { at: every * 3, title: "A reality check", text: "One real headline about phone overuse, with your total for today." },
      { at: every * 4, title: "Time to stop", text: `"${fmt(every * 4)} straight. Put the phone down for 5 minutes?"` },
    ];
    const tl = $("timeline");
    tl.textContent = "";
    steps.forEach((s) => {
      const li = el("li", "tl-step");
      const dot = el("span", "tl-dot");
      dot.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21h4"/></svg>';
      const card = el("div", "tl-card");
      card.append(el("span", "tl-title", s.title), el("span", "tl-text", s.text));
      li.append(dot, el("span", "tl-time", `After ${fmt(s.at)}`), card);
      tl.appendChild(li);
    });
    $("buildLead").textContent = `With a nudge every ${fmt(every)}, here's how an hour or two on ${app} plays out. Each nudge says a little more, so it's easy to stop early.`;
  }

  update(false);

  // ---------- APK button: only live once the file is uploaded ----------

  (async function checkApk() {
    const btn = $("apkBtn");
    try {
      const res = await fetch(btn.getAttribute("href"), { method: "HEAD" });
      if (res.ok) return;
    } catch { /* not there */ }
    btn.classList.add("is-disabled");
    btn.removeAttribute("href");
    btn.setAttribute("aria-disabled", "true");
    $("apkText").textContent = "Android app coming soon";
    $("apkNote").textContent = "Meanwhile, the check, report and Today page all work in your browser.";
  })();
})();
