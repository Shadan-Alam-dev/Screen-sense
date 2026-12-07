// phone-screens.js: what the 3D phone shows on its screen
//
// Each screen is drawn on a 600 × 1286 canvas, many times a second:
//
//   clock      hero: 7h a day = 106 days a year, the year as dots,
//              and a ScreenSense alert that slides in now and then
//   numbers    step 1: screen time ring, unlocks and notifications,
//              with a line that "reads" the screenshot
//   questions  step 2: one-tap answers getting tapped
//   report     step 3: the risk gauge and the 7-day challenge
//   feed       Android app: a photo feed scrolls, then the alert stops it
//   ready      last section: "Start check"
//
// Every screen has:
//   reset()       start its little animation from the beginning
//   still()       jump to a finished picture (for "reduce motion")
//   draw(ctx, W, H, dt)

const C = {
  text: "#f6f5f1",
  muted: "#8b929c",
  faint: "#2a2f36",
  card: "rgba(255, 255, 255, 0.06)",
  coral: "#e8603c",
  amber: "#e8b04b",
  mint: "#5fb3a8",
  teal: "#0f766e",
};
const DISPLAY = "'Space Grotesk', Inter, sans-serif";
const BODY = "Inter, sans-serif";

export function makeScreens() {
  return {
    clock: clockScreen(),
    numbers: numbersScreen(),
    questions: questionsScreen(),
    report: reportScreen(),
    feed: feedScreen(),
    ready: readyScreen(),
  };
}

// a screen keeps its own clock (t), reset when it comes on
function screen(stillAt, paint) {
  let t = 0;
  return {
    reset() { t = 0; },
    still() { t = stillAt; },
    draw(ctx, W, H, dt) {
      t += dt;
      background(ctx, W, H);
      paint(ctx, W, H, t, dt);
      homeBar(ctx, W, H);
    },
  };
}

// ---------- hero: life clock + alert ----------

const MONTH_LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function clockScreen() {
  const DAYS = 106; // 7 hours a day × 365 ÷ 24
  return screen(6, (ctx, W, H, t) => {
    const days = Math.round(DAYS * easeOut(Math.min(1, t / 1.6)));
    statusBar(ctx, W);

    text(ctx, "Your life clock", 44, 150, `600 26px ${BODY}`, C.mint);
    text(ctx, "7h", 38, 320, `700 168px ${DISPLAY}`, C.text);
    text(ctx, "a day", 252, 320, `500 38px ${BODY}`, C.muted);
    text(ctx, "Your phone takes", 44, 405, `500 34px ${BODY}`, C.muted);
    text(ctx, `${days} days`, 40, 505, `700 96px ${DISPLAY}`, C.coral);
    text(ctx, "of every year.", 44, 555, `500 34px ${BODY}`, C.muted);

    // the year: one dot per day, a row per month
    const left = 92, top = 625, rowGap = 30, cell = (W - left - 36) / 31;
    let day = 0;
    MONTH_LENGTHS.forEach((length, m) => {
      const y = top + m * rowGap;
      text(ctx, MONTH_LETTERS[m], 48, y + 7, `600 19px ${BODY}`, C.muted);
      for (let d = 0; d < length; d++) {
        const edge = day === days - 1;
        dot(ctx, left + d * cell + cell / 2, y, edge ? 6 + Math.sin(t * 5) * 1.6 : 5.2, day < days ? C.coral : C.faint);
        day++;
      }
    });

    const pillY = top + 12 * rowGap + 24;
    ctx.fillStyle = "rgba(232, 96, 60, 0.14)";
    roundRect(ctx, 36, pillY, W - 72, 74, 37);
    ctx.fill();
    center(ctx, "Every day from 1 Jan to 16 Apr", W / 2, pillY + 47, `500 27px ${BODY}`, C.text);
    center(ctx, "Between age 20 and 60, that's", W / 2, pillY + 150, `500 26px ${BODY}`, C.muted);
    center(ctx, "11.6 years", W / 2, pillY + 205, `700 46px ${DISPLAY}`, C.mint);

    // every 9 seconds the alert slides in for a moment
    const phase = t % 9;
    const show = phase < 4.2 ? 0 : phase < 4.6 ? easeOut((phase - 4.2) / 0.4)
      : phase < 7.4 ? 1 : phase < 7.8 ? 1 - easeOut((phase - 7.4) / 0.4) : 0;
    if (show > 0) {
      ctx.fillStyle = `rgba(0, 0, 0, ${0.4 * show})`;
      ctx.fillRect(0, 0, W, H);
      alertCard(ctx, W, -240 + 330 * show, "3h 40m on your phone today", "That's more than you planned.", "Time for a 10-minute break?");
    }
  });
}

