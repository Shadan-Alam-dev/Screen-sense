"""
test_api.py — checks the /predict endpoint and the website routes

Run:  python test_api.py
"""

from fastapi.testclient import TestClient

from main import app

client = TestClient(app)

CALM = {
    "Screen Time (hrs)": 1, "Unlocks": 15, "Notifications": 20,
    "Avg Daily Use (hrs)": 1, "Dark/Bedtime Use": 0,
    "Scrolling Habit": "Rarely", "Age Group": "19-25",
    "Sleep Difficulty": 0, "Headaches/Week": 0, "Dry/Watery Eyes": 0,
    "Addiction (1-10)": 2, "Cardiovascular": 0, "Anxious/Stressed": 0,
    "Productivity (1-10)": 9,
}

HEAVY = {
    **CALM,
    "Screen Time (hrs)": 10, "Unlocks": 150, "Notifications": 300,
    "Avg Daily Use (hrs)": 10, "Dark/Bedtime Use": 1,
    "Scrolling Habit": "Very Often", "Sleep Difficulty": 1,
    "Headaches/Week": 5, "Dry/Watery Eyes": 1, "Addiction (1-10)": 10,
    "Anxious/Stressed": 1, "Productivity (1-10)": 2,
}


def test_calm_person_is_low():
    result = client.post("/predict", json=CALM).json()
    assert result["level"] == "low", result


def test_heavy_user_is_high():
    result = client.post("/predict", json=HEAVY).json()
    assert result["level"] == "high", result


def test_missing_answer_is_rejected():
    answers = dict(CALM)
    del answers["Unlocks"]
    assert client.post("/predict", json=answers).status_code == 422


def test_out_of_range_is_rejected():
    answers = {**CALM, "Addiction (1-10)": 50}
    assert client.post("/predict", json=answers).status_code == 422


def test_pages_are_served():
    for path in ("/", "/assess.html", "/report.html", "/css/styles.css"):
        assert client.get(path).status_code == 200, path


def test_backend_files_are_not_served():
    assert client.get("/backend/model.pkl").status_code == 404


if __name__ == "__main__":
    tests = [f for name, f in dict(globals()).items()
             if name.startswith("test_")]
    for test in tests:
        test()
        print("passed:", test.__name__)
    print(f"All {len(tests)} checks passed")
