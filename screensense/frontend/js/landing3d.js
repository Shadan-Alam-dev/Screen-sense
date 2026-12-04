// landing3d.js: the landing page's phone and "How it works" steps
//
// 1. Starts the 3D phone (phone3d.js) with its screens (phone-screens.js).
//    Without WebGL, each slot gets a flat phone instead.
// 2. "How it works": the three steps take turns. The lit step's screen
//    shows on the phone, and every few seconds the next one lights up
//    (a teal line slides down to it).
//    Clicking or hovering a step shows it straight away.
// 3. Wide screens: one scroll = one section, centred under the header.
//    One mouse notch or one swipe is enough; a trackpad's leftover
//    momentum is ignored so it never skips a section.

import { createStagePhone, createFlatPhones } from "./phone3d.js?v=8";
import { makeScreens } from "./phone-screens.js?v=8";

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
  // the line pieces before the lit step turn teal
  tabs.forEach((tab, i) => tab.parentElement.classList.toggle("is-done", i < index));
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
const GLIDE_MS = 1100;       // time for the glide between sections
const QUIET_MS = 300;        // gap that ends one scroll gesture

let moving = false;          // gliding right now
let waitForQuiet = false;    // ignore trackpad "momentum" after a glide
let lastWheel = 0;
let lastSize = 0;           // size of the last wheel step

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
  if (reduceMotion) {
    window.scrollTo(0, list[to]);
    moving = false;
    return;
  }
  // our own glide: starts gently, speeds up, settles gently
  const start = window.scrollY;
  const distance = list[to] - start;
  const began = performance.now();
  const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  function step(now) {
    const p = Math.min(1, (now - began) / GLIDE_MS);
    window.scrollTo(0, start + distance * ease(p));
    if (p < 1) requestAnimationFrame(step);
    else moving = false;
  }
  requestAnimationFrame(step);
}

const wideScreen = () => window.innerWidth > 900;

window.addEventListener("wheel", (e) => {
  if (!wideScreen() || e.ctrlKey) return; // phones scroll normally; ctrl = zoom
  e.preventDefault();
  if (!e.deltaY) return;                  // sideways scroll

  const now = performance.now();
  const size = Math.abs(e.deltaY);
  const quiet = now - lastWheel > QUIET_MS;
  // trackpad momentum only slows down, so speeding up = a fresh swipe
  const speedingUp = size >= lastSize + 2;
  lastWheel = now;
  lastSize = size;

  if (moving) return;                     // already gliding
  if (waitForQuiet) {
    // after a glide, the trackpad keeps sending small "momentum" steps:
    // ignore them until a pause or a fresh, faster swipe
    if (size < 3 || (!quiet && !speedingUp)) return;
    waitForQuiet = false;
  }

  // the first movement of a new scroll (one mouse notch, or the start
  // of a swipe) is enough to go to the next section
  glide(Math.sign(e.deltaY));
}, { passive: false });

window.addEventListener("keydown", (e) => {
  if (!wideScreen() || e.target.closest("input, textarea, select, button")) return;
  const down = ["ArrowDown", "PageDown", " "].includes(e.key) && !e.shiftKey;
  const up = ["ArrowUp", "PageUp"].includes(e.key) || (e.key === " " && e.shiftKey);
  if (!down && !up) return;
  e.preventDefault();
  if (!moving) glide(down ? 1 : -1);
});
