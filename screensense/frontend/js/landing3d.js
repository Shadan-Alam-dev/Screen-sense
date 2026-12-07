// landing3d.js: the landing page's phone and "How it works" steps
//
// 1. Starts the 3D phone (phone3d.js) with its screens (phone-screens.js).
//    Without WebGL, each slot gets a flat phone instead.
// 2. "How it works": the three steps take turns. The lit step's screen
//    shows on the phone, and every few seconds the next one lights up
//    (a teal line slides down to it).
//    Clicking or hovering a step shows it straight away.
// 3. Smooth scrolling: moved to common.js.
// 4. Phones: the phone sticks at the top of "How it works" and the steps
//    light up as they scroll past (no timer).

import { createStagePhone, createFlatPhones } from "./phone3d.js?v=16";
import { makeScreens } from "./phone-screens.js?v=15";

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

// Phones and tablets get a flat phone inside each box instead: the one
// 3D phone flying between boxes left empty screens on small displays.
const smallScreen = window.innerWidth <= 900;
// switching between phone and laptop size (e.g. in DevTools): reload,
// since the page picks the 3D or the flat phones when it opens
matchMedia("(max-width: 900px)").addEventListener("change", () => location.reload());
const stage = document.getElementById("phoneStage");
if (smallScreen || !createStagePhone(stage, makeScreens())) {
  stage.remove();
  createFlatPhones(makeScreens);
}

// ---------- 2. steps ----------

const list = document.getElementById("stepTabs");
const tabs = [...list.querySelectorAll(".step-tab")];
const howSlot = document.getElementById("howSlot");

let current = 0;
let timer = null;
const isPhone = () => window.innerWidth <= 900;
const stepMs = () => (isPhone() ? 4500 : STEP_SECONDS * 1000);

// phones: one step at a time under the phone, with three small bars
// (like stories) that fill up while a step is showing. Tap a bar to jump.
const bars = document.createElement("div");
bars.className = "step-bars";
bars.setAttribute("aria-hidden", "true");
tabs.forEach((tab, i) => {
  const bar = document.createElement("button");
  bar.type = "button";
  bar.tabIndex = -1;
  bar.className = "step-bar";
  bar.addEventListener("click", () => { showStep(i); startAuto(); });
  bars.appendChild(bar);
});
list.after(bars);

function showStep(index) {
  current = index;
  tabs.forEach((tab, i) => {
    const on = i === index;
    tab.classList.toggle("is-active", on);
    tab.setAttribute("aria-pressed", String(on));
  });
  // the line pieces before the lit step turn teal
  tabs.forEach((tab, i) => tab.parentElement.classList.toggle("is-done", i < index));
  tabs.forEach((tab, i) => tab.parentElement.classList.toggle("is-current", i === index));
  [...bars.children].forEach((bar, i) => {
    bar.classList.toggle("is-done", i < index);
    bar.classList.remove("is-on");
    if (i === index) { void bar.offsetWidth; bar.classList.add("is-on"); }  // restart the fill
  });
  bars.style.setProperty("--step-ms", `${stepMs()}ms`);
  howSlot.dataset.screen = tabs[index].dataset.screen;
}

function startAuto() {
  stopAuto();
  if (reduceMotion()) return; // reduce motion: only a tap changes the step
  bars.classList.toggle("is-paused", false);
  timer = setInterval(() => showStep((current + 1) % tabs.length), stepMs());
}

function stopAuto() {
  clearInterval(timer);
  timer = null;
  bars.classList.add("is-paused");
}

tabs.forEach((tab, i) => {
  tab.addEventListener("click", () => { showStep(i); startAuto(); });
  // hover (mouse only): a touch is a tap, handled by "click"
  tab.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse") return;
    showStep(i);
    stopAuto();
  });
});
list.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") startAuto(); });

// only take turns while the section is on screen, starting from step 1
new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting) { showStep(0); startAuto(); }
  else stopAuto();
}, { threshold: 0.4 }).observe(isPhone() ? howSlot : list);


// ---------- 3. smooth scrolling: now in common.js (all pages) ----------

// ---------- 4. phones ----------
// Phones: the phone and one step under it; the steps change by themselves
// every 4.5 s while the phone is on screen (see "step-bars" above).

// ---------- 5. flat phones: a light 3D tilt while scrolling ----------
// Phones and tablets show flat phones. To keep the 3D feel of the wide
// screen, each one leans a little toward the middle of the page and
// tilts gently as it passes through the screen. Off with reduce motion.

function tiltFlatPhones() {
  const phones = [...document.querySelectorAll(".phone-slot.is-flat canvas")];
  if (!phones.length) return;
  let waiting = false;

  function update() {
    waiting = false;
    const winH = window.innerHeight;
    const still = reduceMotion();
    phones.forEach((canvas) => {
      const slot = canvas.parentElement;
      const r = slot.getBoundingClientRect();
      if (r.bottom < -200 || r.top > winH + 200) return;          // off screen
      if (still) { canvas.style.transform = ""; return; }
      // -1 (above the middle) … 0 (in the middle) … 1 (below)
      const p = Math.max(-1, Math.min(1, (r.top + r.height / 2 - winH / 2) / (winH / 2)));
      const lean = slot.dataset.side === "left" ? 1 : -1;          // face the text
      const rx = p * 8;                                             // tip back / forward
      const ry = lean * 7 + p * lean * 6;                           // turn a little
      const y = p * 16;                                             // drift up / down
      canvas.style.transform =
        `perspective(1100px) translateY(${y.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    });
  }

  const ask = () => { if (!waiting) { waiting = true; requestAnimationFrame(update); } };
  window.addEventListener("scroll", ask, { passive: true });
  window.addEventListener("resize", ask);
  new MutationObserver(ask).observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
  update();
}
tiltFlatPhones();
