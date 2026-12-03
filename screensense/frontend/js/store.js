// store.js: small helpers for what ScreenSense keeps in this browser
// (there is no login, so daily logs and the challenge live in localStorage)

(function () {
  const LOGS_KEY = "screensense-days";
  const CHALLENGE_KEY = "screensense-challenge";
  const LAST_KEY = "screensense-last-report";

  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  };

  // local calendar date as YYYY-MM-DD (never toISOString: that's UTC)
  function dateKey(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function fromKey(key) {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  function addDays(key, n) {
    const d = fromKey(key);
    d.setDate(d.getDate() + n);
    return dateKey(d);
  }
  function daysBetween(a, b) {
    return Math.round((fromKey(b) - fromKey(a)) / 86400000);
  }

  const getLogs = () => read(LOGS_KEY, {});
  function saveLog(key, log) {
    const logs = getLogs();
    logs[key] = { ...logs[key], ...log };
    write(LOGS_KEY, logs);
    return logs;
  }

  const getChallenge = () => read(CHALLENGE_KEY, null);
  const saveChallenge = (c) => write(CHALLENGE_KEY, c);
  const getLastReport = () => read(LAST_KEY, null);

  function fmtTime(min) {
    if (min === null || min === undefined) return "–";
    const h = Math.floor(min / 60);
    const m = Math.round(min % 60);
    if (!h) return `${m}m`;
    return m ? `${h}h ${m}m` : `${h}h`;
  }

  window.ScreenSenseStore = {
    dateKey, fromKey, addDays, daysBetween,
    getLogs, saveLog, getChallenge, saveChallenge, getLastReport, fmtTime,
  };
})();
