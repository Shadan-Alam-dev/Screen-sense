# ScreenSense

A website that reads your phone habits, predicts your health
risk with machine learning (**Low**, **Moderate** or **High**),
shows what is driving it, and helps you win back screen time.

NTCC Minor Project, Amity Institute of Information Technology,
Amity University Patna.

> ScreenSense is an awareness tool, not a medical diagnosis.

## Status

- Frontend: 5 pages done (`frontend/`)
- Model: tuned SVM trained (`backend/model.pkl`)
- API: `/api/predict` and `/api/news` done (`backend/main.py`)
- Next: deploy on Railway, Android app for automatic usage data

## Folder layout

```
screensense/
├── frontend/   the website (HTML, CSS, JavaScript)
├── backend/    FastAPI server, model training and tests
└── old-ui/     first prototype with emoji sliders (kept for reference)
```

## Run it locally

One command starts the API and the website together:

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload
```

Open http://127.0.0.1:8000 for the website and
http://127.0.0.1:8000/docs to try the API.

## Frontend (`frontend/`)

Plain HTML, CSS and JavaScript. No build step, no framework.

| Page | File | What it does |
| --- | --- | --- |
| Landing | `index.html` | Hero, interactive Life Clock, how it works, app alerts band |
| Check | `check.html` | Screenshot drop zone (OCR in the browser with Tesseract.js), 4 number boxes, 10 one-tap questions; sends the 14 inputs to `/api/predict` |
| Report | `report.html` | Risk gauge, Life Clock, Body Map, 7-day challenge, 3 fixes, Download PDF, Share story card |
| Today | `today.html` | Body Battery, today's numbers, challenge streak, 7-day chart, news from `/api/news` |
| App alerts | `alerts.html` | Preview of the Android app's settings; the APK button turns on when `downloads/screensense.apk` exists |

Shared files: `css/base.css`, `js/common.js`, `js/ocr.js`,
`js/score.js` (13 rules, used to rank habits and as a fallback
when the API is down) and `js/store.js` (daily logs).

Saved in the browser only (no login, no database):

| Key | Where | What |
| --- | --- | --- |
| `screensense-input` | sessionStorage | the 14 inputs from the last check |
| `screensense-result` | sessionStorage | the `/api/predict` response |
| `screensense-last-report` | localStorage | last report |
| `screensense-challenge` | localStorage | 7-day challenge and days kept |
| `screensense-days` | localStorage | daily logs |
| `screensense-draft` | localStorage | unfinished check answers |
| `screensense-alert-prefs` | localStorage | App alerts preview choices |

Screenshots are read in the browser and never uploaded.

## Backend (`backend/`)

| File | What it does |
| --- | --- |
| `main.py` | FastAPI app: `/api/predict`, `/api/news`, serves `frontend/` |
| `news.py` | Google News headlines for sleep, mind and eyes, cached 12 hours |
| `train.py` | Cleans the survey, builds the score, trains and saves the SVM |
| `test_train.py` | Checks the 13 scoring rules |
| `test_api.py` | Checks the API, news and website routes |

### API

`POST /api/predict`

```json
{ "features": { "Screen Time (hrs)": 6.5, "Unlocks": 85, "...": "14 inputs" } }
```

returns

```json
{ "probability_high": 0.83, "level": "high", "level_name": "High risk" }
```

Levels: Low under 40%, Moderate 40 to 70%, High over 70%.
A missing or out-of-range input returns HTTP 422.

`GET /api/news` returns
`{ "items": [ { "title", "url", "source", "published", "topic" } ] }`
with `topic` one of `sleep`, `mind`, `eyes`. If the news can't be
fetched, `items` is empty and the Today page links to Google News.

## How the score and model work

13 rules add points for screen time, addiction, unlocks, sleep,
stress, average use, bedtime use, headaches, scrolling, heart
symptoms, eye strain, notifications and low productivity
(0 to 134 points). Survey responses scoring up to 57 (40th
percentile) are labelled Low, the rest High.

An SVM (RBF kernel, C = 10, gamma = 0.01) trained on 120 real
survey responses learns this label: 94.2% accuracy in
stratified 5-fold cross-validation, 93.3% in nested
cross-validation.

## Train the model

The survey CSV is not in this repo (it has emails). Keep it on
your machine and pass its path:

```bash
cd backend
python train.py "/path/to/Survey_dataset.csv"
```

## Run the tests

```bash
cd backend
python test_train.py
python test_api.py
```

## Tech

- Frontend: HTML, CSS, JavaScript, Tesseract.js
- Backend: Python, FastAPI, Pydantic, Uvicorn
- ML: scikit-learn, pandas, NumPy, joblib
- Old prototype emojis: [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (MIT licence)
