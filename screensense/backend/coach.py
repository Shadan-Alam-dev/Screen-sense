"""
coach.py — "Ask ScreenSense", the AI coach on the report page

The user's question, their 14 answers and their risk result go to
Google Gemini, which writes a short, personal answer.

Safety and cost rules:
  • the API key stays on the server (.env file or Railway Variables)
  • each visitor (IP address) can ask 10 questions per hour
  • the whole site can ask 200 questions per day
  • without a key, /api/coach says so and the page hides the coach
"""

import os
import time
from collections import defaultdict, deque
from pathlib import Path

import httpx

PER_VISITOR_PER_HOUR = 10
SITE_PER_DAY = 200
MAX_QUESTION_CHARS = 300


# ---------- settings ----------

def load_env_file():
    """Read backend/.env (KEY=value lines) without extra packages."""
    env_file = Path(__file__).parent / ".env"
    if not env_file.exists():
        return
    for line in env_file.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"'))


load_env_file()


def api_key():
    return os.environ.get("GEMINI_API_KEY", "").strip()


def model_name():
    return os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()


# ---------- rate limits ----------

_visitor_times = defaultdict(deque)   # ip → times of recent questions
_site_day = {"day": "", "count": 0}


def allowed(visitor):
    """True if this visitor and the whole site still have questions left."""
    now = time.time()
    today = time.strftime("%Y-%m-%d")
    if _site_day["day"] != today:
        _site_day.update(day=today, count=0)
    if _site_day["count"] >= SITE_PER_DAY:
        return False

    times = _visitor_times[visitor]
    while times and now - times[0] > 3600:
        times.popleft()
    if len(times) >= PER_VISITOR_PER_HOUR:
        return False

    times.append(now)
    _site_day["count"] += 1
    return True


# ---------- the prompt ----------

RULES = """You are the ScreenSense coach inside a student-built web app that
estimates smartphone-related health risk. Reply to the user's question
using their own numbers below.

How to answer:
- Be warm, practical and short: at most 120 words.
- Use plain text. For steps, use at most 3 lines that start with "- ".
- Refer to their actual numbers (for example their screen time or unlocks).
- Reply in the same language the user writes in (English, Hindi or Hinglish).
- Only discuss phone habits, sleep, eyes, focus, stress and wellbeing.
  For anything else, say politely that you can only help with phone habits.
- You are not a doctor and must not diagnose. If they mention a racing heart,
  chest pain or any severe symptom, advise them to see a doctor.
- If they mention self-harm or feeling unsafe, tell them kindly to reach out
  to someone they trust or call Tele-MANAS on 14416 (free, India, 24x7)."""

LABELS = {
    "Dark/Bedtime Use": ("Uses phone in bed with lights off", "yes/no"),
    "Sleep Difficulty": ("Trouble falling asleep", "yes/no"),
    "Dry/Watery Eyes": ("Dry or watery eyes", "yes/no"),
    "Cardiovascular": ("Racing heart or chest discomfort", "yes/no"),
    "Anxious/Stressed": ("Often anxious or stressed", "yes/no"),
}
SCROLL = ["rarely", "sometimes", "often", "very often"]
AGE = ["under 13", "13-18", "19-25", "26-40", "41-60"]


def describe(features, chance_high):
    """The user's answers as short readable lines for the prompt."""
    lines = []
    for key, value in features.items():
        if key in LABELS:
            lines.append(f"{LABELS[key][0]}: {'yes' if value else 'no'}")
        elif key == "Scrolling Habit":
            lines.append(f"Scrolls without a reason: {SCROLL[int(value)]}")
        elif key == "Age Group":
            lines.append(f"Age group: {AGE[int(value)]}")
        else:
            lines.append(f"{key}: {value:g}")
    level = "Low" if chance_high < 0.4 else "Moderate" if chance_high <= 0.7 else "High"
    lines.append(f"Model result: {level} risk ({chance_high:.0%} chance of High risk)")
    return "\n".join(lines)


# ---------- calling Gemini ----------

class CoachError(Exception):
    """A problem with a message that is safe to show to the user."""

    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


def call_gemini(prompt):
    url = (f"https://generativelanguage.googleapis.com/v1beta/models/"
           f"{model_name()}:generateContent")
    body = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.6, "maxOutputTokens": 400},
    }
    # httpx brings its own certificates, so HTTPS also works on macOS Python
    response = httpx.post(url, json=body, timeout=20,
                          headers={"x-goog-api-key": api_key()})
    response.raise_for_status()
    parts = response.json()["candidates"][0]["content"]["parts"]
    return "".join(part.get("text", "") for part in parts).strip()


def ask(question, features, chance_high, visitor, send=None):
    question = (question or "").strip()
    if not question:
        raise CoachError(422, "Type a question first.")
    if len(question) > MAX_QUESTION_CHARS:
        raise CoachError(422, f"Keep the question under {MAX_QUESTION_CHARS} characters.")
    if not api_key():
        raise CoachError(503, "The AI coach is not set up on this server.")
    if not allowed(visitor):
        raise CoachError(429, "The coach needs a short break. Try again in a while.")

    prompt = (f"{RULES}\n\nThe user's answers:\n{describe(features, chance_high)}"
              f"\n\nThe user's question:\n{question}")
    try:
        answer = (send or call_gemini)(prompt)
    except httpx.HTTPStatusError as error:
        # the real reason goes to the terminal, a simple one to the user
        print("Gemini error:", error.response.status_code, error.response.text[:300])
        if error.response.status_code == 429:
            raise CoachError(429, "The coach has reached today's free limit. Try again tomorrow.")
        raise CoachError(502, "The coach could not answer right now. Try again.")
    except Exception as error:
        print("Gemini error:", repr(error))
        raise CoachError(502, "The coach could not answer right now. Try again.")
    if not answer:
        raise CoachError(502, "The coach could not answer that. Try asking differently.")
    return answer
