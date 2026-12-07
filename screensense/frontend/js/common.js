// common.js: shared by every ScreenSense page
// 0. light / dark toggle  1. mobile menu  2. header border on scroll
// 3. reveal on scroll

(function () {
  // 0. light / dark toggle
  // The script at the top of each page already picked the mode
  // (saved choice, else the device setting). The button flips it and
  // remembers the choice.
  const THEME_KEY = "screensense-theme";
  const root = document.documentElement;
  const themeButton = document.getElementById("themeToggle");

  function showTheme(theme) {
    root.setAttribute("data-theme", theme);
    if (themeButton) themeButton.setAttribute("aria-checked", String(theme === "dark"));
  }

  if (themeButton) {
    showTheme(root.getAttribute("data-theme") || "light");
    themeButton.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      showTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch { /* storage off */ }
    });
  }

  // reduce motion switch: same idea, saved as "reduced" or "full"
  const MOTION_KEY = "screensense-motion";
  // two switches: the header button (wide screens, "reduce motion" on/off)
  // and the "Animations" item in the phone menu (on = full motion)
  const motionButton = document.getElementById("motionToggle");
  const menuSwitches = [...document.querySelectorAll("[data-motion-switch]")];
  function showMotion(motion) {
    root.setAttribute("data-motion", motion);
    if (motionButton) motionButton.setAttribute("aria-checked", String(motion === "reduced"));
    menuSwitches.forEach((s) => s.setAttribute("aria-checked", String(motion !== "reduced")));
  }
  function flipMotion() {
    const next = root.getAttribute("data-motion") === "reduced" ? "full" : "reduced";
    showMotion(next);
    try { localStorage.setItem(MOTION_KEY, next); } catch { /* storage off */ }
  }
  showMotion(root.getAttribute("data-motion") || "full");
  if (motionButton) motionButton.addEventListener("click", flipMotion);
  menuSwitches.forEach((s) => s.addEventListener("click", flipMotion));

  // follow the device setting until the user picks one
  const deviceDark = window.matchMedia("(prefers-color-scheme: dark)");
  deviceDark.addEventListener("change", (e) => {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch { /* storage off */ }
    if (!saved) showTheme(e.matches ? "dark" : "light");
  });

  // once a report exists, the landing page nav offers "My report"
  try {
    if (localStorage.getItem("screensense-last-report")) {
      document.querySelectorAll(".nav-report").forEach((a) => { a.hidden = false; });
    }
  } catch { /* storage off */ }

  // 1. mobile menu
  const toggle = document.getElementById("navToggle");
  const nav = document.getElementById("mainNav");
  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });
  }

  // 2. header gets a line once you scroll
  const header = document.getElementById("siteHeader");
  if (header) {
    const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  // 2b. smooth scrolling (Lenis, on pages that load vendor/lenis.min.js):
  // normal scrolling, just smoother, with soft momentum. Off while
  // "reduce motion" is on.
  let smooth = null;
  const reducedNow = () => document.documentElement.getAttribute("data-motion") === "reduced";
  function startSmooth() {
    if (smooth || reducedNow() || !window.Lenis) return;
    if (matchMedia("(pointer: coarse)").matches) return; // touch: the phone's own scrolling is smoother
    const header = document.querySelector(".site-header");
    smooth = new window.Lenis({
      lerp: 0.085,              // lower = smoother and slower to settle
      wheelMultiplier: 0.9,
      anchors: { offset: header ? -header.offsetHeight : 0 },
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
  new MutationObserver(() => (reducedNow() ? stopSmooth() : startSmooth()))
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });

  // 3. fade sections in as they enter the screen
  const items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("is-visible"));
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15 }
  );
  items.forEach((el) => observer.observe(el));
})();
