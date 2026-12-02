# ScreenSense

A web app that turns smartphone habits into a health risk level:
**Low**, **Moderate** or **High**, with the biggest factor and
simple tips.

Built as an NTCC project, Amity Institute of Information
Technology, Amity University Patna.

## Status

- Frontend: done (landing, 3-step check, report)
- Model: trained (`backend/model.pkl`)
- API: FastAPI `/predict` done (`backend/main.py`)
- Next: connect the report page to the API, then deploy on Railway

## Pages

| Page | What it does |
| --- | --- |
| `index.html` | Landing page with a live emoji slider |
| `assess.html` | 3-step check: usage, habits, how you feel |
| `report.html` | Result gauge, top factors and tips |

## How the score works

13 rules add points for screen time, unlocks, notifications,
late-night use, scrolling, sleep, stress, headaches, eye strain,
heart symptoms and low productivity (0 to 134 points).
The cut-offs come from our survey data:

- Low: up to 57
- Moderate: 57 to 74.5
- High: above 74.5

The final version will get the level from an SVM model trained
on 120 real survey responses (see `backend/`; the FastAPI
endpoint is coming next).

## Run it locally

Open the `screensense` folder in VS Code and start
`index.html` with the Live Server extension.

## Train the model

The survey CSV is not in this repo (it has emails). Keep it
on your machine and pass its path:

```bash
cd backend
pip install -r requirements.txt
python train.py "/path/to/Survey_dataset.csv"
```

This prints the accuracy and saves `model.pkl`.

To check the scoring rules (no dataset needed):

```bash
python test_train.py
```

## Run the backend

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload
```

Open http://127.0.0.1:8000 for the website and
http://127.0.0.1:8000/docs to try `/predict`.
Run `python test_api.py` to check the API.

## Tech

- HTML, CSS, JavaScript (no framework)
- 3D emojis: [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (MIT licence)
- Model: scikit-learn SVM (planned: FastAPI + Railway)

> ScreenSense is an awareness tool, not a medical diagnosis.
