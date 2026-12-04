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
    if (themeButton) {
      themeButton.setAttribute("aria-label", theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
    }
  }

  if (themeButton) {
    showTheme(root.getAttribute("data-theme") || "light");
    themeButton.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      showTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch { /* storage off */ }
    });
  }

  // follow the device setting until the user picks one
  const deviceDark = window.matchMedia("(prefers-color-scheme: dark)");
  deviceDark.addEventListener("change", (e) => {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch { /* storage off */ }
    if (!saved) showTheme(e.matches ? "dark" : "light");
  });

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
