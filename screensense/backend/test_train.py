"""
test_train.py — quick checks that the scoring rules are right

Run:  python test_train.py
No dataset needed; it builds a few made-up people.
"""

import pandas as pd

from train import FEATURES, risk_score


def person(**answers):
    """One made-up person: everything at the calmest value,
    then override whatever is passed in."""
    calm = {
        "Screen Time (hrs)": 1, "Unlocks": 10, "Notifications": 10,
        "Dark/Bedtime Use": 0, "Scrolling Habit": 0, "Age Group": 2,
        "Sleep Difficulty": 0, "Headaches/Week": 0, "Dry/Watery Eyes": 0,
        "Addiction (1-10)": 1, "Cardiovascular": 0, "Anxious/Stressed": 0,
        "Productivity (1-10)": 9, "Avg Daily Use (hrs)": 1,
    }
    calm.update(answers)
    return pd.DataFrame([calm])[FEATURES]


def test_calm_person_scores_zero():
    assert risk_score(person()).iloc[0] == 0


def test_worst_person_scores_134():
    worst = person(**{
        "Screen Time (hrs)": 12, "Unlocks": 150, "Notifications": 300,
        "Dark/Bedtime Use": 1, "Scrolling Habit": 3,
        "Sleep Difficulty": 1, "Headaches/Week": 7, "Dry/Watery Eyes": 1,
        "Addiction (1-10)": 10, "Cardiovascular": 1, "Anxious/Stressed": 1,
        "Productivity (1-10)": 1, "Avg Daily Use (hrs)": 12,
    })
    assert risk_score(worst).iloc[0] == 134


def test_sleep_and_anxiety_points():
    assert risk_score(person(**{"Sleep Difficulty": 1})).iloc[0] == 12
    assert risk_score(person(**{"Anxious/Stressed": 1})).iloc[0] == 10


def test_screen_time_bands():
    points = [risk_score(person(**{"Screen Time (hrs)": h})).iloc[0]
              for h in (1, 2, 4, 6, 8)]
    assert points == [0, 4, 10, 18, 25]


def test_low_productivity_adds_points():
    points = [risk_score(person(**{"Productivity (1-10)": p})).iloc[0]
              for p in (9, 7, 5, 3)]
    assert points == [0, 1, 3, 5]


def test_unlock_bands():
    points = [risk_score(person(**{"Unlocks": u})).iloc[0]
              for u in (10, 30, 60, 100)]
    assert points == [0, 5, 10, 15]


def test_notification_bands():
    points = [risk_score(person(**{"Notifications": n})).iloc[0]
              for n in (10, 30, 80, 150)]
    assert points == [0, 1, 3, 5]


if __name__ == "__main__":
    tests = [f for name, f in dict(globals()).items()
             if name.startswith("test_")]
    for test in tests:
        test()
        print("passed:", test.__name__)
    print(f"All {len(tests)} checks passed")
