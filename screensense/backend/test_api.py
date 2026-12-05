"""
test_api.py — checks /api/predict and that the website is served

Run:  python test_api.py
"""

from fastapi.testclient import TestClient

import coach
import news
from main import app

client = TestClient(app)

# numbers exactly as the frontend sends them
CALM = {
    "Screen Time (hrs)": 1, "Unlocks": 15, "Notifications": 20,
    "Avg Daily Use (hrs)": 1, "Dark/Bedtime Use": 0,
    "Scrolling Habit": 0, "Age Group": 2,
    "Sleep Difficulty": 0, "Headaches/Week": 0, "Dry/Watery Eyes": 0,
    "Addiction (1-10)": 2, "Cardiovascular": 0, "Anxious/Stressed": 0,
    "Productivity (1-10)": 9,
}

HEAVY = {
    **CALM,
    "Screen Time (hrs)": 10, "Unlocks": 150, "Notifications": 300,
    "Avg Daily Use (hrs)": 10, "Dark/Bedtime Use": 1,
    "Scrolling Habit": 3, "Sleep Difficulty": 1,
    "Headaches/Week": 5, "Dry/Watery Eyes": 1, "Addiction (1-10)": 10,
    "Anxious/Stressed": 1, "Productivity (1-10)": 2,
}


# a typical heavy-ish user: high risk, but habits can still change it
MIDDLE = {
    **CALM,
    "Screen Time (hrs)": 6.5, "Avg Daily Use (hrs)": 6.5, "Unlocks": 85,
    "Notifications": 140, "Dark/Bedtime Use": 1, "Scrolling Habit": 2,
    "Addiction (1-10)": 6, "Dry/Watery Eyes": 1, "Productivity (1-10)": 6,
}


def predict(features):
    return client.post("/api/predict", json={"features": features})


def test_calm_person_is_low():
    result = predict(CALM).json()
    assert result["level"] == "low", result
    assert result["probability_high"] < 0.4


def test_heavy_user_is_high():
    result = predict(HEAVY).json()
    assert result["level"] == "high", result
    assert result["probability_high"] > 0.7


def test_missing_answer_is_rejected():
    features = dict(CALM)
    del features["Unlocks"]
    assert predict(features).status_code == 422


def test_out_of_range_is_rejected():
    assert predict({**CALM, "Addiction (1-10)": 50}).status_code == 422


def test_health_check():
    assert client.get("/api/health").json() == {"status": "ok"}


SAMPLE_RSS = """<rss><channel>
<item><title>Phones in bed hurt sleep - Some Blog</title><link>https://a.example</link>
<pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate><source>Some Blog</source></item>
<item><title>Study links night scrolling to poor sleep - BBC</title><link>https://b.example</link>
<pubDate>Wed, 02 Dec 2026 10:00:00 GMT</pubDate><source>BBC</source></item>
</channel></rss>"""


def test_news_prefers_trusted_source():
    news._cache.update(time=0, items=[])
    items = news.latest_news(fetch=lambda url: SAMPLE_RSS)
    assert len(items) == 3
    assert items[0]["source"] == "BBC"
    assert items[0]["title"] == "Study links night scrolling to poor sleep"
    assert {i["topic"] for i in items} == {"sleep", "mind", "eyes"}


def test_news_failure_returns_empty_list():
    news._cache.update(time=0, items=[])
    def broken(url):
        raise OSError("no internet")
    assert news.latest_news(fetch=broken) == []


def test_explain_shows_which_habit_helps_most():
    result = client.post("/api/explain", json={"features": MIDDLE}).json()
    assert result["probability_now"] > 0.7
    assert len(result["changes"]) == 5
    drops = [c["probability_after"] for c in result["changes"]]
    assert drops == sorted(drops)              # biggest drop first
    assert result["all_together"] < result["probability_now"]


def test_explain_calm_person_has_nothing_to_change():
    result = client.post("/api/explain", json={"features": CALM}).json()
    assert result["changes"] == []


def test_coach_without_key_says_not_set_up():
    saved = coach.os.environ.pop("GEMINI_API_KEY", None)
    try:
        reply = client.post("/api/coach", json={"question": "Hi", "features": HEAVY})
        assert reply.status_code == 503
        assert client.get("/api/coach").json() == {"ready": False}
    finally:
        if saved:
            coach.os.environ["GEMINI_API_KEY"] = saved


def test_coach_answers_and_uses_the_users_numbers():
    coach.os.environ["GEMINI_API_KEY"] = "test-key"
    seen = {}
    def fake_gemini(prompt, max_tokens=400):
        seen["prompt"] = prompt
        return "Try charging your phone outside the bedroom."
    answer = coach.ask("How do I sleep better?", HEAVY, 0.9, "1.2.3.4", send=fake_gemini)
    assert "bedroom" in answer
    assert "Screen Time (hrs): 10" in seen["prompt"]
    assert "High risk" in seen["prompt"]


def test_coach_rate_limit_per_visitor():
    coach.os.environ["GEMINI_API_KEY"] = "test-key"
    answers = []
    for _ in range(coach.PER_VISITOR_PER_HOUR + 1):
        try:
            answers.append(coach.ask("hi", CALM, 0.1, "9.9.9.9", send=lambda p, t=400: "ok"))
        except coach.CoachError as error:
            answers.append(error.status)
    assert answers[-1] == 429
    assert answers.count("ok") == coach.PER_VISITOR_PER_HOUR


def test_plan_has_7_days_and_mentions_the_target():
    coach.os.environ["GEMINI_API_KEY"] = "test-key"
    seen = {}
    def fake_gemini(prompt, max_tokens=400):
        seen["prompt"] = prompt
        return "\n".join(f"Day {n}: small step {n}" for n in range(1, 8))
    target = {**HEAVY, "Unlocks": 75, "Dark/Bedtime Use": 0}
    days = coach.plan(HEAVY, target, 0.9, 0.5, "5.6.7.8", send=fake_gemini)
    assert days == [f"small step {n}" for n in range(1, 8)]
    assert "Unlocks a day: 150 -> 75" in seen["prompt"]
    assert "Phone in bed with lights off: yes -> no" in seen["prompt"]


def test_website_is_served():
    for path in ("/", "/check.html", "/report.html", "/css/base.css"):
        assert client.get(path).status_code == 200, path


if __name__ == "__main__":
    tests = [f for name, f in dict(globals()).items()
             if name.startswith("test_")]
    for test in tests:
        test()
        print("passed:", test.__name__)
    print(f"All {len(tests)} checks passed")
