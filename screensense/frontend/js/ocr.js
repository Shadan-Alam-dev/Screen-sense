// ocr.js: reads screen time numbers from a screenshot, inside the browser
//
// Uses Tesseract.js (loaded only when someone actually drops an image).
// The image never leaves the device.
//
// ScreenSenseOCR.read(file, onProgress) → Promise<{
//   screenMin, avgMin, unlocks, notifs   (numbers, or null when not found)
//   found                                 (how many of the 4 were found)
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

  function parse(rawText) {
    // "1,204" → "1204"; keep lines but collapse spaces
    const text = String(rawText || "")
      .replace(/(\d),(\d{3})\b/g, "$1$2")
      .replace(/[ \t]+/g, " ");
    const lower = text.toLowerCase();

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

    const unlocks = firstNumber(lower, [
      /(\d{1,4})[ \t]*(?:unlocks?|unlocked|pickups?)\b/,
      /(?:unlocks?|pickups?)[^\d]{0,25}(\d{1,4})/,
    ]);

    const notifs = firstNumber(lower, [
      /(\d{1,4})[ \t]*notifications?\b/,
      /notifications?[^\d]{0,25}(\d{1,4})/,
    ]);

    const result = { screenMin, avgMin, unlocks, notifs };
    result.found = Object.values(result).filter((v) => v !== null).length;
    return result;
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
      const { data } = await worker.recognize(file);
      return parse(data.text);
    } finally {
      await worker.terminate();
    }
  }

  window.ScreenSenseOCR = { read, parse };
})();
