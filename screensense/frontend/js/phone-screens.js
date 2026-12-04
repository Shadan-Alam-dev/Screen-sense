// phone-screens.js: what the 3D phones show on their screens
//
//   lifeClockScreen() → hero phone: hours a day, days lost, the year as dots
//   feedScreen()      → Android band phone: a feed scrolls, then the
//                       ScreenSense alert slides in and stops it
//
// Each screen has draw(ctx, W, H, time, dt), called every frame.

const COLORS = {
  bg: "#0f1215",
  text: "#f6f5f1",
  muted: "#8b929c",
  faint: "#2a2f36",
  coral: "#e8603c",
  teal: "#5fb3a8",
};
const DISPLAY = "'Space Grotesk', Inter, sans-serif";
const MONTH_LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// ---------- hero: life clock ----------

export function lifeClockScreen() {
  // landing.js sends new numbers when the slider moves
  let state = { hours: 7, hoursLabel: "7h", days: 106, endLabel: "16 Apr", years: "11.6" };
  let shownDays = 0;

  return {
    stillTime: 10,
    set(next) { state = { ...state, ...next }; },

    draw(ctx, W, H, time, dt) {
      // the day count glides to the new number
      shownDays += (state.days - shownDays) * Math.min(1, dt * 5);
      const days = Math.round(shownDays);

      background(ctx, W, H);
      statusBar(ctx, W);

      // label
      ctx.fillStyle = COLORS.teal;
      ctx.font = `600 26px Inter, sans-serif`;
      ctx.fillText("Your life clock", 44, 150);

      // "7h a day"
      ctx.fillStyle = COLORS.text;
      // smaller when the number is long, like "12.5h"
      ctx.font = `700 ${state.hoursLabel.length > 3 ? 132 : 168}px ${DISPLAY}`;
      ctx.fillText(state.hoursLabel, 38, 320);
      const hoursWidth = ctx.measureText(state.hoursLabel).width;
      ctx.fillStyle = COLORS.muted;
      ctx.font = `500 38px Inter, sans-serif`;
      ctx.fillText("a day", 38 + hoursWidth + 16, 320);

      // "takes 106 days of every year"
      ctx.font = `500 34px Inter, sans-serif`;
      ctx.fillText("Your phone takes", 44, 405);
      ctx.fillStyle = COLORS.coral;
      ctx.font = `700 96px ${DISPLAY}`;
      ctx.fillText(`${days} days`, 40, 505);
      ctx.fillStyle = COLORS.muted;
      ctx.font = `500 34px Inter, sans-serif`;
      ctx.fillText("of every year.", 44, 555);

      // the year: one dot per day, a row per month
      const left = 92, top = 625, rowGap = 30, cell = (W - left - 36) / 31;
      let dayIndex = 0;
      MONTH_LENGTHS.forEach((length, m) => {
        const y = top + m * rowGap;
        ctx.fillStyle = COLORS.muted;
        ctx.font = `600 19px Inter, sans-serif`;
        ctx.fillText(MONTH_LETTERS[m], 48, y + 7);
        for (let d = 0; d < length; d++) {
          const on = dayIndex < days;
          const isEdge = dayIndex === days - 1;
          ctx.fillStyle = on ? COLORS.coral : COLORS.faint;
          ctx.beginPath();
          const r = isEdge ? 6 + Math.sin(time * 5) * 1.6 : 5.2;
          ctx.arc(left + d * cell + cell / 2, y, r, 0, Math.PI * 2);
          ctx.fill();
          dayIndex++;
        }
      });

      // "every day from 1 Jan to 16 Apr"
      const pillY = top + 12 * rowGap + 24;
      ctx.fillStyle = "rgba(232, 96, 60, 0.14)";
      roundRect(ctx, 36, pillY, W - 72, 74, 37);
      ctx.fill();
      ctx.fillStyle = COLORS.text;
      ctx.font = `500 27px Inter, sans-serif`;
      center(ctx, `Every day from 1 Jan to ${state.endLabel}`, W / 2, pillY + 47);

      // years between 20 and 60
      ctx.fillStyle = COLORS.muted;
      ctx.font = `500 26px Inter, sans-serif`;
      center(ctx, "Between age 20 and 60, that's", W / 2, pillY + 150);
      ctx.fillStyle = COLORS.teal;
      ctx.font = `700 46px ${DISPLAY}`;
      center(ctx, `${state.years} years`, W / 2, pillY + 205);

      homeBar(ctx, W, H);
    },
  };
}

// ---------- Android band: feed + alert ----------

