// landing3d.js: the landing page's phone and "How it works" steps
//
// 1. Starts the 3D phone (phone3d.js) with its screens (phone-screens.js).
//    Without WebGL, each slot gets a flat phone instead.
// 2. "How it works": the three steps take turns. The lit step's screen
//    shows on the phone, and every few seconds the next one lights up
//    (a teal line slides down to it).
//    Clicking or hovering a step shows it straight away.
// 3. Smooth scrolling (Lenis): normal scrolling with soft momentum.
// 4. Phones: the phone sticks at the top of "How it works" and the steps
//    light up as they scroll past (no timer).

import { createStagePhone, createFlatPhones } from "./phone3d.js?v=11";
import { makeScreens } from "./phone-screens.js?v=11";

const STEP_SECONDS = 6;
// "reduce motion" (device setting or the header switch), read live
const reduceMotion = () => document.documentElement.getAttribute("data-motion") === "reduced";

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
  if (reduceMotion() || window.innerWidth <= 900) return; // phones: scroll decides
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


// ---------- 3. smooth scrolling (Lenis) ----------
// Normal, continuous scrolling, just smoother: the page glides with soft
// momentum and settles gently. Off when "reduce motion" is on.

let smooth = null;

function startSmooth() {
  if (smooth || reduceMotion() || !window.Lenis) return;
  smooth = new window.Lenis({
    lerp: 0.085,              // lower = smoother and slower to settle
    wheelMultiplier: 0.9,
    anchors: { offset: -document.querySelector(".site-header").offsetHeight },
  });
  const tick = (time) => {
    if (!smooth) return;
    smooth.raf(time);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function stopSmooth() {
  if (!smooth) return;
  smooth.destroy();
  smooth = null;
}

startSmooth();
new MutationObserver(() => (reduceMotion() ? stopSmooth() : startSmooth()))
  .observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });

// ---------- 4. phones: steps follow the scroll ----------
// On narrow screens the phone sticks at the top of "How it works" and the
// steps scroll up under it. The step nearest the middle of what is left
// of the screen lights up, and the phone shows it.

const narrow = () => window.innerWidth <= 900;

function stepFromScroll() {
  if (!narrow()) return;
  stopAuto();
  const line = window.innerHeight * 0.68;
  let best = 0, bestGap = Infinity;
  tabs.forEach((tab, i) => {
    const r = tab.getBoundingClientRect();
    const gap = Math.abs(r.top + r.height / 2 - line);
    if (gap < bestGap) { best = i; bestGap = gap; }
  });
  if (best !== current || howSlot.dataset.screen !== tabs[best].dataset.screen) showStep(best);
}

window.addEventListener("scroll", stepFromScroll, { passive: true });
window.addEventListener("resize", stepFromScroll);
