// score.js: the 13-rule Health Risk Score, shared by the report and Today pages
//
// Same rules as backend/train.py (they built the labels the model learned).
// Used for two things:
//   1. ranking which habits and symptoms add the most to someone's risk
//   2. a fallback estimate when the /api/predict model can't be reached
//
// ScreenSenseScore.assess(features) → { score, max, factors[], fallbackProbability }

(function () {
  // points from a list of [minimum, points], highest first
  const band = (v, steps) => {
    for (const [min, pts] of steps) if (v >= min) return pts;
    return 0;
  };
  const bandBelow = (v, steps) => {
    for (const [max, pts] of steps) if (v <= max) return pts;
    return 0;
  };

  // kind: "habit" = something you do, "symptom" = something you feel
  const RULES = [
    { key: "Screen Time (hrs)", id: "screen", kind: "habit", name: "Daily screen time", max: 25,
      points: (v) => band(v, [[8, 25], [6, 18], [4, 10], [2, 4]]) },
    { key: "Addiction (1-10)", id: "hooked", kind: "habit", name: "Feeling hooked", max: 20,
      points: (v) => band(v, [[9, 20], [7, 14], [5, 8], [3, 3]]) },
    { key: "Unlocks", id: "unlocks", kind: "habit", name: "Frequent unlocks", max: 15,
      points: (v) => band(v, [[100, 15], [60, 10], [30, 5]]) },
    { key: "Avg Daily Use (hrs)", id: "avg", kind: "habit", name: "Average daily use", max: 10,
      points: (v) => band(v, [[6, 10], [4, 6], [2, 2]]) },
    { key: "Notifications", id: "notifs", kind: "habit", name: "Notifications", max: 5,
      points: (v) => band(v, [[150, 5], [80, 3], [30, 1]]) },
    { key: "Dark/Bedtime Use", id: "bed", kind: "habit", name: "Phone in bed with the lights off", max: 8,
      points: (v) => v * 8 },
    { key: "Scrolling Habit", id: "scroll", kind: "habit", name: "Scrolling without a reason", max: 6,
      points: (v) => v * 2 },
    { key: "Sleep Difficulty", id: "sleep", kind: "symptom", name: "Trouble falling asleep", max: 12,
      points: (v) => v * 12 },
    { key: "Anxious/Stressed", id: "stress", kind: "symptom", name: "Feeling anxious or stressed", max: 10,
      points: (v) => v * 10 },
    { key: "Headaches/Week", id: "head", kind: "symptom", name: "Headaches", max: 7,
      points: (v) => band(v, [[5, 7], [3, 4], [1, 1]]) },
    { key: "Dry/Watery Eyes", id: "eyes", kind: "symptom", name: "Eye strain", max: 5,
      points: (v) => v * 5 },
    { key: "Cardiovascular", id: "heart", kind: "symptom", name: "Racing heart or chest discomfort", max: 6,
      points: (v) => v * 6 },
    { key: "Productivity (1-10)", id: "prod", kind: "symptom", name: "Low productivity", max: 5,
      points: (v) => bandBelow(v, [[3, 5], [5, 3], [7, 1]]) },
  ];

  const MAX = RULES.reduce((s, r) => s + r.max, 0); // 134

  // In training, people scoring above 57 (the 40th percentile) were labelled High.
  // The fallback turns the distance from that line into a 0–1 estimate.
  const HIGH_LINE = 57;
  const SPREAD = 15;

  function assess(features) {
    const factors = RULES.map((r) => {
      const points = r.points(Number(features[r.key]) || 0);
      return { ...r, points, share: points / r.max };
    });
    const score = factors.reduce((s, f) => s + f.points, 0);
    const fallbackProbability = 1 / (1 + Math.exp(-(score - HIGH_LINE) / SPREAD));
    factors.sort((a, b) => b.points - a.points || b.share - a.share);
    return { score, max: MAX, factors, fallbackProbability };
  }

  // Low < 40%, Moderate 40–70%, High > 70%
  function levelFor(p) {
    if (p > 0.7) return { id: "high", name: "High risk" };
    if (p >= 0.4) return { id: "moderate", name: "Moderate risk" };
    return { id: "low", name: "Low risk" };
  }

  window.ScreenSenseScore = { assess, levelFor, RULES, MAX };
})();