export function feedScreen() {
  const POST_H = 560;
  const POST_COLORS = [["#2c6e66", "#5fb3a8"], ["#8a4b3c", "#f29b7f"], ["#7a6331", "#e8b04b"], ["#3b4a6b", "#8ea3cf"]];
  const CYCLE = 8; // seconds: scroll, slow down, alert, scroll again
  let scrollPos = 0;

  return {
    stillTime: 5, // a moment with the alert showing

    draw(ctx, W, H, time, dt) {
      const phase = time % CYCLE;

      let speed = 1;
      if (phase > 3.2 && phase < 4) speed = 1 - (phase - 3.2) / 0.8;
      else if (phase >= 4 && phase < 7.3) speed = 0;
      else if (phase >= 7.3) speed = (phase - 7.3) / 0.7;
      scrollPos += 260 * speed * dt;

      background(ctx, W, H);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 150, W, H - 150);
      ctx.clip();
      const first = Math.floor(scrollPos / POST_H);
      for (let i = first; i < first + 4; i++) {
        post(ctx, W, 150 + i * POST_H - scrollPos, POST_COLORS[((i % 4) + 4) % 4]);
      }
      ctx.restore();

      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, W, 150);
      statusBar(ctx, W);
      ctx.fillStyle = COLORS.text;
      ctx.font = `600 36px ${DISPLAY}`;
      ctx.fillText("For you", 40, 128);

      let show = 0;
      if (phase >= 4 && phase < 4.45) show = easeOut((phase - 4) / 0.45);
      else if (phase >= 4.45 && phase < 6.9) show = 1;
      else if (phase >= 6.9 && phase < 7.3) show = 1 - easeOut((phase - 6.9) / 0.4);
      if (show > 0) {
        ctx.fillStyle = `rgba(0, 0, 0, ${0.45 * show})`;
        ctx.fillRect(0, 0, W, H);
        alert(ctx, W, -240 + 330 * show);
      }

      homeBar(ctx, W, H);
    },
  };
}

function post(ctx, W, y, [dark, light]) {
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(70, y + 44, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.faint;
  roundRect(ctx, 108, y + 28, 170, 14, 7); ctx.fill();
  roundRect(ctx, 108, y + 52, 110, 12, 6); ctx.fill();

  const grad = ctx.createLinearGradient(0, y + 90, W, y + 440);
  grad.addColorStop(0, dark);
  grad.addColorStop(1, light);
  ctx.fillStyle = grad;
  roundRect(ctx, 30, y + 90, W - 60, 350, 28);
  ctx.fill();

  ctx.fillStyle = COLORS.faint;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.arc(56 + k * 56, y + 478, 16, 0, Math.PI * 2);
    ctx.fill();
  }
  roundRect(ctx, 40, y + 512, 300, 12, 6); ctx.fill();
}

function alert(ctx, W, y) {
  ctx.fillStyle = "rgba(246, 245, 241, 0.97)";
  roundRect(ctx, 26, y, W - 52, 210, 34);
  ctx.fill();

  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.strokeStyle = "#cfe6e2";
  ctx.beginPath(); ctx.arc(92, y + 72, 26, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "#0f766e";
  ctx.beginPath(); ctx.arc(92, y + 72, 26, -Math.PI / 2, Math.PI * 0.35); ctx.stroke();

  ctx.fillStyle = "#6b7280";
  ctx.font = "500 22px Inter, sans-serif";
  ctx.fillText("ScreenSense, now", 140, y + 60);
  ctx.fillStyle = "#15181d";
  ctx.font = "600 31px Inter, sans-serif";
  ctx.fillText("30 min on Instagram", 140, y + 100);
  ctx.fillStyle = "#3f4650";
  ctx.font = "400 24px Inter, sans-serif";
  ctx.fillText("That's 1h 12m today. Close it", 140, y + 146);
  ctx.fillText("and take a 5-minute break?", 140, y + 178);
}

// ---------- shared pieces ----------

function background(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#12171b");
  g.addColorStop(1, "#0b0e11");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function statusBar(ctx, W) {
  ctx.fillStyle = COLORS.text;
  ctx.font = "600 28px Inter, sans-serif";
  ctx.fillText("9:41", 52, 62);
  roundRect(ctx, W - 96, 44, 42, 20, 5);
  ctx.fill();
}

function homeBar(ctx, W, H) {
  ctx.fillStyle = "rgba(246, 245, 241, 0.55)";
  roundRect(ctx, W / 2 - 90, H - 34, 180, 8, 4);
  ctx.fill();
}

function center(ctx, text, x, y) {
  ctx.fillText(text, x - ctx.measureText(text).width / 2, y);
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

function easeOut(t) {
  return 1 - Math.pow(1 - t, 3);
}
