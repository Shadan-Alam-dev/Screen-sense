// landing3d.js: the landing page's phone and "How it works" steps
//
// 1. Starts the 3D phone (phone3d.js) with its screens (phone-screens.js).
//    Without WebGL, each slot gets a flat phone instead.
// 2. "How it works": the three steps take turns. The lit step's screen
//    shows on the phone, and after a few seconds the next one lights up.
//    Clicking or hovering a step shows it straight away.

import { createStagePhone, createFlatPhones } from "./phone3d.js";
import { makeScreens } from "./phone-screens.js";

const STEP_SECONDS = 5;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
list.style.setProperty("--step-time", `${STEP_SECONDS}s`);

let current = 0;
let timer = null;

function showStep(index) {
  current = index;
  tabs.forEach((tab, i) => {
    const on = i === index;
    tab.classList.toggle("is-active", on);
    tab.setAttribute("aria-pressed", String(on));
    // restart the little progress bar
    const bar = tab.querySelector(".step-tab-timer");
    bar.style.animation = "none";
    void bar.offsetWidth;
    bar.style.animation = "";
  });
  howSlot.dataset.screen = tabs[index].dataset.screen;
}

function startAuto() {
  stopAuto();
  if (reduceMotion) return;
  list.classList.remove("is-paused");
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
    list.classList.add("is-paused");
  });
});
list.addEventListener("pointerleave", startAuto);

// only take turns while the section is on screen, starting from step 1
new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting) { showStep(0); startAuto(); }
  else stopAuto();
}, { threshold: 0.4 }).observe(list);

if (reduceMotion) list.classList.add("is-paused");
