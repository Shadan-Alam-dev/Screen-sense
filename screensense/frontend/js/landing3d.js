// landing3d.js: the two 3D phones on the landing page
//
//   hero phone → shows the life clock; the slider below changes it.
//                Turns away as you scroll down.
//   band phone → feed + ScreenSense alert. Turns to face you as the
//                "Android app" section comes up.
//
// Without WebGL, the flat life clock card and notification cards stay.

import { createPhone } from "./phone3d.js";
import { lifeClockScreen, feedScreen } from "./phone-screens.js";

// ---------- hero ----------

const heroHolder = document.getElementById("heroPhone");
const clockScreen = lifeClockScreen();
if (window.SSLifeClock) clockScreen.set(window.SSLifeClock);

const heroPhone = createPhone(heroHolder, {
  screen: clockScreen,
  turn: { x: 0.05, y: -0.3 },
  distance: 3.3,
  onScroll: (progress) => {
    const away = Math.max(0, progress - 0.5) * 2; // 0 at the top, 1 when leaving
    return { y: away * 1.3, x: -away * 0.35, lift: away * 0.12 };
  },
});

if (heroPhone) {
  heroHolder.closest(".hero-visual").classList.add("has-3d");
  window.addEventListener("lifeclock", (e) => {
    clockScreen.set(e.detail);
    heroPhone.refresh();
  });
}

// ---------- Android band ----------

const bandHolder = document.getElementById("phone3d");
const bandPhone = createPhone(bandHolder, {
  screen: feedScreen(),
  turn: { x: 0.08, y: -0.38 },
  distance: 3.6,
  onScroll: (progress) => {
    const side = Math.max(0, 0.45 - progress) / 0.45; // 1 while coming in, 0 when in place
    return { y: -side * 1.2, x: side * 0.2 };
  },
});

if (bandPhone) bandHolder.closest(".band-visual").classList.add("has-3d");
