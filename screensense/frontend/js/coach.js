// coach.js: the AI coach on the report page (Gemini, on the server)
//
//   1. The coach speaks first: a short summary of your result,
//      typed out word by word (POST /api/coach).
//   2. You can tap a question or ask your own (POST /api/coach).
//   3. "Build my 7-day plan with AI": the fix you picked on the
//      sliders (fix.js) goes to POST /api/plan, and the AI writes a
//      plan for those exact changes. Tap a day when it's done.
//
// If the AI is offline, the page says so and the plan comes from
// simple rules instead, so the report still works.

(function () {
  const report = window.SSReport;
  if (!report) return;

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const pct = (p) => (p > 0.99 ? ">99%" : p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);
  const reduceMotion = () => document.documentElement.getAttribute("data-motion") === "reduced";

  const features = report.features;
  const stamp = JSON.stringify(features); // which report a saved answer belongs to

  const log = $("coachLog");
  const form = $("coachForm");
  const field = $("coachInput");
  const askBtn = $("coachAsk");
  const planBtn = $("planBtn");
  const status = $("coachStatus");
  let online = false;

  // Dr. Sense, the robot: "idle", "thinking" (waiting for Gemini) or
  // "talking" (while an answer types out). report.css animates each.
  const bot = $("bot");
  let robotAnim = null; // the animated robot, once it has loaded
  const setBot = (state) => {
    if (bot) bot.dataset.state = state;
    // the animated robot moves faster while thinking or talking
    if (robotAnim) robotAnim.setSpeed(state === "thinking" ? 1.8 : state === "talking" ? 1.3 : 1);
  };

  // The animated robot: "RobotSaludando" by Gian Guatibonza on
  // LottieFiles (free, Lottie Simple License), played with lottie-web
  // (vendor/lottie_light.min.js). If either is missing, the drawn
  // robot stays.
  const lottieBox = $("botLottie");
  const robotFile = window.lottie
    ? fetch("assets/robot.json").then((res) => (res.ok ? res.json() : null)).catch(() => null)
    : Promise.resolve(null);
  robotFile.then((animation) => {
    if (!animation || !lottieBox || !bot) return;
    robotAnim = window.lottie.loadAnimation({
      container: lottieBox,
      renderer: "svg",
      loop: true,
      autoplay: !reduceMotion(),
      animationData: animation,
    });
    lottieBox.hidden = false;
    bot.classList.add("is-hidden");
  });

  // every message gets the time in its corner, like WhatsApp
  const timeNow = () => new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  new MutationObserver((changes) => {
    changes.forEach((change) => change.addedNodes.forEach((node) => {
      if (node.nodeType !== 1 || !node.classList.contains("coach-msg")) return;
      if (node.classList.contains("coach-thinking") || node.querySelector(".msg-time")) return;
      node.appendChild(el("span", "msg-time", timeNow()));
    }));
  }).observe(log, { childList: true });

  function setStatus(text, state) {
    status.lastChild.textContent = text;
    status.dataset.state = state; // "busy", "on" or "off" (colours the dot)
  }

  // the server tries Gemini up to 3 times (about 47 s at most),
  // so the page waits a little longer than that before giving up
  const WAIT_MS = 60000;
  const BUSY_TEXT = "Dr. Sense could not answer right now.";

  // a red bubble with a "Try again" button that repeats the question
  function showError(text, retry) {
    const msg = el("div", "coach-msg coach-msg-error", text + " ");
    const again = el("button", "msg-retry", "Try again");
    again.type = "button";
    again.addEventListener("click", () => { msg.remove(); retry(); });
    msg.appendChild(again);
    log.appendChild(msg);
    scrollDown();
  }

  async function postJSON(url, body, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, data };
    } catch {
      return { ok: false, data: {} };
    } finally {
      clearTimeout(timer);
    }
  }

  // a new answer: scroll once so its first line is at the top of the
  // chat, then leave the scrolling to the user while it types out
  function showStart(msg) {
    log.scrollTo({ top: Math.max(0, msg.offsetTop - 12), behavior: reduceMotion() ? "auto" : "smooth" });
  }

  function scrollDown() {
    log.scrollTo({ top: log.scrollHeight, behavior: reduceMotion() ? "auto" : "smooth" });
  }

  // ---------- messages ----------

  // Gemini sometimes adds **bold** marks; show plain text, bullets as a list
  function answerNode(text) {
    const msg = el("div", "coach-msg coach-msg-ai");
    let list = null;
    text.replace(/\*\*/g, "").split("\n").map((l) => l.trim()).filter(Boolean).forEach((line) => {
      if (/^[-*•]\s+/.test(line)) {
        if (!list) { list = el("ul", "coach-list"); msg.appendChild(list); }
        list.appendChild(el("li", "", line.replace(/^[-*•]\s+/, "")));
      } else {
        list = null;
        msg.appendChild(el("p", "", line));
      }
    });
    return msg;
  }

  // type an answer out word by word (instantly with "reduce motion")
  function typeOut(msg) {
    if (reduceMotion()) return;
    setBot("talking");
    const parts = [...msg.querySelectorAll(msg.classList.contains("plan-card") ? ".plan-text" : "p, li")];
    const words = parts.map((n) => n.textContent.split(" "));
    parts.forEach((n) => { n.textContent = ""; });
    let part = 0, word = 0;
    const timer = setInterval(() => {
      if (part >= parts.length) { clearInterval(timer); setBot("idle"); return; }
      parts[part].textContent = words[part].slice(0, ++word).join(" ");
      if (word >= words[part].length) { part++; word = 0; }
    }, 40);
  }

  function thinking(text) {
    const msg = el("div", "coach-msg coach-msg-ai coach-thinking");
    msg.append(el("span", "dots"), text);
    log.appendChild(msg);
    scrollDown();
    setBot("thinking");
    // when the waiting bubble goes, the robot stops thinking
    const remove = msg.remove.bind(msg);
    msg.remove = () => { remove(); setBot("idle"); };
    return msg;
  }

  // ---------- 1. the coach speaks first ----------

  const SUMMARY_KEY = "screensense-ai-summary";
  const SUMMARY_QUESTION = "In 2 or 3 short sentences, explain my result in plain words. " +
    "Then give the one change I should start with this week, as a single line starting with \"- \".";

  async function summarize() {
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(SUMMARY_KEY)); } catch { /* ignore */ }
    let text = saved && saved.stamp === stamp ? saved.text : null;

    if (!text) {
      const wait = thinking("Examining your report…");
      const reply = await postJSON("/api/coach", { question: SUMMARY_QUESTION, features }, WAIT_MS);
      wait.remove();
      if (!(reply.ok && reply.data.answer)) {
        showError((reply.data && reply.data.error) || BUSY_TEXT, summarize);
        return;
      }
      text = reply.data.answer;
      try { sessionStorage.setItem(SUMMARY_KEY, JSON.stringify({ stamp, text })); } catch { /* ignore */ }
    }
    const msg = answerNode(text);
    msg.classList.add("coach-summary");
    log.appendChild(msg);
    typeOut(msg);
    // the result card sits left of the chat on big screens, above it on small ones
    const where = matchMedia("(min-width: 1100px)").matches ? "on the left" : "above";
    log.appendChild(el("p", "coach-hint", `Try a fix ${where}, then tap "Make my 7-day plan".`));
  }

  // ---------- 2. questions ----------

  // again = true when "Try again" repeats it (no second user bubble)
  async function ask(question, again = false) {
    question = question.trim();
    if (!question || !online) return;
    if (!again) log.appendChild(el("div", "coach-msg coach-msg-user", question));
    const wait = thinking("Thinking…");
    field.value = "";
    askBtn.disabled = true;

    const reply = await postJSON("/api/coach", { question, features }, WAIT_MS);
    wait.remove();
    if (reply.ok && reply.data.answer) {
      const msg = answerNode(reply.data.answer);
      log.appendChild(msg);
      typeOut(msg);
      showStart(msg);
    } else {
      showError(reply.data.error || BUSY_TEXT, () => ask(question, true));
    }
    askBtn.disabled = false;
    field.focus({ preventScroll: true });
  }

  form.addEventListener("submit", (e) => { e.preventDefault(); ask(field.value); });
  document.querySelectorAll(".coach-chip:not(#planBtn)").forEach((chip) => {
    chip.addEventListener("click", () => ask(chip.textContent));
  });

  // ---------- 3. the 7-day plan ----------

  const PLAN_KEY = "screensense-ai-plan";

  // what changed on the sliders, in short words: "Unlocks 90 → 45"
  function goalText(target) {
    const parts = [];
    const hours = (h) => (h % 1 ? `${Math.floor(h)}h 30m` : `${h}h`);
    if (target["Screen Time (hrs)"] !== features["Screen Time (hrs)"]) {
      parts.push(`Screen time ${hours(features["Screen Time (hrs)"])} → ${hours(target["Screen Time (hrs)"])}`);
    }
    if (target["Unlocks"] !== features["Unlocks"]) parts.push(`Unlocks ${features["Unlocks"]} → ${target["Unlocks"]}`);
    if (target["Notifications"] !== features["Notifications"]) {
      parts.push(`Notifications ${features["Notifications"]} → ${target["Notifications"]}`);
    }
    if (target["Dark/Bedtime Use"] !== features["Dark/Bedtime Use"]) {
      parts.push(target["Dark/Bedtime Use"] ? "Phone in bed" : "Phone out of bed");
    }
    return parts;
  }

  // backup plan when the AI is offline: simple steps for the picked changes
  function rulesPlan(target) {
    const steps = [];
    if (features["Dark/Bedtime Use"] && !target["Dark/Bedtime Use"]) steps.push("Charge your phone outside the bedroom tonight.");
    if (target["Unlocks"] < features["Unlocks"]) steps.push(`Keep your phone in another room for one hour. Aim for ${target["Unlocks"]} unlocks.`);
    if (target["Notifications"] < features["Notifications"]) steps.push(`Turn off alerts from apps that aren't people. Aim for ${target["Notifications"]} a day.`);
    if (target["Screen Time (hrs)"] < features["Screen Time (hrs)"]) steps.push(`Set app limits so your screen time stays under ${target["Screen Time (hrs)"]}h.`);
    const extra = [
      "Notice when you reach for your phone most, and why.",
      "Move your 3 most-opened apps off the home screen.",
      "Screens off 30 minutes before bed.",
      "Use the 20-20-20 rule: every 20 minutes, look 20 feet away for 20 seconds.",
      "Take one phone-free walk or meal today.",
      "Look back at the week. Keep the step that helped most.",
    ];
    while (steps.length < 7) steps.push(extra[steps.length % extra.length]);
    return steps.slice(0, 7);
  }

  let plan = null; // { stamp, goal, by, days[], done[] }

  function savePlan() {
    try { localStorage.setItem(PLAN_KEY, JSON.stringify(plan)); } catch { /* storage off */ }
  }

  function showPlan(animate) {
    log.querySelectorAll(".plan-card").forEach((n) => n.remove());
    const card = el("div", "coach-msg plan-card");
    card.appendChild(el("p", "plan-card-title", "Your 7-day plan"));
    card.appendChild(el("p", "plan-goal", plan.goal));

    const list = el("ol", "plan-list");
    const progress = el("p", "plan-progress");
    const showProgress = () => {
      const n = plan.done.length;
      progress.textContent = n === 7 ? "All 7 days done. Take a new check to see your new risk."
        : n ? `${n} of 7 days done` : "Tap a day when you've done it.";
    };
    plan.days.forEach((text, i) => {
      const day = i + 1;
      const item = el("li");
      const btn = el("button", "plan-day");
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(plan.done.includes(day)));
      btn.innerHTML = '<span class="plan-check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg></span>';
      btn.append(el("span", "plan-n", `Day ${day}`), el("span", "plan-text", text));
      btn.addEventListener("click", () => {
        const done = plan.done.includes(day);
        plan.done = done ? plan.done.filter((d) => d !== day) : [...plan.done, day];
        btn.setAttribute("aria-pressed", String(!done));
        savePlan();
        showProgress();
      });
      item.appendChild(btn);
      list.appendChild(item);
    });
    card.append(list, progress);
    if (plan.by === "rules") card.appendChild(el("p", "plan-by", "Made from our rules because the AI is offline."));
    showProgress();
    log.appendChild(card);
    if (animate) typeOut(card);
    // scroll the chat so the plan's title is at the top
    log.scrollTo({ top: card.offsetTop - 16, behavior: reduceMotion() ? "auto" : "smooth" });
  }

  planBtn.addEventListener("click", async () => {
    const fix = window.SSFix;
    const target = fix.target();
    const goals = goalText(target);
    let goal = goals.length ? goals.join(" · ") : "The AI picked the changes for you";
    if (goals.length) goal += ` · Risk ${pct(fix.now())} → ${pct(await fix.scoreNow())}`;

    if (!online) {
      plan = { stamp, goal, by: "rules", days: rulesPlan(target), done: [] };
      savePlan();
      showPlan(false);
      return;
    }

    planBtn.disabled = true;
    setStatus("Writing your plan", "busy");
    if (goals.length) log.appendChild(el("div", "coach-msg coach-msg-user", `Make me a plan for: ${goals.join(", ")}`));
    const wait = thinking("Writing your 7-day plan…");
    const reply = await postJSON("/api/plan", { features, target }, WAIT_MS);
    wait.remove();
    planBtn.disabled = false;
    setStatus("Online", "on");

    if (reply.ok && reply.data.days) {
      if (!goals.length) goal += ` · Risk today ${pct(reply.data.probability_now)}`;
      plan = { stamp, goal, by: "ai", days: reply.data.days, done: [] };
    } else {
      log.appendChild(el("div", "coach-msg coach-msg-error",
        (reply.data.error || "The AI could not write the plan.") + " Here's one from our rules instead."));
      plan = { stamp, goal, by: "rules", days: rulesPlan(target), done: [] };
    }
    savePlan();
    showPlan(plan.by === "ai");
  });

  // first line of the plan, for the share card
  window.SSPlan = { firstDay: () => (plan ? plan.days[0] : null) };

  // ---------- start ----------

  async function start() {
    // let Dr. Sense finish his intro tour first (tour.js)
    await (window.SSTour || Promise.resolve());
    let ready = false;
    try { ready = (await (await fetch("/api/coach")).json()).ready; } catch { /* server offline */ }
    online = Boolean(ready);

    if (!online) {
      setStatus("Offline", "off");
      document.querySelector(".ai-input").classList.add("is-off");
      field.disabled = askBtn.disabled = true;
      log.appendChild(el("div", "coach-msg coach-msg-ai",
        "The AI coach is offline right now. You can still try fixes, and the plan will come from our rules."));
    } else {
      setStatus("Examining your report", "busy");
      await summarize();
      setStatus("Online", "on");
    }

    // a plan made earlier for this same report comes back
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(PLAN_KEY)); } catch { /* ignore */ }
    if (saved && saved.stamp === stamp) {
      plan = saved;
      showPlan(false);
      log.scrollTop = 0;
    }
  }

  start();
})();
