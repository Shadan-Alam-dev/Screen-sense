// landing.js: the Life Clock on page 1
//
// The card draws one year as 12 rows (Jan–Dec), one dot per day.
// Days lost to the phone = hours per day × 365 ÷ 24.
// Those days are filled from 1 January onwards, so the user can see
// "from 1 Jan to 16 Apr" gone, instead of an abstract number.

(function () {
  const DAYS_IN_YEAR = 365;
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const YEARS_20_TO_60 = 40;

  const yearEl = document.getElementById("year");
  const input = document.getElementById("hoursInput");
  if (!yearEl || !input) return;

  const el = (id) => document.getElementById(id);
  const hoursEl = el("clockHours");
  const daysEl = el("clockDays");
  const outEl = el("hoursOut");
  const compareEl = el("clockCompare");
  const statDays = el("statDays");
  const statMonths = el("statMonths");
  const statYears = el("statYears");

  const reduceMotion = document.documentElement.getAttribute("data-motion") === "reduced";

  // ---------- build the year once ----------

  const dots = [];
  const monthRows = [];
  const frag = document.createDocumentFragment();

  MONTHS.forEach((name, m) => {
    const row = document.createElement("div");
    row.className = "month";

    const label = document.createElement("span");
    label.className = "month-name";
    label.textContent = name;

    const days = document.createElement("div");
    days.className = "month-days";

    for (let d = 0; d < MONTH_LENGTHS[m]; d++) {
      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.transitionDelay = reduceMotion ? "0ms" : `${m * 40 + d * 6}ms`;
      days.appendChild(dot);
      dots.push(dot);
    }

    row.append(label, days);
    frag.appendChild(row);
    monthRows.push({ row, firstDay: dots.length - MONTH_LENGTHS[m], lastDay: dots.length - 1 });
  });

  yearEl.appendChild(frag);

  // ---------- helpers ----------

  const daysFor = (hours) => Math.round((hours * DAYS_IN_YEAR) / 24);

  function hoursText(hours) {
    const whole = Math.floor(hours);
    if (hours % 1 !== 0) return `${whole}½ hours`;
    return whole === 1 ? "1 hour" : `${whole} hours`;
  }

  function shortHours(hours) {
    const whole = Math.floor(hours);
    return hours % 1 !== 0 ? `${whole}h 30m` : `${whole}h`;
  }

  // day number (1–365) → "16 Apr"
  function dateLabel(dayNumber) {
    let left = dayNumber;
    for (let m = 0; m < 12; m++) {
      if (left <= MONTH_LENGTHS[m]) return `${left} ${MONTHS[m]}`;
      left -= MONTH_LENGTHS[m];
    }
    return "31 Dec";
  }

  const oneDecimal = (n) => (Math.round(n * 10) / 10).toString();

  // ---------- count the big number smoothly ----------

  let shown = 0;
  let frame = null;
  function countTo(target) {
    cancelAnimationFrame(frame);
    if (reduceMotion) {
      shown = target;
      daysEl.textContent = target;
      return;
    }
    const from = shown;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 500);
      shown = Math.round(from + (target - from) * (1 - Math.pow(1 - t, 3)));
      daysEl.textContent = shown;
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  // ---------- update everything for a number of hours ----------

  function update(hours) {
    const days = daysFor(hours);

    dots.forEach((dot, i) => dot.classList.toggle("is-on", i < days));
    monthRows.forEach(({ row, firstDay }) => row.classList.toggle("has-on", firstDay < days));

    hoursEl.textContent = hoursText(hours);
    outEl.textContent = shortHours(hours);
    countTo(days);

    compareEl.innerHTML = "";
    compareEl.append(
      "Like spending every single day from ",
      Object.assign(document.createElement("b"), { textContent: `1 Jan to ${dateLabel(days)}` }),
      " on your phone."
    );

    statDays.textContent = days;
    statMonths.textContent = oneDecimal(days / 30.4);
    statYears.textContent = oneDecimal((days / DAYS_IN_YEAR) * YEARS_20_TO_60);

    // the 3D phone (landing3d.js) listens for this
    const years = oneDecimal((days / DAYS_IN_YEAR) * YEARS_20_TO_60);
    window.SSLifeClock = { hours, hoursLabel: `${hours}h`, days, endLabel: dateLabel(days), years };
    window.dispatchEvent(new CustomEvent("lifeclock", { detail: window.SSLifeClock }));
    const summary = el("clockSummary");
    if (summary) {
      summary.textContent = `At ${hoursText(hours)} a day, your phone takes ${days} days of every year, ` +
        `every day from 1 January to ${dateLabel(days)}.`;
    }

    const min = Number(input.min);
    const max = Number(input.max);
    input.style.setProperty("--fill", `${((hours - min) / (max - min)) * 100}%`);
    input.setAttribute("aria-valuetext", `${hoursText(hours)} a day, ${days} days a year`);
    yearEl.setAttribute(
      "aria-label",
      `A calendar year as dots; the first ${days} days, 1 January to ${dateLabel(days)}, are filled for time on the phone`
    );
  }

  input.addEventListener("input", () => {
    dots.forEach((dot) => (dot.style.transitionDelay = "0ms"));
    update(Number(input.value));
  });

  // first paint: dots appear month by month, then fill to 7 hours
  requestAnimationFrame(() => {
    yearEl.classList.add("is-ready");
    setTimeout(() => update(Number(input.value)), reduceMotion ? 0 : 700);
  });
})();
