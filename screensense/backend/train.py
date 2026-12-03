"""
train.py — trains the ScreenSense model and saves it as model.pkl

Same steps as our final notebook (decTree_Svm_survey.ipynb):
  1. clean the survey data
  2. build the Health Risk Score with the 13 rules
  3. label people Low or High risk (Moderate is merged into High)
  4. train an SVM (C=10, gamma=0.01, the GridSearch winner)
  5. save the model so the website's backend can use it

Run:
    python train.py "/path/to/Survey_dataset.csv"

The CSV is never committed (it has emails). .gitignore blocks it.
"""

import sys

import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import (StratifiedKFold, cross_val_score,
                                     train_test_split)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

# the 14 inputs, in the exact order the model expects
FEATURES = [
    "Screen Time (hrs)",
    "Unlocks",
    "Notifications",
    "Dark/Bedtime Use",
    "Scrolling Habit",
    "Age Group",
    "Sleep Difficulty",
    "Headaches/Week",
    "Dry/Watery Eyes",
    "Addiction (1-10)",
    "Cardiovascular",
    "Anxious/Stressed",
    "Productivity (1-10)",
    "Avg Daily Use (hrs)",
]

YES_NO_COLUMNS = [
    "Dark/Bedtime Use",
    "Sleep Difficulty",
    "Dry/Watery Eyes",
    "Cardiovascular",
    "Anxious/Stressed",
]

AGE_GROUPS = {"below 13": 0, "13-18": 1, "19-25": 2, "26-40": 3, "41-60": 4}

# "never" only appears twice in the survey; it means the same as rarely
SCROLL_LEVELS = {
    "never": 0, "rarely": 0, "sometimes": 1, "often": 2, "very often": 3,
}


# ---------- 1. clean ----------

def clean(raw):
    data = raw.copy()
    data.columns = data.columns.str.strip()

    data = data.rename(columns={"Unlock": "Unlocks",
                                "Notification": "Notifications"})
    data = data.drop(columns=["#", "Email"], errors="ignore")

    # the survey didn't ask this separately, so it copies screen time
    if "Avg Daily Use (hrs)" not in data.columns:
        data["Avg Daily Use (hrs)"] = data["Screen Time (hrs)"]

    for column in YES_NO_COLUMNS:
        text = data[column].astype(str).str.strip().str.lower()
        data[column] = text.map({"yes": 1, "no": 0})

    age = data["Age Group"].astype(str).str.strip().str.lower()
    data["Age Group"] = age.map(AGE_GROUPS)

    scroll = data["Scrolling Habit"].astype(str).str.strip().str.lower()
    data["Scrolling Habit"] = scroll.map(SCROLL_LEVELS)

    data = data[FEATURES].apply(pd.to_numeric, errors="coerce")
    return data.fillna(data.median())


# ---------- 2. score ----------

def bands(values, steps):
    """steps = [(minimum, points), ...] from highest to lowest."""
    points = np.zeros(len(values))
    for minimum, value in reversed(steps):
        points = np.where(values >= minimum, value, points)
    return points


def risk_score(data):
    score = np.zeros(len(data))
    score += bands(data["Screen Time (hrs)"], [(8, 25), (6, 18), (4, 10), (2, 4)])
    score += bands(data["Addiction (1-10)"], [(9, 20), (7, 14), (5, 8), (3, 3)])
    score += bands(data["Unlocks"], [(100, 15), (60, 10), (30, 5)])
    score += bands(data["Avg Daily Use (hrs)"], [(6, 10), (4, 6), (2, 2)])
    score += bands(data["Notifications"], [(150, 5), (80, 3), (30, 1)])
    score += data["Dark/Bedtime Use"] * 8
    score += data["Scrolling Habit"] * 2
    score += data["Sleep Difficulty"] * 12
    score += data["Anxious/Stressed"] * 10
    score += bands(data["Headaches/Week"], [(5, 7), (3, 4), (1, 1)])
    score += data["Dry/Watery Eyes"] * 5
    score += data["Cardiovascular"] * 6

    productivity = data["Productivity (1-10)"]
    score += np.where(productivity <= 3, 5,
             np.where(productivity <= 5, 3,
             np.where(productivity <= 7, 1, 0)))
    return pd.Series(score, index=data.index)


# ---------- 3–5. label, train, save ----------

def main(csv_path):
    data = clean(pd.read_csv(csv_path))
    score = risk_score(data)

    low_cut = score.quantile(0.40)
    high_cut = score.quantile(0.75)

    # 1 = High risk (Moderate merged in), 0 = Low risk
    labels = (score > low_cut).astype(int)
    print(f"People: {len(data)}  |  Low: {(labels == 0).sum()}  "
          f"High: {(labels == 1).sum()}")
    print(f"Cut-offs: Low <= {low_cut}, High > {high_cut}")

    model = make_pipeline(
        StandardScaler(),
        # GridSearch over C = 0.1, 1, 10, 100 and gamma = 1, 0.1, 0.01, 0.001
        # picked C=10, gamma=0.01 on the cleaned data (nested CV: 93.3%)
        SVC(kernel="rbf", C=10, gamma=0.01, class_weight="balanced",
            probability=True, random_state=42),
    )

    # shuffled, stratified folds: each fold keeps the Low/High ratio
    folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    cv = cross_val_score(model, data, labels, cv=folds, scoring="accuracy")
    print(f"5-fold CV accuracy: {cv.mean():.3f}")

    x_train, x_test, y_train, y_test = train_test_split(
        data, labels, test_size=0.2, stratify=labels, random_state=42)
    model.fit(x_train, y_train)
    print(f"Test accuracy: {model.score(x_test, y_test):.3f}")

    # the saved model learns from all 120 people
    model.fit(data, labels)
    joblib.dump({
        "model": model,
        "features": FEATURES,
        "age_groups": AGE_GROUPS,
        "scroll_levels": SCROLL_LEVELS,
        "low_cut": float(low_cut),
        "high_cut": float(high_cut),
    }, "model.pkl")
    print("Saved model.pkl")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit('Usage: python train.py "/path/to/Survey_dataset.csv"')
    main(sys.argv[1])
