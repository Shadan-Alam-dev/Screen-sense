"""
main.py — the ScreenSense backend (FastAPI)

It does three jobs:
  1. POST /api/predict  → takes the 14 model inputs, returns the
                          chance of High risk and the risk level
  2. GET /api/news      → three health headlines (see news.py)
  3. serves the website from the ../frontend folder

Run locally (from the backend folder):
    uvicorn main:app --reload
Then open http://127.0.0.1:8000  (API docs: /docs)
"""

from pathlib import Path

import joblib
import pandas as pd
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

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


def level_for(chance_high):
    if chance_high < LOW_BELOW:
        return "low"
    if chance_high <= HIGH_ABOVE:
        return "moderate"
    return "high"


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
    # one row, same columns and order as training
    row = pd.DataFrame([request.features.model_dump(by_alias=True)])
    row = row[FEATURES]

    chance_high = float(model.predict_proba(row)[0][1])
    level = level_for(chance_high)
    return {
        "probability_high": round(chance_high, 3),
        "level": level,
        "level_name": LEVEL_NAMES[level],
    }


# ---------- the website ----------
# Mounted last, so /api/... routes above are matched first.
# html=True makes "/" open index.html.

if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True),
              name="frontend")
