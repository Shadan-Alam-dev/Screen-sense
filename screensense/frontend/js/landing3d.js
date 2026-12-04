// landing3d.js: the landing page's phone and "How it works" steps
//
// 1. Starts the 3D phone (phone3d.js) with its screens (phone-screens.js).
//    Without WebGL, each slot gets a flat phone instead.
// 2. "How it works": the three steps take turns. The lit step's screen
//    shows on the phone, and every few seconds the next one lights up
//    (a teal line slides down to it).
//    Clicking or hovering a step shows it straight away.
// 3. Wide screens: one scroll = one section. A light touch does
//    nothing; a proper scroll glides to the next section, centred
//    under the header.

import { createStagePhone, createFlatPhones } from "./phone3d.js";
import { makeScreens } from "./phone-screens.js";

const STEP_SECONDS = 6;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- 0. text lines that come in one after another ----------

function queue(lines) {
  lines.forEach((line, i) => {
    line.classList.add("rise");
    line.style.setProperty("--i", i);
  });
}
queue([...document.querySelector(".hero-copy").children]);
queue([...document.querySelectorAll(".how-copy .section-head > *, .step-tabs > li")]);
queue([...document.querySelector(".final-copy").children]);

// ---------- 1. the phone ----------

const stage = document.getElementById("phoneStage");
if (!createStagePhone(stage, makeScreens())) {
  stage.remove();
  createFlatPhones(makeScreens);
}

// ---------- 2. steps ----------

const list = document.getElementById("stepTabs");
const tabs = [...list.querySelectorAll(".step-tab")];
const howSlot = document.getElementById("howSlot");

let current = 0;
let timer = null;

function showStep(index) {
  current = index;
  tabs.forEach((tab, i) => {
    const on = i === index;
    tab.classList.toggle("is-active", on);
    tab.setAttribute("aria-pressed", String(on));
  });
  list.style.setProperty("--step", index); // the teal line slides to this step
  howSlot.dataset.screen = tabs[index].dataset.screen;
}

function startAuto() {
  stopAuto();
  if (reduceMotion) return;
  timer = setInterval(() => showStep((current + 1) % tabs.length), STEP_SECONDS * 1000);
}

function stopAuto() {
  clearInterval(timer);
  timer = null;
}

tabs.forEach((tab, i) => {
  tab.addEventListener("click", () => { showStep(i); startAuto(); });
  tab.addEventListener("pointerenter", () => {
    showStep(i);
    stopAuto();
  });
});
list.addEventListener("pointerleave", startAuto);

// only take turns while the section is on screen, starting from step 1
new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting) { showStep(0); startAuto(); }
  else stopAuto();
}, { threshold: 0.4 }).observe(list);


// ---------- 3. one scroll = one section ----------

const sections = [...document.querySelectorAll(".hero, .how, .final")];
const PUSH_NEEDED = 40;      // how hard you must scroll (wheel units)
const GLIDE_MS = 900;        // time for the smooth scroll
const QUIET_MS = 220;        // gap that ends one scroll gesture

let moving = false;          // gliding right now
let waitForQuiet = false;    // ignore trackpad "momentum" after a glide
let pushed = 0;
let lastWheel = 0;

function stops() {
  const header = document.querySelector(".site-header").offsetHeight;
  const end = document.documentElement.scrollHeight - window.innerHeight;
  const list = sections.map((s) => Math.min(end, Math.max(0, s.offsetTop - header)));
  if (end - list[list.length - 1] > 10) list.push(end); // the footer
  return list;
}

function nearestStop(list) {
  let best = 0;
  list.forEach((top, i) => {
    if (Math.abs(top - window.scrollY) < Math.abs(list[best] - window.scrollY)) best = i;
  });
  return best;
}

function glide(direction) {
  const list = stops();
  const from = nearestStop(list);
  const to = Math.max(0, Math.min(list.length - 1, from + direction));
  if (to === from) return;
  moving = true;
  waitForQuiet = true;
  window.scrollTo({ top: list[to], behavior: reduceMotion ? "auto" : "smooth" });
  setTimeout(() => { moving = false; }, GLIDE_MS);
}

const wideScreen = () => window.innerWidth > 900;

window.addEventListener("wheel", (e) => {
  if (!wideScreen() || e.ctrlKey) return; // phones scroll normally; ctrl = zoom
  e.preventDefault();
  const now = performance.now();
  const quiet = now - lastWheel > QUIET_MS;
  lastWheel = now;

  if (moving) return;
  if (waitForQuiet) {
    if (!quiet) return;      // still the same gesture's momentum
    waitForQuiet = false;
  }
  if (quiet) pushed = 0;     // a new gesture starts
  pushed += e.deltaY;
  if (Math.abs(pushed) < PUSH_NEEDED) return;
  glide(Math.sign(pushed));
  pushed = 0;
}, { passive: false });

window.addEventListener("keydown", (e) => {
  if (!wideScreen() || e.target.closest("input, textarea, select, button")) return;
  const down = ["ArrowDown", "PageDown", " "].includes(e.key) && !e.shiftKey;
  const up = ["ArrowUp", "PageUp"].includes(e.key) || (e.key === " " && e.shiftKey);
  if (!down && !up) return;
  e.preventDefault();
  if (!moving) glide(down ? 1 : -1);
});
