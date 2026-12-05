// motion.js: smooth animations with GSAP (vendor/gsap.min.js)
//
// Every page still works without this file. If GSAP didn't load, or
// the user asked their phone for less motion, nothing here runs and
// the page shows everything straight away.
//
//   1. landing: one intro when the page opens
//   2. landing: sections slide in as you scroll
//   3. report:  the result comes in when the page opens
//   4. helpers report.js and coach.js call: needle, countUp, bars, reply

(function () {
  const gsap = window.gsap;
  const reduceMotion = document.documentElement.getAttribute("data-motion") === "reduced";
  const enabled = Boolean(gsap) && !reduceMotion;
  const hasScroll = enabled && Boolean(window.ScrollTrigger);

  // ---------- 4. helpers (each returns false if it did nothing) ----------

  window.SSMotion = {
    enabled,

    // swing the gauge needle from Low to the result, with a small bounce
    needle(needleEl, angle) {
      if (!enabled) return false;
      needleEl.style.transition = "none";
      const turn = { deg: -90 };
      gsap.to(turn, {
        deg: angle,
        duration: 1.8,
        delay: 0.5,
        ease: "elastic.out(1, 0.55)",
        onUpdate: () => { needleEl.style.transform = `rotate(${turn.deg}deg)`; },
      });
      return true;
    },

    // count a number up from 0; finalText replaces it at the end (e.g. ">99%")
    countUp(el, target, finalText) {
      if (!enabled) return false;
      const n = { value: 0 };
      gsap.to(n, {
        value: target,
        duration: 1.4,
        delay: 0.5,
        ease: "power2.out",
        onUpdate: () => { el.textContent = `${Math.round(n.value)}%`; },
        onComplete: () => { el.textContent = finalText; },
      });
      return true;
    },

    // what-if bars grow from zero when the card scrolls into view
    bars(list) {
      if (!enabled) return false;
      gsap.from(list.querySelectorAll(".whatif-before, .whatif-after"), {
        width: 0,
        duration: 1.1,
        ease: "power2.out",
        stagger: 0.08,
        scrollTrigger: hasScroll ? { trigger: list, start: "top 85%", once: true } : undefined,
      });
      return true;
    },

    // the coach's answer appears line by line
    reply(bubble) {
      if (!enabled) return false;
      const lines = bubble.querySelectorAll("p, li");
      gsap.from(bubble, { autoAlpha: 0, y: 10, duration: 0.35, ease: "power2.out" });
      gsap.from(lines, { autoAlpha: 0, y: 8, duration: 0.45, ease: "power2.out", stagger: 0.12, delay: 0.1 });
      return true;
    },
  };

  if (!enabled) return;
  if (hasScroll) gsap.registerPlugin(ScrollTrigger);

  // ---------- 1. landing intro ----------
  // (the landing page text now comes in with the 3D phone, see
  //  landing.css .rise and js/phone3d.js)

  // ---------- 2. scroll reveals ----------
  // common.js already fades .reveal items with CSS. GSAP takes over,
  // so items in the same row come in one after another.

  const revealItems = gsap.utils.toArray(".reveal");
  if (hasScroll && revealItems.length) {
    revealItems.forEach((el) => el.classList.remove("reveal"));
    gsap.set(revealItems, { autoAlpha: 0, y: 36 });
    ScrollTrigger.batch(revealItems, {
      start: "top 90%",
      once: true,
      onEnter: (batch) => gsap.to(batch, {
        autoAlpha: 1, y: 0, duration: 0.85, ease: "power3.out", stagger: 0.12,
      }),
    });
    // safety: anything still hidden after load (e.g. a very tall screen) shows
    window.addEventListener("load", () => ScrollTrigger.refresh());
  }

  // ---------- 3. report intro ----------

  if (document.querySelector("main.report")) {
    // the result lines come in one after another, the dial fades up
    gsap.from(".r-hero-copy > *", { autoAlpha: 0, y: 26, duration: 0.85, ease: "power3.out", stagger: 0.08 });
    gsap.from(".dial", { autoAlpha: 0, scale: 0.92, duration: 1.1, ease: "power3.out", delay: 0.1 });
    // sections 2 and 3 appear later (after the server answers), so
    // re-measure the scroll triggers whenever the page height changes
    if (hasScroll && "ResizeObserver" in window) {
      let wait = null;
      new ResizeObserver(() => {
        clearTimeout(wait);
        wait = setTimeout(() => ScrollTrigger.refresh(), 150);
      }).observe(document.body);
    }
  }
})();
