"""
main.py — the ScreenSense backend (FastAPI)

It does these jobs:
  1. POST /api/predict  → takes the 14 model inputs, returns the
                          chance of High risk and the risk level
  2. POST /api/explain  → "what if": how much each habit change
                          would lower that chance (uses the model)
  3. POST /api/coach    → AI coach answer from Gemini (see coach.py)
     POST /api/plan     → Gemini writes a 7-day plan towards the
                          habits picked on the report's sliders
  4. GET /api/news      → three health headlines (see news.py)
  5. serves the website from the ../frontend folder

Run locally (from the backend folder):
    uvicorn main:app --reload
Then open http://127.0.0.1:8000  (API docs: /docs)
"""

from pathlib import Path

import joblib
import pandas as pd
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

import coach
from news import latest_news

BACKEND_DIR = Path(__file__).parent
FRONTEND_DIR = BACKEND_DIR.parent / "frontend"

# the model gives the chance of being High risk (0 to 1).
# The website turns that chance into three levels:
LOW_BELOW = 0.40    # under 40%  → Low
HIGH_ABOVE = 0.70   # over 70%   → High; in between → Moderate

LEVEL_NAMES = {
    "low": "Low risk",
    "moderate": "Moderate risk",
    "high": "High risk",
}

saved = joblib.load(BACKEND_DIR / "model.pkl")
model = saved["model"]
FEATURES = saved["features"]


# ---------- what the website sends ----------
# Field aliases are the dataset's column names; the frontend sends
# every answer already turned into a number.

class Features(BaseModel):
    screen_time: float = Field(alias="Screen Time (hrs)", ge=0, le=24)
    unlocks: float = Field(alias="Unlocks", ge=0)
    notifications: float = Field(alias="Notifications", ge=0)
    avg_daily_use: float = Field(alias="Avg Daily Use (hrs)", ge=0, le=24)
    bedtime_use: int = Field(alias="Dark/Bedtime Use", ge=0, le=1)
    scrolling_habit: int = Field(alias="Scrolling Habit", ge=0, le=3)
    age_group: int = Field(alias="Age Group", ge=0, le=4)
    sleep_difficulty: int = Field(alias="Sleep Difficulty", ge=0, le=1)
    headaches: float = Field(alias="Headaches/Week", ge=0, le=7)
    dry_eyes: int = Field(alias="Dry/Watery Eyes", ge=0, le=1)
    addiction: float = Field(alias="Addiction (1-10)", ge=1, le=10)
    cardiovascular: int = Field(alias="Cardiovascular", ge=0, le=1)
    anxious: int = Field(alias="Anxious/Stressed", ge=0, le=1)
    productivity: float = Field(alias="Productivity (1-10)", ge=1, le=10)


class PredictRequest(BaseModel):
    features: Features


class CoachRequest(BaseModel):
    question: str
    features: Features


class PlanRequest(BaseModel):
    features: Features   # today's answers
    target: Features     # the same answers with the slider changes


def level_for(chance_high):
    if chance_high < LOW_BELOW:
        return "low"
    if chance_high <= HIGH_ABOVE:
        return "moderate"
    return "high"


def chance_of_high(features_dict):
    """Model's chance (0 to 1) of High risk for one set of answers."""
    row = pd.DataFrame([features_dict])[FEATURES]
    return float(model.predict_proba(row)[0][1])


# Small, realistic changes a person could make. Each one returns the
# changed answers, or None if it doesn't apply to this person.
def less_screen(f):
    if f["Screen Time (hrs)"] <= 1:
        return None
    hours = max(1, f["Screen Time (hrs)"] - 2)
    # the survey's average use is a copy of screen time, so move both
    return {**f, "Screen Time (hrs)": hours,
            "Avg Daily Use (hrs)": min(f["Avg Daily Use (hrs)"], hours)}


def fewer_unlocks(f):
    if f["Unlocks"] < 30:
        return None
    return {**f, "Unlocks": round(f["Unlocks"] / 2)}


def fewer_notifications(f):
    if f["Notifications"] < 30:
        return None
    return {**f, "Notifications": round(f["Notifications"] / 2)}


def no_phone_in_bed(f):
    if not f["Dark/Bedtime Use"]:
        return None
    return {**f, "Dark/Bedtime Use": 0}


def less_scrolling(f):
    if f["Scrolling Habit"] == 0:
        return None
    return {**f, "Scrolling Habit": f["Scrolling Habit"] - 1}


WHAT_IFS = [
    ("screen", "2 hours less screen time a day", less_screen),
    ("unlocks", "Unlock the phone half as often", fewer_unlocks),
    ("notifs", "Turn off half of your notifications", fewer_notifications),
    ("bed", "Keep the phone out of bed at night", no_phone_in_bed),
    ("scroll", "Scroll without a reason one step less", less_scrolling),
]


# ---------- the API ----------

app = FastAPI(title="ScreenSense API")


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/news")
def news():
    return {"items": latest_news()}


@app.post("/api/predict")
def predict(request: PredictRequest):
    chance_high = chance_of_high(request.features.model_dump(by_alias=True))
    level = level_for(chance_high)
    return {
        "probability_high": round(chance_high, 3),
        "level": level,
        "level_name": LEVEL_NAMES[level],
    }


@app.post("/api/explain")
def explain(request: PredictRequest):
    features = request.features.model_dump(by_alias=True)
    now = chance_of_high(features)

    changes = []
    all_together = dict(features)
    for change_id, text, change in WHAT_IFS:
        changed = change(features)
        if changed is None:
            continue
        changes.append({"id": change_id, "change": text,
                        "probability_after": round(chance_of_high(changed), 3)})
        all_together = change(all_together) or all_together

    # biggest drop first
    changes.sort(key=lambda c: c["probability_after"])
    return {
        "probability_now": round(now, 3),
        "changes": changes,
        "all_together": round(chance_of_high(all_together), 3) if changes else round(now, 3),
    }


@app.get("/api/coach")
def coach_status():
    return {"ready": bool(coach.api_key())}


def visitor_of(request):
    # behind Railway's proxy the real visitor IP is in X-Forwarded-For
    forwarded = request.headers.get("x-forwarded-for", "")
    return forwarded.split(",")[0].strip() or request.client.host


@app.post("/api/coach")
def ask_coach(body: CoachRequest, request: Request):
    features = body.features.model_dump(by_alias=True)
    visitor = visitor_of(request)
    try:
        answer = coach.ask(body.question, features, chance_of_high(features), visitor)
    except coach.CoachError as error:
        return JSONResponse(status_code=error.status, content={"error": error.message})
    return {"answer": answer}


@app.post("/api/plan")
def make_plan(body: PlanRequest, request: Request):
    features = body.features.model_dump(by_alias=True)
    target = body.target.model_dump(by_alias=True)
    now, after = chance_of_high(features), chance_of_high(target)
    try:
        days = coach.plan(features, target, now, after, visitor_of(request))
    except coach.CoachError as error:
        return JSONResponse(status_code=error.status, content={"error": error.message})
    return {"days": days, "probability_now": round(now, 3),
            "probability_after": round(after, 3)}


# ---------- the website ----------
# Browsers keep old copies of CSS/JS. "no-cache" makes them check with
# the server each time, so a change shows up on a normal refresh.

@app.middleware("http")
async def always_fresh_files(request, call_next):
    response = await call_next(request)
    if not request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-cache"
    return response


# Mounted last, so /api/... routes above are matched first.
# html=True makes "/" open index.html.

if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True),
              name="frontend")
