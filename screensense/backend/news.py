"""
news.py — health news for the Today page ("Reality check")

Reads Google News RSS for three topics, keeps one headline per
topic (trusted sources first) and remembers the result for 12 hours,
so the internet is called at most twice a day.

If anything fails, it returns an empty list. The Today page then
shows its own Google News search links instead.
"""

import time
import urllib.parse
import urllib.request
from email.utils import parsedate_to_datetime
from xml.etree import ElementTree

TOPICS = [
    ("sleep", "smartphone use sleep study"),
    ("mind", "social media screen time mental health"),
    ("eyes", "digital eye strain screen time"),
]

# preferred sources; others are used only if none of these appear
TRUSTED = [
    "The Hindu", "BBC", "NDTV", "The Indian Express", "Hindustan Times",
    "The Times of India", "Reuters", "World Health Organization",
    "ScienceDaily", "Medical Xpress", "The Guardian", "CNN",
]

CACHE_SECONDS = 12 * 60 * 60
_cache = {"time": 0.0, "items": []}


def rss_url(query):
    params = urllib.parse.urlencode(
        {"q": query, "hl": "en-IN", "gl": "IN", "ceid": "IN:en"})
    return f"https://news.google.com/rss/search?{params}"


def read_feed(xml_text):
    """Turn RSS text into a list of {title, url, source, published}."""
    root = ElementTree.fromstring(xml_text)
    stories = []
    for item in root.iter("item"):
        source = (item.findtext("source") or "").strip()
        title = (item.findtext("title") or "").strip()
        # Google adds " - Source" at the end of each title
        if source and title.endswith(" - " + source):
            title = title[: -len(" - " + source)]
        published = ""
        if item.findtext("pubDate"):
            published = parsedate_to_datetime(item.findtext("pubDate")).isoformat()
        stories.append({
            "title": title,
            "url": (item.findtext("link") or "").strip(),
            "source": source,
            "published": published,
        })
    return stories


def pick_story(stories):
    """First story from a trusted source, else the first story."""
    for story in stories:
        if story["source"] in TRUSTED:
            return story
    return stories[0] if stories else None


def fetch_text(url):
    request = urllib.request.Request(url, headers={"User-Agent": "ScreenSense"})
    with urllib.request.urlopen(request, timeout=5) as response:
        return response.read().decode("utf-8")


def latest_news(fetch=fetch_text):
    if time.time() - _cache["time"] < CACHE_SECONDS and _cache["items"]:
        return _cache["items"]

    items = []
    for topic, query in TOPICS:
        try:
            story = pick_story(read_feed(fetch(rss_url(query))))
        except Exception:
            story = None  # one topic failing should not break the rest
        if story:
            items.append({**story, "topic": topic})

    if items:
        _cache.update(time=time.time(), items=items)
    return items
