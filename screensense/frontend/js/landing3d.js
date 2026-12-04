// landing3d.js: the landing page's phone and "How it works" steps
//
// 1. Starts the 3D phone (phone3d.js) with its screens (phone-screens.js).
//    Without WebGL, each slot gets a flat phone instead.
// 2. "How it works": the three steps take turns. The lit step's screen
//    shows on the phone, and every few seconds the next one lights up
//    (a teal line slides down to it).
//    Clicking or hovering a step shows it straight away.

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

