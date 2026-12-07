// ocr.js: reads screen time numbers from a screenshot, inside the browser
//
// Uses Tesseract.js (loaded only when someone actually drops an image).
// The image never leaves the device.
//
// ScreenSenseOCR.read(file, onProgress) → Promise<{
//   screenMin, avgMin, unlocks, notifs   (numbers, or null when not found)
//   found                                 (how many of the 4 were found)
//   valid                                 (false: not a screen time screenshot)
//   source                                ("android", "iphone" or null)
// }>
// ScreenSenseOCR.parse(text) does the same from plain text (used for testing).

(function () {
  const TESSERACT_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";

  let loading = null;
  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = TESSERACT_URL;
      s.async = true;
      s.onload = () => resolve(window.Tesseract);
      s.onerror = () => {
        loading = null;
        reject(new Error("Could not load the screenshot reader"));
      };
      document.head.appendChild(s);
    });
    return loading;
  }

  // ---------- text → numbers ----------

  const H = "(?:hours|hour|hrs|hr|h)\\b";
  const M = "(?:minutes|minute|mins|min|m)\\b";
  // "7 hr 12 min", "7h 12m", "7 hrs, 12 mins", "7h", "45 min"
  const TIME_RE = new RegExp(
    `(\\d{1,2})[ \\t]*${H}\\.?[ \\t]*,?[ \\t]*(?:(\\d{1,2})[ \\t]*${M})?|(\\d{1,3})[ \\t]*${M}`,
    "gi"
  );

  function findTimes(text) {
    const out = [];
    TIME_RE.lastIndex = 0;
    let m;
    while ((m = TIME_RE.exec(text))) {
      let minutes;
      if (m[1] !== undefined) {
        minutes = Number(m[1]) * 60 + (m[2] ? Number(m[2]) : 0);
      } else {
        minutes = Number(m[3]);
      }
      if (minutes > 0 && minutes <= 24 * 60) out.push({ minutes, index: m.index });
    }
    return out;
  }

  function firstNumber(text, patterns) {
    for (const re of patterns) {
      const m = text.match(re);
      if (m) {
        const n = Number(m[1]);
        if (Number.isFinite(n)) return n;
      }
    }
    return null;
  }

  // ---------- is this really a screen time screenshot? ----------
  // Android Digital Wellbeing and iPhone Screen Time always show some of
  // these words. A random photo, document or chat almost never shows two.

  const SIGNS = {
    android: [
      /digital\s*well\s*-?\s*being/,
      /\bunlocks?\b/,
      /\bdashboard\b/,
      /app\s*timers?/,
      /focus\s*mode/,
      /bedtime\s*mode/,
      /wind\s*down/,
      /parental\s*controls?/,
    ],
    iphone: [
      /daily\s*average/,
      /\bpick-?\s*ups?\b/,
      /first\s*pick-?\s*up/,
      /most\s*used/,
      /see\s*all\s*(?:app|activity)/,
      /app\s*&?\s*website\s*activity/,
      /\bdowntime\b/,
      /app\s*limits?/,
      /communication\s*limits?/,
      /updated\s*today/,
    ],
    both: [
      /screen\s*time/,
      /notifications?\b/,
    ],
  };

  function detectScreen(lower) {
    const count = (list) => list.filter((re) => re.test(lower)).length;
    const android = count(SIGNS.android);
    const iphone = count(SIGNS.iphone);
    const both = count(SIGNS.both);
    // "Digital Wellbeing" on its own is enough; otherwise two signs are needed
    const strong = /digital\s*well\s*-?\s*being/.test(lower);
    const valid = strong || android + iphone + both >= 2;
    let source = null;
    if (valid) source = android >= iphone ? "android" : "iphone";
    return { valid, source };
  }

  const NOTHING = { screenMin: null, avgMin: null, unlocks: null, notifs: null };

  function parse(rawText) {
    // "1,204" → "1204"; keep lines but collapse spaces
    const text = String(rawText || "")
      .replace(/(\d),(\d{3})\b/g, "$1$2")
      .replace(/[ \t]+/g, " ");
    const lower = text.toLowerCase();

    const screenCheck = detectScreen(lower);
    if (!screenCheck.valid) {
      return { ...NOTHING, found: 0, valid: false, source: null };
    }

    const times = findTimes(text);

    // daily average: the first time that comes after the word "average"
    let avgMin = null;
    const avgAt = lower.search(/daily\s+average|average/);
    if (avgAt !== -1) {
      const after = times.find((t) => t.index > avgAt && t.index - avgAt < 80);
      if (after) avgMin = after.minutes;
    }

    // screen time: the first time that isn't the average one
    const screen = times.find((t) => t.minutes !== avgMin || avgMin === null);
    let screenMin = screen ? screen.minutes : null;
    if (screenMin === null && avgMin !== null) screenMin = avgMin;

    let unlocks = null;
    let notifs = null;

    // Android Digital Wellbeing puts both numbers on one line and both
    // labels on the next: "52  284 / Unlocks  Notifications"
    const pair = lower.match(/(\d{1,4})\s+(\d{1,4})\s+(?:unlocks?|pickups?)\s+notifications?/);
    if (pair) {
      unlocks = Number(pair[1]);
      notifs = Number(pair[2]);
    }

    // otherwise: the number just before the word (same line), then just after it
    if (unlocks === null) unlocks = firstNumber(lower, [
      /(\d{1,4})[ \t]*(?:unlocks?|unlocked|pickups?)\b/,
      /(?:unlocks?|pickups?)[^\d]{0,25}(\d{1,4})/,
    ]);
    if (notifs === null) notifs = firstNumber(lower, [
      /(\d{1,4})[ \t]*notifications?\b/,
      /notifications?[^\d]{0,25}(\d{1,4})/,
    ]);

    const result = { screenMin, avgMin, unlocks, notifs };
    result.found = Object.values(result).filter((v) => v !== null).length;
    result.valid = true;
    result.source = screenCheck.source;
    return result;
  }

  // ---------- image → clean black-and-white picture ----------
  // Screenshots have big, thin, light-grey numbers (like "52" unlocks)
  // that the reader skips. Turning the picture into strong black text
  // on white makes them readable.

  async function cleanImage(file) {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / img.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const pic = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = pic.data;

    // 1. grey value of every pixel, plus the darkest and lightest
    const grey = new Uint8Array(px.length / 4);
    let darkest = 255, lightest = 0, total = 0;
    for (let i = 0; i < grey.length; i++) {
      const g = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
      grey[i] = g;
      darkest = Math.min(darkest, g);
      lightest = Math.max(lightest, g);
      total += g;
    }
    // 2. dark-mode screenshot (white text on black)? flip it
    const darkMode = total / grey.length < 128;
    const range = Math.max(1, lightest - darkest);

    // 3. stretch to full contrast, then pure black or pure white
    for (let i = 0; i < grey.length; i++) {
      let g = ((grey[i] - darkest) / range) * 255;
      if (darkMode) g = 255 - g;
      const v = g < 180 ? 0 : 255;
      px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v;
    }
    ctx.putImageData(pic, 0, 0);
    return canvas;
  }

  // ---------- image → text → numbers ----------

  async function read(file, onProgress) {
    const Tesseract = await loadTesseract();
    const worker = await Tesseract.createWorker("eng", 1, {
      logger: (m) => {
        if (m.status === "recognizing text" && typeof onProgress === "function") {
          onProgress(m.progress);
        }
      },
    });
    try {
      // "sparse text" mode: find every bit of text, even big numbers
      // that sit on their own, instead of reading it like a page
      await worker.setParameters({ tessedit_pageseg_mode: "11" });
      const picture = await cleanImage(file).catch(() => file);
      const { data } = await worker.recognize(picture);
      return parse(data.text);
    } finally {
      await worker.terminate();
    }
  }

  window.ScreenSenseOCR = { read, parse };
})();
