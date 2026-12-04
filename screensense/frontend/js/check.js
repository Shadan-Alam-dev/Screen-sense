// check.js: page 2 (the 30-second check)
//
// 1. builds the 10 one-tap questions
// 2. reads a screenshot with ScreenSenseOCR and fills the 4 number boxes
// 3. keeps progress in the header and saves a draft in localStorage
// 4. on submit: builds the 14 model inputs, sends them to /api/predict,
//    saves everything in sessionStorage and opens report.html

(function () {
  const API_URL = "/api/predict";
  const DRAFT_KEY = "screensense-draft";
  const INPUT_KEY = "screensense-input";
  const RESULT_KEY = "screensense-result";

  // Each answer maps to the number the model was trained on.
  // `feature` is the exact column name the model expects.
  const QUESTIONS = [
    { id: "age", feature: "Age Group", text: "Your age group",
      options: [["Under 13", 0], ["13–18", 1], ["19–25", 2], ["26–40", 3], ["41–60", 4]] },
    { id: "bed", feature: "Dark/Bedtime Use", text: "Do you use your phone in bed with the lights off?",
      options: [["No", 0], ["Yes", 1]] },
    { id: "scroll", feature: "Scrolling Habit", text: "How often do you scroll without a reason?",
      options: [["Rarely", 0], ["Sometimes", 1], ["Often", 2], ["Very often", 3]] },
    { id: "hooked", feature: "Addiction (1-10)", text: "How hooked on your phone do you feel?",
      options: [["Not at all", 1], ["A little", 3], ["Somewhat", 5], ["Quite", 7], ["Very", 9]] },
    { id: "sleep", feature: "Sleep Difficulty", text: "Do you find it hard to fall asleep?",
      options: [["No", 0], ["Yes", 1]] },
    { id: "eyes", feature: "Dry/Watery Eyes", text: "Do your eyes feel dry or watery?",
      options: [["No", 0], ["Yes", 1]] },
    { id: "stress", feature: "Anxious/Stressed", text: "Do you often feel anxious or stressed?",
      options: [["No", 0], ["Yes", 1]] },
    { id: "heart", feature: "Cardiovascular", text: "Do you notice a racing heart or chest discomfort?",
      options: [["No", 0], ["Yes", 1]] },
    { id: "head", feature: "Headaches/Week", text: "Headaches in a usual week",
      options: [["None", 0], ["1–2", 2], ["3–4", 4], ["5 or more", 6]] },
    { id: "prod", feature: "Productivity (1-10)", text: "How productive are your days?",
      options: [["Low", 2], ["Okay", 5], ["Good", 7], ["Great", 9]] },
  ];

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

  QUESTIONS.forEach((q, i) => {
    const fs = document.createElement("div");
    fs.className = "q";
    fs.id = `q-${q.id}`;
    fs.setAttribute("role", "radiogroup");
    fs.setAttribute("aria-labelledby", `q-${q.id}-label`);

    const legend = document.createElement("span");
    legend.className = "q-label";
    legend.id = `q-${q.id}-label`;
    const num = document.createElement("span");
    num.className = "q-num";
    num.textContent = String(i + 1).padStart(2, "0");
    const txt = document.createElement("span");
    txt.textContent = q.text;
    legend.append(num, txt);

    const chips = document.createElement("div");
    chips.className = "chips";
    q.options.forEach(([label], j) => {
      const chip = document.createElement("label");
      chip.className = "chip";
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = q.id;
      radio.value = String(j);
      const span = document.createElement("span");
      span.textContent = label;
      chip.append(radio, span);
      chips.appendChild(chip);
    });

    fs.append(legend, chips);
    qWrap.appendChild(fs);
  });

  // restore draft
  const draft = loadDraft();
  Object.entries(draft.answers || {}).forEach(([id, val]) => {
    const r = form.querySelector(`input[name="${id}"][value="${val}"]`);
    if (r) r.checked = true;
  });
  Object.entries(draft.numbers || {}).forEach(([k, v]) => { if (inputs[k]) inputs[k].value = v; });
  const restoredDraft =
    Object.keys(draft.answers || {}).length + Object.keys(draft.numbers || {}).length > 0;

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

    $("progressLabel").textContent = `${answered} of ${QUESTIONS.length} answered`;

    // "Start over" shows whenever anything is filled in
    const anythingFilled = answered > 0 || Object.values(inputs).some((el) => el.value !== "");
    $("draftNote").hidden = !anythingFilled;
    const badge = $("numbersBadge");
    badge.textContent = numbersDone ? "Phone numbers: done" : "Phone numbers: not yet";
    badge.classList.toggle("is-done", numbersDone);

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

    $("draftText").textContent = "Your answers from last time are filled in.";
    updateProgress();
    window.scrollTo({ top: 0, behavior: "smooth" });
    inputs.screenH.focus({ preventScroll: true });
  }

  $("startOver").addEventListener("click", startOver);

  // text changes after the first edit: it's no longer "from last time"
  if (!restoredDraft) $("draftText").textContent = "Want to clear everything?";
  form.addEventListener("input", () => {
    $("draftText").textContent = "Want to clear everything?";
  }, { once: true });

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
