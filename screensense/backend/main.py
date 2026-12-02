"""
main.py — the ScreenSense backend (FastAPI)

It does two jobs:
  1. POST /predict  → takes the 14 answers, returns the risk level
  2. serves the website (index, assess, report pages + css/js/assets)

Run locally (from the backend folder):
    uvicorn main:app --reload
Then open http://127.0.0.1:8000  (API docs: /docs)
"""

from pathlib import Path

import joblib
import pandas as pd
from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BACKEND_DIR = Path(__file__).parent
WEBSITE_DIR = BACKEND_DIR.parent

# the model gives the chance of being High risk (0 to 1).
# We turn that chance into three levels for the website.
LOW_BELOW = 0.40    # under 40%  → Low
HIGH_FROM = 0.70    # 70% and up → High; in between → Moderate

LEVEL_NAMES = {
    "low": "Low risk",
    "moderate": "Moderate risk",
    "high": "High risk",
}

saved = joblib.load(BACKEND_DIR / "model.pkl")
model = saved["model"]
FEATURES = saved["features"]
AGE_GROUPS = saved["age_groups"]
SCROLL_LEVELS = saved["scroll_levels"]


# ---------- what the website sends ----------
# Field names use the dataset's column names (the website already
# saves answers with these exact keys).

class Answers(BaseModel):
    screen_time: float = Field(alias="Screen Time (hrs)", ge=0, le=24)
    unlocks: float = Field(alias="Unlocks", ge=0)
    notifications: float = Field(alias="Notifications", ge=0)
    avg_daily_use: float = Field(alias="Avg Daily Use (hrs)", ge=0, le=24)
    bedtime_use: int = Field(alias="Dark/Bedtime Use", ge=0, le=1)
    scrolling_habit: str = Field(alias="Scrolling Habit")
    age_group: str = Field(alias="Age Group")
    sleep_difficulty: int = Field(alias="Sleep Difficulty", ge=0, le=1)
    headaches: float = Field(alias="Headaches/Week", ge=0, le=7)
    dry_eyes: int = Field(alias="Dry/Watery Eyes", ge=0, le=1)
    addiction: float = Field(alias="Addiction (1-10)", ge=1, le=10)
    cardiovascular: int = Field(alias="Cardiovascular", ge=0, le=1)
    anxious: int = Field(alias="Anxious/Stressed", ge=0, le=1)
    productivity: float = Field(alias="Productivity (1-10)", ge=1, le=10)


def to_model_row(answers: Answers):
    """Turn the answers into one row the model understands:
    same columns, same order, text turned into numbers."""
    row = answers.model_dump(by_alias=True)
    row["Scrolling Habit"] = SCROLL_LEVELS.get(
        row["Scrolling Habit"].strip().lower(), 0)
    row["Age Group"] = AGE_GROUPS.get(
        row["Age Group"].strip().lower(), 2)  # unknown → 19-25 (most common)
    return pd.DataFrame([row])[FEATURES]


def level_for(chance_high):
    if chance_high < LOW_BELOW:
        return "low"
    if chance_high < HIGH_FROM:
        return "moderate"
    return "high"


# ---------- the API ----------

app = FastAPI(title="ScreenSense API")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/predict")
def predict(answers: Answers):
    row = to_model_row(answers)
    chance_high = float(model.predict_proba(row)[0][1])
    level = level_for(chance_high)
    return {
        "level": level,
        "level_name": LEVEL_NAMES[level],
        "chance_high": round(chance_high, 3),
    }


# ---------- the website ----------

for folder in ("css", "js", "assets"):
    app.mount(f"/{folder}", StaticFiles(directory=WEBSITE_DIR / folder),
              name=folder)


@app.get("/")
def home():
    return FileResponse(WEBSITE_DIR / "index.html")


@app.get("/{page}.html")
def page(page: str):
    if page not in ("index", "assess", "report"):
        return FileResponse(WEBSITE_DIR / "index.html", status_code=404)
    return FileResponse(WEBSITE_DIR / f"{page}.html")
