// motion.js: smooth animations with GSAP (vendor/gsap.min.js)
//
// Every page still works without this file. If GSAP didn't load, or
// the user asked their phone for less motion, nothing here runs and
// the page shows everything straight away.
//
//   1. landing: one intro when the page opens
//   2. landing: sections slide in as you scroll
//   3. report:  cards rise in when the page opens
//   4. helpers report.js and coach.js call: needle, countUp, bars, reply

(function () {
  const gsap = window.gsap;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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

  if (document.querySelector(".hero")) {
    gsap.timeline({ defaults: { ease: "power3.out", duration: 0.9 } })
      .from(".hero .eyebrow", { autoAlpha: 0, y: 16 })
      .from(".hero-title", { autoAlpha: 0, y: 40 }, "-=0.6")
      .from(".hero-title-accent", { autoAlpha: 0, y: 24 }, "-=0.55")
      .from(".hero-lead", { autoAlpha: 0, y: 20 }, "-=0.6")
      .from(".hero-actions .btn", { autoAlpha: 0, y: 16, stagger: 0.08 }, "-=0.6")
      .from(".hero-trust li", { autoAlpha: 0, y: 10, stagger: 0.06, duration: 0.6 }, "-=0.6")
      .from(".clock-card", { autoAlpha: 0, x: 40, scale: 0.97, duration: 1.1 }, 0.3);
  }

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
    gsap.from(".report-head > *", { autoAlpha: 0, y: 20, duration: 0.8, ease: "power3.out", stagger: 0.1 });
    const firstRow = document.querySelector(".report .row-2");
    if (firstRow) gsap.from(firstRow.querySelectorAll(".card"), {
      autoAlpha: 0, y: 32, duration: 0.9, ease: "power3.out", stagger: 0.12, delay: 0.15,
    });
  }
})();
