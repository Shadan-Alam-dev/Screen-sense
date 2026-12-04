// landing3d.js: the landing page's scroll story
//
// 1. Starts the 3D phone (phone3d.js) with its screens (phone-screens.js).
//    Without WebGL, each slot gets a flat phone instead.
// 2. "How it works": while you scroll through it, the section stays on
//    screen and the chapters on the right change one by one
//    (step 1, 2, 3, Android app). The phone on the left shows the
//    screen for the chapter that is showing.

import { createStagePhone, createFlatPhones } from "./phone3d.js";
import { makeScreens } from "./phone-screens.js";

// ---------- 1. the phone ----------

const stage = document.getElementById("phoneStage");
if (!createStagePhone(stage, makeScreens())) {
  stage.remove();
  createFlatPhones(makeScreens);
}

// ---------- 2. chapters ----------

const track = document.getElementById("storyTrack");
const storySlot = document.getElementById("storySlot");
const chapters = [...document.querySelectorAll(".chapter")];
const bars = [...document.querySelectorAll(".story-progress li")];
let shown = -1;

function updateChapters() {
  // on phones the chapters are just stacked, nothing to do
  if (!storySlot.offsetParent) {
    chapters.forEach((c) => c.removeAttribute("inert"));
    shown = -1;
    return;
  }

  // how far we are through the tall track: 0 → 1
  const r = track.getBoundingClientRect();
  const sticky = track.firstElementChild.offsetHeight;
  const progress = Math.min(1, Math.max(0, -r.top / (r.height - sticky)));
  const index = Math.min(chapters.length - 1, Math.floor(progress * chapters.length));
  if (index === shown) return;
  shown = index;

  chapters.forEach((c, i) => {
    c.classList.toggle("is-active", i === index);
    c.classList.toggle("is-past", i < index);
    // hidden chapters can't be reached with the Tab key
    if (i === index) c.removeAttribute("inert");
    else c.setAttribute("inert", "");
  });
  bars.forEach((b, i) => b.classList.toggle("is-active", i <= index));
  storySlot.dataset.screen = chapters[index].dataset.screen;
}

window.addEventListener("scroll", updateChapters, { passive: true });
window.addEventListener("resize", updateChapters);
updateChapters();
