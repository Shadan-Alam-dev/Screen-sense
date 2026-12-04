// coach.js: the two AI parts of the report page
//
//   1. "Why this result"  → POST /api/explain asks the ML model how much
//      each small habit change would lower the chance of High risk
//   2. "Ask ScreenSense"  → POST /api/coach sends a question, the user's
//      14 inputs and result to the Gemini-powered coach on the server
//
// Each card stays hidden if its part of the backend isn't available,
// so the report still works on its own.

(function () {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const readJSON = (store, key) => {
    try { return JSON.parse(store.getItem(key)); } catch { return null; }
  };
  const pct = (p) => (p > 0.99 ? ">99%" : p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);

  // same source as report.js: this check, or the last saved report
  let input = readJSON(sessionStorage, "screensense-input");
  if (!input) input = (readJSON(localStorage, "screensense-last-report") || {}).input;
  if (!input || !input.features) return;
  const features = input.features;

  const row = $("aiRow");
  const whatifCard = $("whatifCard");
  const coachCard = $("coachCard");

  // one card visible → let it use the full width
  function layout() {
    const shown = [whatifCard, coachCard].filter((c) => !c.hidden).length;
    row.hidden = shown === 0;
    row.classList.toggle("ai-row-single", shown === 1);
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
    } finally {
      clearTimeout(timer);
    }
  }

  // ---------- 1. why this result ----------

  async function showWhatIf() {
    let reply;
    try {
      reply = await postJSON("/api/explain", { features }, 8000);
    } catch { return; }
    if (!reply.ok || !reply.data.changes || !reply.data.changes.length) return;

    const { probability_now: now, changes, all_together: together } = reply.data;
    $("whatifNow").textContent = pct(now);

    const list = $("whatifList");
    list.textContent = "";
    // keep only changes that lower the chance by at least 1 point
    const helpful = changes.filter((c) => now - c.probability_after >= 0.01);
    if (!helpful.length) {
      list.appendChild(el("li", "whatif-empty",
        "No single change lowers it much on its own. The habits work together."));
    }
    helpful.slice(0, 4).forEach((c) => {
      const item = el("li", "whatif-item");
      const head = el("div", "whatif-head");
      head.append(el("span", "whatif-change", c.change),
                  el("span", "whatif-nums", `${pct(now)} → ${pct(c.probability_after)}`));

      // bar: light part = today, teal part = after the change
      const bar = el("div", "whatif-bar");
      const before = el("span", "whatif-before");
      const after = el("span", "whatif-after");
      before.style.width = `${Math.max(2, now * 100)}%`;
      after.style.width = `${Math.max(2, c.probability_after * 100)}%`;
      bar.append(before, after);

      item.append(head, bar);
      list.appendChild(item);
    });

    $("whatifAll").textContent = together < now - 0.05
      ? `All of these together: ${pct(together)} chance of high risk.`
      : "Your symptoms keep the risk high even with these changes. Talking to a doctor can help.";

    whatifCard.hidden = false;
    layout();
    window.SSMotion && SSMotion.bars(list);
  }

  // ---------- 2. ask ScreenSense ----------

  const log = $("coachLog");
  const form = $("coachForm");
  const field = $("coachInput");
  const askBtn = $("coachAsk");

  // Gemini sometimes adds **bold** marks; show plain text, bullets as a list
  function answerNode(text) {
    const box = el("div", "coach-msg coach-msg-ai");
    let list = null;
    text.replace(/\*\*/g, "").split("\n").map((l) => l.trim()).filter(Boolean).forEach((line) => {
      if (/^[-*•]\s+/.test(line)) {
        if (!list) { list = el("ul", "coach-list"); box.appendChild(list); }
        list.appendChild(el("li", "", line.replace(/^[-*•]\s+/, "")));
      } else {
        list = null;
        box.appendChild(el("p", "", line));
      }
    });
    return box;
  }

  async function ask(question) {
    question = question.trim();
    if (!question) return;
    log.appendChild(el("div", "coach-msg coach-msg-user", question));
    const thinking = el("div", "coach-msg coach-msg-ai coach-thinking", "Thinking…");
    log.appendChild(thinking);
    log.scrollTop = log.scrollHeight;
    field.value = "";
    askBtn.disabled = true;

    let reply = null;
    try {
      reply = await postJSON("/api/coach", { question, features }, 25000);
    } catch { /* network error or timeout */ }
    thinking.remove();

    if (reply && reply.ok && reply.data.answer) {
      const answer = answerNode(reply.data.answer);
      log.appendChild(answer);
      window.SSMotion && SSMotion.reply(answer);
    } else {
      const msg = (reply && reply.data && reply.data.error) || "The coach could not answer right now. Try again.";
      log.appendChild(el("div", "coach-msg coach-msg-error", msg));
    }
    askBtn.disabled = false;
    log.scrollTop = log.scrollHeight;
    field.focus();
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    ask(field.value);
  });
  document.querySelectorAll(".coach-chip").forEach((chip) => {
    chip.addEventListener("click", () => ask(chip.dataset.q || chip.textContent));
  });

  async function showCoach() {
    try {
      const res = await fetch("/api/coach");
      const data = await res.json();
      if (!data.ready) return;
    } catch { return; }
    coachCard.hidden = false;
    layout();
  }

  showWhatIf();
  showCoach();
})();
