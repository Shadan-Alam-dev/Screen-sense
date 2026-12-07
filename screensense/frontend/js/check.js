// check.js: page 2 (the 30-second check)
//
// 1. builds the 10 one-tap questions
// 2. reads a screenshot with ScreenSenseOCR and fills the 4 number boxes
// 3. keeps progress in the header and saves a draft in localStorage
// 4. on submit: builds the 14 model inputs, sends them to /api/predict,
//    saves everything in sessionStorage and opens report.html
// 5. the summary on the right: a line for every answer, risky ones
//    in red with "!"
//
// The page looks like iOS Settings: each item is a row with a coloured
// icon square, and answers are segmented controls (css/check.css).

(function () {
  const API_URL = "/api/predict";
  const DRAFT_KEY = "screensense-draft";
  const INPUT_KEY = "screensense-input";
  const RESULT_KEY = "screensense-result";

  // Each answer maps to the number the model was trained on.
  // `feature` is the exact column name the model expects.
  // `short` is the name on the receipt; `risky` lists the answers
  // (by position) that get a "!" on the receipt.
  const QUESTIONS = [
    { id: "age", feature: "Age Group", text: "Your age group", short: "Age group", risky: [],
      options: [["Under 13", 0], ["13–18", 1], ["19–25", 2], ["26–40", 3], ["41–60", 4]] },
    { id: "bed", feature: "Dark/Bedtime Use", text: "Do you use your phone in bed with the lights off?",
      short: "Phone in bed", risky: [1],
      options: [["No", 0], ["Yes", 1]] },
    { id: "scroll", feature: "Scrolling Habit", text: "How often do you scroll without a reason?",
      short: "Mindless scrolling", risky: [2, 3],
      options: [["Rarely", 0], ["Sometimes", 1], ["Often", 2], ["Very often", 3]] },
    { id: "hooked", feature: "Addiction (1-10)", text: "How hooked on your phone do you feel?",
      short: "Feeling hooked", risky: [3, 4],
      options: [["Not at all", 1], ["A little", 3], ["Somewhat", 5], ["Quite", 7], ["Very", 9]] },
    { id: "sleep", feature: "Sleep Difficulty", text: "Do you find it hard to fall asleep?",
      short: "Trouble sleeping", risky: [1],
      options: [["No", 0], ["Yes", 1]] },
    { id: "eyes", feature: "Dry/Watery Eyes", text: "Do your eyes feel dry or watery?",
      short: "Dry eyes", risky: [1],
      options: [["No", 0], ["Yes", 1]] },
    { id: "stress", feature: "Anxious/Stressed", text: "Do you often feel anxious or stressed?",
      short: "Stress", risky: [1],
      options: [["No", 0], ["Yes", 1]] },
    { id: "heart", feature: "Cardiovascular", text: "Do you notice a racing heart or chest discomfort?",
      short: "Racing heart", risky: [1],
      options: [["No", 0], ["Yes", 1]] },
    { id: "head", feature: "Headaches/Week", text: "Headaches in a usual week",
      short: "Headaches a week", risky: [2, 3],
      options: [["None", 0], ["1–2", 2], ["3–4", 4], ["5 or more", 6]] },
    { id: "prod", feature: "Productivity (1-10)", text: "How productive are your days?",
      short: "Productivity", risky: [0],
      options: [["Low", 2], ["Okay", 5], ["Good", 7], ["Great", 9]] },
  ];

  // icon square for each row: [colour, svg drawing] (24 × 24, white lines)
  const ICONS = {
    screen: ["blue", '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/>'],
    avg: ["indigo", '<path d="M5 20V11M12 20V5M19 20v-7"/>'],
    unlocks: ["green", '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>'],
    notifs: ["red", '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>'],
    age: ["gray", '<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/>'],
    bed: ["indigo", '<path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z"/>'],
    scroll: ["orange", '<path d="M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5"/>'],
    hooked: ["red", '<path d="M9 15l6-6M10 6l2-2a4 4 0 0 1 6 6l-2 2M14 18l-2 2a4 4 0 0 1-6-6l2-2"/>'],
    sleep: ["teal", '<path d="M4 9h6l-6 7h6M14 4h6l-6 7h6"/>'],
    eyes: ["blue", '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'],
    stress: ["purple", '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'],
    heart: ["pink", '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z"/>'],
    head: ["orange", '<circle cx="12" cy="12" r="8"/><path d="M9 10h.01M15 10h.01M9 16c2-1.5 4-1.5 6 0"/>'],
    prod: ["green", '<path d="M5 13l4 4 10-10"/>'],
  };
  function iconNode(key, cls = "row-icon") {
    const [color, drawing] = ICONS[key];
    const span = document.createElement("span");
    span.className = `${cls} i-${color}`;
    span.setAttribute("aria-hidden", "true");
    span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${drawing}</svg>`;
    return span;
  }

  const $ = (id) => document.getElementById(id);
  const form = $("checkForm");
  const qWrap = $("questions");

  const inputs = {
    screenH: $("screenH"), screenM: $("screenM"),
    avgH: $("avgH"), avgM: $("avgM"),
    unlocks: $("unlocks"), notifs: $("notifs"),
  };

  // ---------- draft (so a refresh doesn't lose anything) ----------

  function loadDraft() {
    try { return JSON.parse(localStorage.getItem(DRAFT_KEY)) || {}; }
    catch { return {}; }
  }
  function saveDraft() {
    const draft = { answers: {}, numbers: {} };
    QUESTIONS.forEach((q) => {
      const picked = form.querySelector(`input[name="${q.id}"]:checked`);
      if (picked) draft.answers[q.id] = picked.value;
    });
    Object.entries(inputs).forEach(([k, el]) => { if (el.value !== "") draft.numbers[k] = el.value; });
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* storage off */ }
  }

  // ---------- 1. build questions ----------

  // each question is one row: icon, the question, then a segmented
  // control (a row of joined buttons, one per answer). Questions with
  // more than 2 answers put the control on its own line below.
  QUESTIONS.forEach((q) => {
    const row = document.createElement("div");
    row.className = q.options.length > 2 ? "row q q-wide" : "row q";
    row.id = `q-${q.id}`;
    row.setAttribute("role", "radiogroup");
    row.setAttribute("aria-labelledby", `q-${q.id}-label`);

    const label = document.createElement("span");
    label.className = "q-label";
    label.id = `q-${q.id}-label`;
    label.textContent = q.text;

    const seg = document.createElement("div");
    seg.className = "seg";
    q.options.forEach(([text], j) => {
      const option = document.createElement("label");
      option.className = "seg-opt";
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = q.id;
      radio.value = String(j);
      const span = document.createElement("span");
      span.textContent = text;
      option.append(radio, span);
      seg.appendChild(option);
    });

    row.append(iconNode(q.id), label, seg);
    qWrap.appendChild(row);
  });

  // restore draft
  const draft = loadDraft();
  Object.entries(draft.answers || {}).forEach(([id, val]) => {
    const r = form.querySelector(`input[name="${id}"][value="${val}"]`);
    if (r) r.checked = true;
  });
  Object.entries(draft.numbers || {}).forEach(([k, v]) => { if (inputs[k]) inputs[k].value = v; });

  // ---------- 2. how the answers feel ----------
  // A white "thumb" slides under the picked answer, like on an iPhone.
  // An answered question's icon pops and gets a small tick, phones give
  // a tiny buzz, and the list moves on to the next unanswered question.

  QUESTIONS.forEach((q) => {
    const thumb = document.createElement("span");
    thumb.className = "seg-thumb";
    thumb.setAttribute("aria-hidden", "true");
    $(`q-${q.id}`).querySelector(".seg").prepend(thumb);
  });

  // move a question's thumb under its picked answer
  function placeThumb(seg) {
    const thumb = seg.querySelector(".seg-thumb");
    const picked = seg.querySelector("input:checked");
    if (!picked) { thumb.classList.remove("is-on"); return; }
    const box = picked.parentNode;            // the picked answer's label
    const firstTime = !thumb.classList.contains("is-on");
    if (firstTime) thumb.style.transition = "none";   // appear, don't slide
    thumb.style.width = `${box.offsetWidth}px`;
    thumb.style.height = `${box.offsetHeight}px`;
    thumb.style.transform = `translate(${box.offsetLeft}px, ${box.offsetTop}px)`;
    thumb.classList.add("is-on");
    if (firstTime) { void thumb.offsetWidth; thumb.style.transition = ""; }
  }

  // every question: thumb in place, tick on the icon if answered
  function showAnswers() {
    QUESTIONS.forEach((q) => {
      const row = $(`q-${q.id}`);
      row.classList.toggle("is-answered", !!row.querySelector("input:checked"));
      placeThumb(row.querySelector(".seg"));
    });
  }

  // sizes change when fonts load or the window is resized
  new ResizeObserver(showAnswers).observe(qWrap);

  qWrap.addEventListener("change", (e) => {
    const row = e.target.closest(".q");
    if (!row) return;
    const wasAnswered = row.classList.contains("is-answered");
    showAnswers();

    row.classList.remove("is-pop");
    void row.offsetWidth;                     // restart the pop animation
    row.classList.add("is-pop");
    if (navigator.vibrate) navigator.vibrate(8);   // Android only

    // first answer to this question: bring the next open one into view
    if (!wasAnswered) {
      const next = [...qWrap.querySelectorAll(".q:not(.is-answered)")]
        .find((r) => r.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_PRECEDING);
      const calm = document.documentElement.dataset.motion === "reduced";
      if (next) setTimeout(() => next.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" }), 220);
    }
  });

  // ---------- 3. progress ----------

  const num = (el) => (el.value === "" ? null : Number(el.value));

  function minutesFrom(hEl, mEl) {
    const h = num(hEl);
    const m = num(mEl);
    if (h === null && m === null) return null;
    return (h || 0) * 60 + (m || 0);
  }

  function numbersState() {
    const screen = minutesFrom(inputs.screenH, inputs.screenM);
    const unlocks = num(inputs.unlocks);
    const notifs = num(inputs.notifs);
    const missing = [];
    if (!screen) missing.push("screen time");
    if (unlocks === null) missing.push("unlocks");
    if (notifs === null) missing.push("notifications");
    return { screen, unlocks, notifs, missing };
  }

  function answeredCount() {
    return QUESTIONS.filter((q) => form.querySelector(`input[name="${q.id}"]:checked`)).length;
  }

  function updateProgress() {
    const answered = answeredCount();
    const nums = numbersState();
    const numbersDone = nums.missing.length === 0;

    QUESTIONS.forEach((q) => {
      const fs = $(`q-${q.id}`);
      const done = !!form.querySelector(`input[name="${q.id}"]:checked`);
      fs.classList.toggle("is-answered", done);
      if (done) fs.classList.remove("is-missing");
    });

    // the top bar says which step you're on
    $("progressLabel").textContent = !numbersDone ? "Step 1 of 2 · Your screen time"
      : answered < QUESTIONS.length ? `Step 2 of 2 · ${answered} of ${QUESTIONS.length} answered`
        : "All done · get your report";

    showAnswers();

    // "Start over" (top bar) shows whenever anything is filled in
    const anythingFilled = answered > 0 || Object.values(inputs).some((el) => el.value !== "");
    $("startOver").hidden = !anythingFilled;

    // the 3 required numbers count as one step, the 10 questions as the rest
    const pct = Math.round(((answered + (numbersDone ? 1 : 0)) / (QUESTIONS.length + 1)) * 100);
    $("progressFill").style.width = `${pct}%`;
    $("progressBar").setAttribute("aria-valuenow", String(pct));

    const note = $("submitNote");
    note.classList.remove("is-error");
    const left = QUESTIONS.length - answered;
    if (left === 0 && numbersDone) {
      note.textContent = "All set. Your report is one tap away.";
      note.classList.add("is-ready");
    } else {
      note.classList.remove("is-ready");
      const parts = [];
      if (left) parts.push(`${left} question${left === 1 ? "" : "s"}`);
      if (!numbersDone) parts.push(nums.missing.join(", "));
      note.textContent = `Still to fill: ${parts.join(" · ")}`;
    }

    printReceipt();
  }

  form.addEventListener("change", () => { updateProgress(); saveDraft(); });
  form.addEventListener("input", (e) => {
    const field = e.target.closest(".field");
    if (field) {
      field.classList.remove("is-auto", "is-invalid");
      const tag = field.querySelector(".field-tag");
      if (tag) tag.hidden = true;
      const left = numbersState().missing;
      $("numbersError").textContent = left.length && $("numbersError").textContent
        ? `Please add your ${left.join(", ")}.`
        : "";
    }
    updateProgress();
    saveDraft();
  });

  // ---------- 2. screenshot → numbers ----------

  const drop = $("dropZone");
  const fileInput = $("shotInput");
  const dropLabel = $("dropLabel");
  const preview = $("shotPreview");
  const statusEl = $("ocrStatus");
  const barWrap = $("ocrBarWrap");
  const bar = $("ocrBar");
  let previewUrl = null;

  function setStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.classList.toggle("is-ok", kind === "ok");
    statusEl.classList.toggle("is-warn", kind === "warn");
  }

  function markAuto(fieldName) {
    const field = form.querySelector(`.field[data-field="${fieldName}"]`);
    if (!field) return;
    field.classList.add("is-auto");
    field.classList.remove("is-invalid");
    field.querySelector(".field-tag").hidden = false;
  }

  function fillTime(hEl, mEl, minutes) {
    hEl.value = Math.floor(minutes / 60);
    mEl.value = minutes % 60;
  }

  async function handleFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      dropLabel.hidden = false;
      preview.hidden = true;
      setStatus("", null);
      $("numbersError").textContent = "That file isn't an image. Try a PNG or JPG screenshot.";
      return;
    }
    $("numbersError").textContent = "";

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    $("shotImg").src = previewUrl;

    dropLabel.hidden = true;
    preview.hidden = false;
    barWrap.hidden = false;
    bar.style.width = "4%";
    setStatus("Reading your screenshot…", null);

    try {
      const r = await window.ScreenSenseOCR.read(file, (p) => {
        bar.style.width = `${Math.max(4, Math.round(p * 100))}%`;
      });
      barWrap.hidden = true;

      if (r.screenMin !== null) { fillTime(inputs.screenH, inputs.screenM, r.screenMin); markAuto("screen"); }
      if (r.avgMin !== null) { fillTime(inputs.avgH, inputs.avgM, r.avgMin); markAuto("avg"); }
      if (r.unlocks !== null) { inputs.unlocks.value = r.unlocks; markAuto("unlocks"); }
      if (r.notifs !== null) { inputs.notifs.value = r.notifs; markAuto("notifs"); }

      if (r.found === 0) {
        setStatus("Couldn't find the numbers. Please type them below.", "warn");
      } else if (r.found === 4) {
        setStatus("Found all 4 numbers. Give them a quick check.", "ok");
      } else {
        setStatus(`Found ${r.found} of 4 numbers. Type the rest below.`, "ok");
      }
    } catch (err) {
      barWrap.hidden = true;
      setStatus("Couldn't read this screenshot here. Please type the numbers below.", "warn");
    }

    updateProgress();
    saveDraft();
  }

  fileInput.addEventListener("change", () => handleFile(fileInput.files[0]));

  ["dragenter", "dragover"].forEach((type) =>
    drop.addEventListener(type, (e) => { e.preventDefault(); drop.classList.add("is-over"); })
  );
  ["dragleave", "drop"].forEach((type) =>
    drop.addEventListener(type, (e) => { e.preventDefault(); drop.classList.remove("is-over"); })
  );
  drop.addEventListener("drop", (e) => {
    const file = e.dataTransfer && e.dataTransfer.files[0];
    if (file) handleFile(file);
  });

  $("removeShot").addEventListener("click", () => {
    fileInput.value = "";
    preview.hidden = true;
    dropLabel.hidden = false;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    fileInput.click();
  });

  // ---------- start over ----------
  // clears every answer, the screenshot and the saved draft

  function startOver() {
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* storage off */ }
    form.reset();

    form.querySelectorAll(".field").forEach((field) => {
      field.classList.remove("is-auto", "is-invalid");
      const tag = field.querySelector(".field-tag");
      if (tag) tag.hidden = true;
    });
    form.querySelectorAll(".is-missing").forEach((n) => n.classList.remove("is-missing"));
    $("numbersError").textContent = "";

    fileInput.value = "";
    preview.hidden = true;
    dropLabel.hidden = false;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    setStatus("", null);

    updateProgress();
    qWrap.scrollTo({ top: 0 });
    window.scrollTo({ top: 0, behavior: "smooth" });
    inputs.screenH.focus({ preventScroll: true });
  }

  $("startOver").addEventListener("click", startOver);


  // ---------- 5. the summary ----------
  // Every answer adds one line: icon, name, value. A new line slides in.
  // Tap a line to jump back to that question.

  const receipt = $("receipt");
  const rcPhone = $("rcPhone");
  const rcFeel = $("rcFeel");
  const printed = new Set(); // lines already in the summary

  $("rcDate").textContent = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" });

  const timeText = (min) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`;

  // the lines that should be on the receipt right now
  function receiptLines() {
    const nums = numbersState();
    const avg = minutesFrom(inputs.avgH, inputs.avgM);
    const phone = [];
    if (nums.screen) phone.push({ key: "screen", name: "Screen time", value: timeText(nums.screen), risky: nums.screen >= 240 });
    if (avg) phone.push({ key: "avg", name: "Daily average", value: timeText(avg), risky: avg >= 240 });
    if (nums.unlocks !== null) phone.push({ key: "unlocks", name: "Unlocks", value: String(nums.unlocks), risky: nums.unlocks >= 60 });
    if (nums.notifs !== null) phone.push({ key: "notifs", name: "Notifications", value: String(nums.notifs), risky: nums.notifs >= 100 });

    const feel = [];
    QUESTIONS.forEach((q) => {
      const picked = form.querySelector(`input[name="${q.id}"]:checked`);
      if (!picked) return;
      const index = Number(picked.value);
      feel.push({ key: q.id, name: q.short, value: q.options[index][0], risky: q.risky.includes(index) });
    });
    return { phone, feel };
  }

  function lineNode(line) {
    const li = document.createElement("li");
    li.className = "rc-line" + (line.risky ? " is-risky" : "");
    li.dataset.key = line.key;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.innerHTML = '<span class="rc-name"></span><span class="rc-value"></span>';
    btn.prepend(iconNode(line.key, "mini-icon"));
    btn.querySelector(".rc-name").textContent = line.name;
    btn.querySelector(".rc-value").textContent = line.value;
    btn.setAttribute("aria-label", `${line.name}: ${line.value}${line.risky ? ", flagged" : ""}. Change it`);
    btn.addEventListener("click", () => jumpTo(line.key));
    li.appendChild(btn);
    if (!printed.has(line.key)) li.classList.add("is-new"); // slides in
    return li;
  }

  function fillList(list, lines, emptyText) {
    list.replaceChildren(...lines.map(lineNode));
    if (!lines.length) {
      const li = document.createElement("li");
      li.className = "rc-empty";
      li.textContent = emptyText;
      list.appendChild(li);
    }
  }

  function printReceipt() {
    const { phone, feel } = receiptLines();
    fillList(rcPhone, phone, "Your numbers will show here");
    fillList(rcFeel, feel, "Your answers will show here");

    printed.clear();
    [...phone, ...feel].forEach((l) => printed.add(l.key));

    const required = phone.filter((l) => l.key !== "avg").length + feel.length;
    const flagged = [...phone, ...feel].filter((l) => l.risky).length;
    $("rcItems").textContent = `${required}/${QUESTIONS.length + 3}`;
    $("rcFlags").textContent = String(flagged);
    $("rcFlags").classList.toggle("is-risky", flagged > 0);

    const done = required === QUESTIONS.length + 3;
    receipt.classList.toggle("is-complete", done);
  }

  // tap a receipt line: go back to that question or number
  function jumpTo(key) {
    const target = $(`q-${key}`) || form.querySelector(`.field[data-field="${key}"]`);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.classList.add("is-flash");
    setTimeout(() => target.classList.remove("is-flash"), 1200);
    const focusable = target.querySelector("input:checked, input");
    if (focusable) setTimeout(() => focusable.focus({ preventScroll: true }), 350);
  }

  // ---------- 4. submit ----------

  function buildInput() {
    const nums = numbersState();
    const avg = minutesFrom(inputs.avgH, inputs.avgM);

    const features = {
      "Screen Time (hrs)": +(nums.screen / 60).toFixed(2),
      "Unlocks": nums.unlocks,
      "Notifications": nums.notifs,
      "Avg Daily Use (hrs)": +((avg || nums.screen) / 60).toFixed(2),
    };
    const answers = {};
    QUESTIONS.forEach((q) => {
      const picked = form.querySelector(`input[name="${q.id}"]:checked`);
      const [label, value] = q.options[Number(picked.value)];
      features[q.feature] = value;
      answers[q.id] = label;
    });

    return {
      features,
      answers,
      screenMinutes: nums.screen,
      createdAt: new Date().toISOString(),
    };
  }

  function showErrors() {
    const nums = numbersState();
    let first = null;

    const flag = (name, bad) => {
      const field = form.querySelector(`.field[data-field="${name}"]`);
      field.classList.toggle("is-invalid", bad);
      if (bad && !first) first = field;
    };
    flag("screen", !nums.screen);
    flag("unlocks", nums.unlocks === null);
    flag("notifs", nums.notifs === null);
    $("numbersError").textContent = nums.missing.length
      ? `Please add your ${nums.missing.join(", ")}.`
      : "";

    QUESTIONS.forEach((q) => {
      const done = !!form.querySelector(`input[name="${q.id}"]:checked`);
      const fs = $(`q-${q.id}`);
      fs.classList.toggle("is-missing", !done);
      if (!done && !first) first = fs;
    });

    const note = $("submitNote");
    note.classList.remove("is-ready");
    note.classList.add("is-error");
    note.textContent = "A few answers are missing. They're highlighted.";

    if (first) {
      first.scrollIntoView({ behavior: "smooth", block: "center" });
      const focusable = first.querySelector("input");
      if (focusable) setTimeout(() => focusable.focus({ preventScroll: true }), 400);
    }
  }

  async function sendToModel(features) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ features }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const ready = answeredCount() === QUESTIONS.length && numbersState().missing.length === 0;
    if (!ready) { showErrors(); return; }

    const btn = $("submitBtn");
    btn.setAttribute("aria-busy", "true");
    btn.querySelector(".btn-text").textContent = "Getting your report…";
    receipt.classList.add("is-sending");

    const input = buildInput();
    try { sessionStorage.setItem(INPUT_KEY, JSON.stringify(input)); } catch { /* ignore */ }

    try {
      const result = await sendToModel(input.features);
      sessionStorage.setItem(RESULT_KEY, JSON.stringify(result));
    } catch {
      // backend not running yet: the report page scores it in the browser instead
      try { sessionStorage.removeItem(RESULT_KEY); } catch { /* ignore */ }
    }

    // the report is ready, so the next "New check" starts empty
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }

    window.location.href = "report.html";
  });

  updateProgress();
})();
