# Anti-Fraud Detection Dashboard

A full-featured web application for detecting credit card fraud using machine learning. Upload CSV transaction data, run multiple detection models, and explore rich visualizations with ground-truth evaluation metrics.

## Features

- **4 ML Models**
  - *Unsupervised:* Isolation Forest, Local Outlier Factor
  - *Supervised:* Random Forest, XGBoost (80/20 train/test split)
- **Evaluation Metrics:** Accuracy, Precision, Recall, F1, ROC AUC, confusion matrix
- **Visualizations:** Pie chart, bar charts, correlation heatmap, feature importance
- **Data Export:** Download detected fraud/legit transactions as CSV
- **Optional Authentication:** Flask-Login (disabled by default)
- **Docker & CI:** Production-ready container and GitHub Actions pipeline

## Quick Start

```bash
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
python app.py
```

Open [http://127.0.0.1:5000](http://127.0.0.1:5000)

## Generate Sample Data

```bash
python generate_sample.py -n 1000 -o sample_transactions.csv
```

## Docker

```bash
docker compose up --build
```

## Project Structure

```
Anti-Fraud-Detection/
├── app.py                  # Flask application entry point
├── config.py               # Configuration constants
├── preprocessing.py        # CSV loading and data stats
├── ml_models.py            # ML model training and evaluation
├── auth.py                 # Optional authentication
├── routes.py               # API routes and blueprints
├── generate_sample.py      # Sample dataset generator
├── requirements.txt        # Python dependencies
├── Dockerfile
├── docker-compose.yml
├── templates/
│   ├── index.html
│   └── login.html
├── static/
│   ├── css/styles.css
│   └── js/script.js
└── tests/
    └── test_app.py
```

## CSV Format

Expects columns matching the [Kaggle Credit Card Fraud](https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud) dataset:

| Column | Description |
|--------|-------------|
| `Class` | Ground truth: 0 = legit, 1 = fraud |
| `Id` | Transaction identifier |
| `Amount` | Transaction amount |
| `V1`–`V28` | PCA-transformed features |

Column names are case-insensitive.

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `FLASK_DEBUG` | `false` | Enable Flask debug mode |
| `PORT` | `5000` | Server port |
| `AUTH_ENABLED` | `false` | Require login for uploads |
| `ADMIN_USERNAME` | `admin` | Login username |
| `ADMIN_PASSWORD` | `admin` | Login password |
| `SECRET_KEY` | (dev default) | Flask session secret |

## Running Tests

```bash
pytest tests/ -v
```

## License

MIT License — see [LICENSE](LICENSE).
