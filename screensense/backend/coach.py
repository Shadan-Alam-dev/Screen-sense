"""
coach.py — the AI coach on the report page (Google Gemini)

Two jobs:
  1. ask()  → answers the user's question, using their 14 answers
              and their risk result
  2. plan() → writes a 7-day plan that takes the user from today's
              habits to the habits they picked on the "Try a fix"
              sliders (the ML model already scored both)

Safety and cost rules:
  • the API key stays on the server (.env file or Railway Variables)
  • each visitor (IP address) can ask 20 questions per hour
  • the whole site can ask 200 questions per day
  • without a key, /api/coach says so and the page hides the coach
"""

import os
import time
from collections import defaultdict, deque
from pathlib import Path

import httpx

PER_VISITOR_PER_HOUR = 20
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


# if our model is busy or missing, this one is tried instead
BACKUP_MODEL = "gemini-flash-lite-latest"


def ask_model(model, prompt, max_words_tokens):
    """One request to one Gemini model. Returns its text ('' if none)."""
    url = (f"https://generativelanguage.googleapis.com/v1beta/models/"
           f"{model}:generateContent")
    body = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        # newer Gemini models "think" before they write, and the thinking
        # uses the same token budget. With a small budget the thinking
        # can use it all and the answer comes back empty, so we leave
        # extra room. (The prompt itself keeps the answer short.)
        "generationConfig": {"temperature": 0.6,
                             "maxOutputTokens": max_words_tokens + 2000},
    }
    # httpx brings its own certificates, so HTTPS also works on macOS
    response = httpx.post(url, json=body, timeout=15,
                          headers={"x-goog-api-key": api_key()})
    response.raise_for_status()

    # read the text safely: a reply can come back without any text
    candidate = (response.json().get("candidates") or [{}])[0]
    parts = candidate.get("content", {}).get("parts", [])
    text = "".join(part.get("text", "") for part in parts
                   if not part.get("thought")).strip()
    if not text:
        print("Gemini gave no text. finishReason:", candidate.get("finishReason"))
    return text


def call_gemini(prompt, max_words_tokens=400):
    """Ask our model; if it is busy, ask it once more, then the backup.

    The three tries take at most about 47 seconds, and the page waits
    60 seconds, so the page never gives up before the server does.
    """
    tries = [model_name(), model_name(), BACKUP_MODEL]
    for number, model in enumerate(tries, start=1):
        try:
            text = ask_model(model, prompt, max_words_tokens)
            if text or number == len(tries):
                return text
        except (httpx.TimeoutException, httpx.HTTPStatusError) as error:
            code = getattr(getattr(error, "response", None), "status_code", None)
            # 400/401/403: the key or the request is wrong; 429: out of quota.
            # Trying again won't help, so stop now.
            if code in (400, 401, 403, 429) or number == len(tries):
                raise
            print(f"Gemini ({model}) failed with {code or 'timeout'}, trying again")
        time.sleep(1)
    return ""


def send_prompt(prompt, send=None, max_tokens=400):
    """Send a prompt to Gemini; turn any failure into a CoachError."""
    try:
        answer = (send or call_gemini)(prompt, max_tokens)
    except httpx.HTTPStatusError as error:
        # the real reason goes to the terminal, a simple one to the user
        print("Gemini error:", error.response.status_code, error.response.text[:300])
        if error.response.status_code == 429:
            raise CoachError(429, "The coach has reached today's free limit. Try again tomorrow.")
        raise CoachError(502, "Dr. Sense could not answer right now.")
    except Exception as error:
        print("Gemini error:", repr(error))
        raise CoachError(502, "Dr. Sense could not answer right now.")
    if not answer:
        raise CoachError(502, "The coach could not answer that. Try asking differently.")
    return answer


def check_can_ask(visitor):
    if not api_key():
        raise CoachError(503, "The AI coach is not set up on this server.")
    if not allowed(visitor):
        raise CoachError(429, "The coach needs a short break. Try again in a while.")


def ask(question, features, chance_high, visitor, send=None):
    question = (question or "").strip()
    if not question:
        raise CoachError(422, "Type a question first.")
    if len(question) > MAX_QUESTION_CHARS:
        raise CoachError(422, f"Keep the question under {MAX_QUESTION_CHARS} characters.")
    check_can_ask(visitor)

    prompt = (f"{RULES}\n\nThe user's answers:\n{describe(features, chance_high)}"
              f"\n\nThe user's question:\n{question}")
    return send_prompt(prompt, send)


# ---------- the 7-day plan ----------

PLAN_RULES = """You are the ScreenSense coach inside a student-built web app that
estimates smartphone-related health risk. Write a 7-day plan that moves
this user, step by step, from their habits today to the target habits.

Format, exactly 7 lines and nothing else:
Day 1: <one small, concrete action, at most 14 words>
Day 2: ...
...
Day 7: ...

Rules:
- Start easy and build up; by Day 7 they should be living the target.
- Use their real numbers (for example "from 90 unlocks to 45").
- Plain text, no bold, no intro, no closing line.
- You are not a doctor. If they report a racing heart or chest
  discomfort, Day 1 must be: book a check-up with a doctor."""

# habits the sliders can change: (column, how to say it)
PLAN_HABITS = [
    ("Screen Time (hrs)", "Screen time (hours a day)"),
    ("Unlocks", "Unlocks a day"),
    ("Notifications", "Notifications a day"),
    ("Dark/Bedtime Use", "Phone in bed with lights off"),
]


def describe_target(features, target):
    """What the user wants to change, e.g. 'Unlocks a day: 90 -> 45'."""
    lines = []
    for key, label in PLAN_HABITS:
        before, after = features[key], target[key]
        if key == "Dark/Bedtime Use":
            before, after = ("yes" if before else "no"), ("yes" if after else "no")
        else:
            before, after = f"{before:g}", f"{after:g}"
        if before != after:
            lines.append(f"{label}: {before} -> {after}")
    if not lines:
        return "No target picked. Choose the 1 or 2 changes that would help them most."
    return "\n".join(lines)


def read_days(text):
    """The 'Day N: ...' lines from Gemini's answer, in order."""
    days = {}
    for line in text.replace("**", "").splitlines():
        line = line.strip().lstrip("-*• ")
        if line.lower().startswith("day "):
            number, _, action = line[4:].partition(":")
            if number.strip().isdigit() and action.strip():
                days[int(number)] = action.strip()
    return [days[n] for n in range(1, 8) if n in days]


def plan(features, target, chance_now, chance_after, visitor, send=None):
    check_can_ask(visitor)
    prompt = (f"{PLAN_RULES}\n\nThe user's answers today:\n"
              f"{describe(features, chance_now)}"
              f"\n\nTarget habits:\n{describe_target(features, target)}"
              f"\nWith the target habits the model's chance of High risk is "
              f"{chance_after:.0%} (today {chance_now:.0%}).")
    days = read_days(send_prompt(prompt, send, max_tokens=700))
    if len(days) < 7:
        raise CoachError(502, "The coach could not write the plan. Try again.")
    return days