// ---------- step 1: your numbers ----------

function numbersScreen() {
  return screen(4, (ctx, W, H, t) => {
    statusBar(ctx, W);
    text(ctx, "Digital Wellbeing", 44, 150, `600 40px ${DISPLAY}`, C.text);
    text(ctx, "Today", 44, 196, `500 26px ${BODY}`, C.muted);

    // screen time ring
    const fill = 0.72 * easeOut(Math.min(1, t / 1.4));
    ctx.lineCap = "round";
    ring(ctx, W / 2, 450, 150, 34, 0, 1, C.faint);
    ring(ctx, W / 2, 450, 150, 34, 0, fill, C.mint);
    center(ctx, "7h 12m", W / 2, 460, `700 68px ${DISPLAY}`, C.text);
    center(ctx, "screen time", W / 2, 505, `500 26px ${BODY}`, C.muted);

    statRow(ctx, W, 700, "Unlocks", "96", C.amber, t > 1.6);
    statRow(ctx, W, 816, "Notifications", "140", C.coral, t > 2.1);

    // a line sweeps down, like the screenshot being read
    const sweep = (t % 3.2) / 3.2;
    if (t < 3.2) {
      const y = 230 + sweep * 700;
      const g = ctx.createLinearGradient(0, y - 60, 0, y);
      g.addColorStop(0, "rgba(95, 179, 168, 0)");
      g.addColorStop(1, "rgba(95, 179, 168, 0.35)");
      ctx.fillStyle = g;
      ctx.fillRect(30, y - 60, W - 60, 60);
      ctx.fillStyle = C.mint;
      ctx.fillRect(30, y, W - 60, 3);
    }

    // result chip
    const done = t > 3.2;
    ctx.fillStyle = done ? "rgba(95, 179, 168, 0.16)" : C.card;
    roundRect(ctx, 44, 980, W - 88, 84, 42);
    ctx.fill();
    center(ctx, done ? "3 numbers found, read in your browser" : "Reading your screenshot…",
      W / 2, 1033, `500 25px ${BODY}`, done ? C.mint : C.muted);
  });
}

function statRow(ctx, W, y, label, value, color, shown) {
  ctx.fillStyle = C.card;
  roundRect(ctx, 44, y, W - 88, 92, 24);
  ctx.fill();
  dot(ctx, 90, y + 46, 12, color);
  text(ctx, label, 124, y + 56, `500 29px ${BODY}`, C.text);
  ctx.font = `700 40px ${DISPLAY}`;
  ctx.fillStyle = shown ? C.text : C.faint;
  ctx.fillText(value, W - 70 - ctx.measureText(value).width, y + 60);
}

// ---------- step 2: one-tap questions ----------

const QUESTIONS = [
  { q: "Hard to fall asleep?", options: ["No", "Yes"], pick: 1 },
  { q: "Scroll without a reason?", options: ["Rarely", "Often", "Very"], pick: 1 },
  { q: "Eyes feel dry or watery?", options: ["No", "Yes"], pick: 1 },
];

function questionsScreen() {
  return screen(5, (ctx, W, H, t) => {
    statusBar(ctx, W);
    const loop = t % 6;
    const answered = QUESTIONS.filter((_, i) => loop > 1 + i * 1.2).length;

    text(ctx, "A few quick taps", 44, 150, `600 40px ${DISPLAY}`, C.text);
    text(ctx, `${4 + answered} of 10 answered`, 44, 196, `500 26px ${BODY}`, C.muted);
    ctx.fillStyle = C.faint;
    roundRect(ctx, 44, 226, W - 88, 10, 5); ctx.fill();
    ctx.fillStyle = C.mint;
    roundRect(ctx, 44, 226, (W - 88) * (4 + answered) / 10, 10, 5); ctx.fill();

    QUESTIONS.forEach((item, i) => {
      const y = 290 + i * 250;
      ctx.fillStyle = C.card;
      roundRect(ctx, 30, y, W - 60, 210, 28);
      ctx.fill();
      text(ctx, item.q, 60, y + 66, `600 31px ${BODY}`, C.text);

      const tapAt = 1 + i * 1.2;
      let x = 60;
      item.options.forEach((option, k) => {
        ctx.font = `600 27px ${BODY}`;
        const w = ctx.measureText(option).width + 56;
        const picked = k === item.pick && loop > tapAt;
        ctx.fillStyle = picked ? C.teal : "rgba(255, 255, 255, 0.08)";
        roundRect(ctx, x, y + 104, w, 70, 35);
        ctx.fill();
        text(ctx, option, x + 28, y + 149, `600 27px ${BODY}`, picked ? "#ffffff" : C.text);

        // a ripple where the finger taps
        const since = loop - tapAt;
        if (k === item.pick && since > 0 && since < 0.5) {
          ctx.strokeStyle = `rgba(95, 179, 168, ${1 - since * 2})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(x + w / 2, y + 139, 20 + since * 90, 0, Math.PI * 2);
          ctx.stroke();
        }
        x += w + 16;
      });
    });
  });
}

// ---------- step 3: the report ----------

function reportScreen() {
  const RISK = 0.62;
  return screen(5, (ctx, W, H, t) => {
    statusBar(ctx, W);
    text(ctx, "Your report", 44, 150, `600 40px ${DISPLAY}`, C.text);
    text(ctx, "Checked today", 44, 196, `500 26px ${BODY}`, C.muted);

    // gauge: Low / Moderate / High
    const cx = W / 2, cy = 500, r = 190;
    ctx.lineCap = "butt";
    arcPart(ctx, cx, cy, r, 0, 0.39, C.mint, 0.35);
    arcPart(ctx, cx, cy, r, 0.41, 0.69, C.amber, 1);
    arcPart(ctx, cx, cy, r, 0.71, 1, C.coral, 0.35);

    // the needle swings to the result with a small bounce
    const swing = t < 0.3 ? 0 : elastic(Math.min(1, (t - 0.3) / 1.4));
    const angle = Math.PI + Math.PI * RISK * swing;
    ctx.strokeStyle = C.text;
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle) * (r - 40), cy + Math.sin(angle) * (r - 40));
    ctx.stroke();
    dot(ctx, cx, cy, 16, C.text);

    center(ctx, "Moderate risk", W / 2, 600, `700 54px ${DISPLAY}`, C.amber);
    center(ctx, `${Math.round(RISK * 100 * Math.min(1, t / 1.7))}% chance of high risk`, W / 2, 648, `500 26px ${BODY}`, C.muted);

    // the 7-day challenge
    const y = 710;
    ctx.fillStyle = C.card;
    roundRect(ctx, 30, y, W - 60, 300, 28);
    ctx.fill();
    text(ctx, "Your 7-day plan", 64, y + 62, `600 25px ${BODY}`, C.mint);
    text(ctx, "Keep the phone out", 64, y + 116, `600 34px ${BODY}`, C.text);
    text(ctx, "of bed at night", 64, y + 158, `600 34px ${BODY}`, C.text);
    const box = (W - 60 - 68 - 6 * 12) / 7;
    for (let d = 0; d < 7; d++) {
      const on = t > 1.9 + d * 0.3;
      ctx.fillStyle = on ? C.teal : "rgba(255, 255, 255, 0.08)";
      roundRect(ctx, 64 + d * (box + 12), y + 200, box, 66, 14);
      ctx.fill();
      center(ctx, String(d + 1), 64 + d * (box + 12) + box / 2, y + 243, `600 26px ${BODY}`, on ? "#fff" : C.muted);
    }
  });
}

// ---------- Android app: a photo feed + the alert ----------
// Looks like a social app is open: story circles at the top, photo
// posts (soft and blurry, no real pictures), likes and the tab bar.
// It scrolls with a little motion blur, slows down, and the alert
// drops in.

const POST_H = 700;
const PHOTOS = [sunsetPhoto, beachPhoto, foodPhoto, cityPhoto];
const NAMES = ["travel.diaries", "riya.eats", "weekend.vibes", "the.city.lens"];
let photoCache = null;

function feedScreen() {
  let scrollPos = 0;

  return screen(5.5, (ctx, W, H, t, dt) => {
    if (!photoCache) photoCache = PHOTOS.map((paint) => blurredPhoto(paint, W - 0, 560));

    const phase = t % 9;
    let speed = 1;
    if (phase > 3.4 && phase < 4.4) speed = 1 - (phase - 3.4);            // slows down
    else if (phase >= 4.4 && phase < 7.8) speed = 0;                       // stopped by the alert
    else if (phase >= 7.8) speed = (phase - 7.8) / 1.2;                    // starts again
    const pxPerSec = 520 * speed;
    scrollPos += pxPerSec * dt;

    // the feed, with motion blur while it moves fast
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 96, W, H - 206);
    ctx.clip();
    if (!window.SS_LITE) ctx.filter = `blur(${Math.min(3, pxPerSec / 180).toFixed(1)}px)`; // phones: no live blur
    const feedTop = 96 + 190 - scrollPos; // stories first, then posts
    stories(ctx, W, feedTop - 190);
    const first = Math.max(0, Math.floor((scrollPos - 190) / POST_H));
    for (let i = first; i < first + 3; i++) {
      photoPost(ctx, W, feedTop + i * POST_H, i);
    }
    ctx.filter = "none";
    ctx.restore();

    // app top bar (full screen: no time or battery, like the real app)
    ctx.fillStyle = "#0b0e11";
    ctx.fillRect(0, 0, W, 96);
    text(ctx, "Feed", 36, 70, `700 40px ${DISPLAY}`, C.text);
    heart(ctx, W - 120, 54, 15, C.text, false);
    ctx.strokeStyle = C.text; ctx.lineWidth = 4;
    roundRect(ctx, W - 72, 36, 38, 34, 10); ctx.stroke();

    // bottom tab bar
    ctx.fillStyle = "#0b0e11";
    ctx.fillRect(0, H - 110, W, 110);
    ctx.fillStyle = C.faint;
    ctx.fillRect(0, H - 110, W, 2);
    [0, 1, 2, 3, 4].forEach((k) => {
      const x = 70 + k * ((W - 140) / 4);
      ctx.strokeStyle = k === 0 ? C.text : C.muted;
      ctx.lineWidth = 4;
      if (k === 4) { ctx.beginPath(); ctx.arc(x, H - 66, 17, 0, Math.PI * 2); ctx.stroke(); }
      else { roundRect(ctx, x - 17, H - 83, 34, 34, k === 2 ? 10 : 8); ctx.stroke(); }
    });

    // the alert
    const show = phase < 4.4 ? 0 : phase < 4.85 ? easeOut((phase - 4.4) / 0.45)
      : phase < 7.3 ? 1 : phase < 7.7 ? 1 - easeOut((phase - 7.3) / 0.4) : 0;
    if (show > 0) {
      ctx.fillStyle = `rgba(0, 0, 0, ${0.5 * show})`;
      ctx.fillRect(0, 0, W, H);
      alertCard(ctx, W, -240 + 270 * show, "30 min on Instagram", "That's 1h 12m today. Close it", "and take a 5-minute break?");
    }
  });
}

// a row of story circles with colourful rings
function stories(ctx, W, y) {
  const ring = ctx.createLinearGradient(0, y, 0, y + 120);
  ring.addColorStop(0, "#f9b84a");
  ring.addColorStop(0.5, "#e8603c");
  ring.addColorStop(1, "#b04a9b");
  for (let k = 0; k < 5; k++) {
    const x = 74 + k * 116;
    ctx.lineWidth = 6;
    ctx.strokeStyle = k === 0 ? C.faint : ring;
    ctx.beginPath(); ctx.arc(x, y + 76, 46, 0, Math.PI * 2); ctx.stroke();
    dot(ctx, x, y + 76, 38, ["#3a4a5c", "#8a5a44", "#2f5c55", "#6b4e7a", "#5c6b3a"][k]);
    ctx.fillStyle = C.faint;
    roundRect(ctx, x - 34, y + 140, 68, 10, 5); ctx.fill();
  }
}

function photoPost(ctx, W, y, i) {
  const k = ((i % 4) + 4) % 4;
  // name row
  dot(ctx, 54, y + 40, 22, ["#e8b04b", "#f29b7f", "#5fb3a8", "#8ea3cf"][k]);
  text(ctx, NAMES[k], 92, y + 50, `600 25px ${BODY}`, C.text);
  for (let d = 0; d < 3; d++) dot(ctx, W - 70 + d * 12, y + 40, 3.5, C.muted);
  // the photo
  ctx.drawImage(photoCache[k], 0, y + 82);
  // actions
  const ay = y + 690 - 30;
  heart(ctx, 52, ay - 2, 17, k === 1 ? "#e8603c" : C.text, k === 1);
  ctx.strokeStyle = C.text; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(126, ay, 16, 0.3, Math.PI * 2 - 0.3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(176, ay - 14); ctx.lineTo(214, ay - 2); ctx.lineTo(176, ay + 12); ctx.closePath(); ctx.stroke();
}

function heart(ctx, x, y, r, color, filled) {
  ctx.beginPath();
  ctx.moveTo(x, y + r);
  ctx.bezierCurveTo(x - r * 2.2, y - r * 0.2, x - r, y - r * 1.6, x, y - r * 0.5);
  ctx.bezierCurveTo(x + r, y - r * 1.6, x + r * 2.2, y - r * 0.2, x, y + r);
  if (filled) { ctx.fillStyle = color; ctx.fill(); }
  else { ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.stroke(); }
}

// photos are drawn once, softly blurred, then reused
function blurredPhoto(paint, w, h) {
  const sharp = document.createElement("canvas");
  sharp.width = w; sharp.height = h;
  paint(sharp.getContext("2d"), w, h);
  const soft = document.createElement("canvas");
  soft.width = w; soft.height = h;
  const c = soft.getContext("2d");
  c.filter = "blur(7px)";
  c.drawImage(sharp, -10, -10, w + 20, h + 20);
  return soft;
}

function sunsetPhoto(c, w, h) {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#3b2f63"); sky.addColorStop(0.45, "#e8603c"); sky.addColorStop(0.7, "#f9b84a"); sky.addColorStop(1, "#2a2230");
  c.fillStyle = sky; c.fillRect(0, 0, w, h);
  c.fillStyle = "#ffe2a8"; c.beginPath(); c.arc(w * 0.62, h * 0.58, 60, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#1d1724";
  c.beginPath(); c.moveTo(0, h * 0.75); c.lineTo(w * 0.3, h * 0.55); c.lineTo(w * 0.55, h * 0.72); c.lineTo(w * 0.8, h * 0.5); c.lineTo(w, h * 0.68); c.lineTo(w, h); c.lineTo(0, h); c.fill();
}

function beachPhoto(c, w, h) {
  const sky = c.createLinearGradient(0, 0, 0, h * 0.5);
  sky.addColorStop(0, "#7fc8e8"); sky.addColorStop(1, "#d9f0f5");
  c.fillStyle = sky; c.fillRect(0, 0, w, h * 0.5);
  const sea = c.createLinearGradient(0, h * 0.5, 0, h * 0.72);
  sea.addColorStop(0, "#1f8fa8"); sea.addColorStop(1, "#5fc4c9");
  c.fillStyle = sea; c.fillRect(0, h * 0.5, w, h * 0.22);
  c.fillStyle = "#f1d9a6"; c.fillRect(0, h * 0.72, w, h * 0.28);
  c.fillStyle = "#e8603c"; c.beginPath(); c.arc(w * 0.3, h * 0.8, 40, Math.PI, 0); c.fill();
}

function foodPhoto(c, w, h) {
  c.fillStyle = "#5a3a2a"; c.fillRect(0, 0, w, h);
  c.fillStyle = "#efe6da"; c.beginPath(); c.arc(w / 2, h / 2, h * 0.4, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#e8b04b"; c.beginPath(); c.arc(w / 2, h / 2, h * 0.3, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#c0392b";
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9;
    c.beginPath(); c.arc(w / 2 + Math.cos(a) * 80, h / 2 + Math.sin(a) * 70, 22, 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = "#3d8b4f";
  for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(w / 2 + Math.cos(k * 1.3) * 40, h / 2 + Math.sin(k * 1.3) * 110 * 0.4, 12, 0, Math.PI * 2); c.fill(); }
}

function cityPhoto(c, w, h) {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#141a33"); sky.addColorStop(1, "#4b3a6b");
  c.fillStyle = sky; c.fillRect(0, 0, w, h);
  for (let k = 0; k < 9; k++) {
    const bw = 50 + (k * 37) % 40, bh = 160 + (k * 83) % 220, x = k * 68;
    c.fillStyle = "#0d1020"; c.fillRect(x, h - bh, bw, bh);
    c.fillStyle = "#f9d27a";
    for (let r = 0; r < bh / 30; r++) for (let q = 0; q < 2; q++) if ((r + q + k) % 3) c.fillRect(x + 10 + q * 20, h - bh + 14 + r * 30, 8, 10);
  }
}

// ---------- last section: ready ----------

function readyScreen() {
  return screen(3, (ctx, W, H, t) => {
    statusBar(ctx, W);
    const grow = easeOut(Math.min(1, t / 1.2));
    ctx.lineCap = "round";
    ring(ctx, W / 2, 470, 110, 34, 0, 1, "#e4e1d8");
    ring(ctx, W / 2, 470, 110, 34, 0, 0.36 * grow, C.teal);
    center(ctx, "ScreenSense", W / 2, 690, `700 52px ${DISPLAY}`, C.text);
    center(ctx, "Your report in 30 seconds", W / 2, 742, `500 28px ${BODY}`, C.muted);

    const pulse = 1 + Math.sin(t * 3) * 0.02;
    const bw = 360 * pulse, bh = 100 * pulse;
    ctx.fillStyle = C.teal;
    roundRect(ctx, W / 2 - bw / 2, 860 - bh / 2 + 50, bw, bh, 28);
    ctx.fill();
    center(ctx, "Start check", W / 2, 922, `600 34px ${BODY}`, "#ffffff");
  });
}

// ---------- shared pieces ----------

function alertCard(ctx, W, y, title, line1, line2) {
  ctx.fillStyle = "rgba(246, 245, 241, 0.97)";
  roundRect(ctx, 26, y, W - 52, 210, 34);
  ctx.fill();
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ring(ctx, 92, y + 72, 26, 9, 0, 1, "#cfe6e2");
  ring(ctx, 92, y + 72, 26, 9, 0, 0.35, C.teal);
  text(ctx, "ScreenSense, now", 140, y + 60, `500 22px ${BODY}`, "#6b7280");
  text(ctx, title, 140, y + 100, `600 30px ${BODY}`, "#15181d");
  text(ctx, line1, 140, y + 146, `400 24px ${BODY}`, "#3f4650");
  text(ctx, line2, 140, y + 178, `400 24px ${BODY}`, "#3f4650");
}

function background(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#12171b");
  g.addColorStop(1, "#0b0e11");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function statusBar(ctx, W) {
  text(ctx, "9:41", 52, 62, `600 28px ${BODY}`, C.text);
  roundRect(ctx, W - 96, 44, 42, 20, 5);
  ctx.fill();
}

function homeBar(ctx, W, H) {
  ctx.fillStyle = "rgba(246, 245, 241, 0.55)";
  roundRect(ctx, W / 2 - 90, H - 34, 180, 8, 4);
  ctx.fill();
}

function text(ctx, str, x, y, font, color) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function center(ctx, str, x, y, font, color) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(str, x - ctx.measureText(str).width / 2, y);
}

function dot(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// ring from `from` to `to` (0..1 of a full circle), starting at 12 o'clock
function ring(ctx, x, y, r, width, from, to, color) {
  if (to <= from) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2 + from * Math.PI * 2, -Math.PI / 2 + to * Math.PI * 2);
  ctx.stroke();
}

// part of the half-circle gauge (0 = left, 1 = right)
function arcPart(ctx, x, y, r, from, to, color, alpha) {
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 36;
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI + from * Math.PI, Math.PI + to * Math.PI);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function easeOut(p) {
  return 1 - Math.pow(1 - p, 3);
}

function elastic(p) {
  if (p === 0 || p === 1) return p;
  return Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * (2 * Math.PI / 3)) + 1;
}
