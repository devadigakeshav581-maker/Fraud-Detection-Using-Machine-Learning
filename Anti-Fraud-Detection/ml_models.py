import numpy as np
from sklearn.ensemble import IsolationForest, RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.neighbors import LocalOutlierFactor

from config import DEFAULT_CONTAMINATION, NUMERIC_COLS, RANDOM_STATE, TEST_SIZE

SUPERVISED_MODELS = {'random_forest', 'xgboost'}
UNSUPERVISED_MODELS = {'isolation_forest', 'local_outlier_factor'}
ALL_MODELS = SUPERVISED_MODELS | UNSUPERVISED_MODELS


def estimate_contamination(data):
    """Estimate contamination from labeled fraud ratio when available."""
    fraud_ratio = (data['class'] == 1).mean()
    if fraud_ratio > 0 and fraud_ratio < 0.5:
        return max(0.001, min(0.5, float(fraud_ratio)))
    return DEFAULT_CONTAMINATION


def _anomaly_to_fraud(predictions):
    """Map sklearn anomaly labels (-1=outlier, 1=inlier) to fraud binary (1/0)."""
    return (predictions == -1).astype(int)


def _compute_metrics(y_true, y_pred):
    """Compute classification metrics; y_true and y_pred are 0/1 fraud labels."""
    y_true = np.asarray(y_true, dtype=int)
    y_pred = np.asarray(y_pred, dtype=int)

    cm = confusion_matrix(y_true, y_pred, labels=[0, 1])
    tn, fp, fn, tp = cm.ravel()

    metrics = {
        'accuracy': float(round(accuracy_score(y_true, y_pred), 4)),
        'precision': float(round(precision_score(y_true, y_pred, zero_division=0), 4)),
        'recall': float(round(recall_score(y_true, y_pred, zero_division=0), 4)),
        'f1_score': float(round(f1_score(y_true, y_pred, zero_division=0), 4)),
        'confusion_matrix': {
            'true_negative': int(tn),
            'false_positive': int(fp),
            'false_negative': int(fn),
            'true_positive': int(tp),
        },
    }

    if len(np.unique(y_true)) > 1:
        try:
            metrics['roc_auc'] = float(round(roc_auc_score(y_true, y_pred), 4))
        except ValueError:
            metrics['roc_auc'] = None
    else:
        metrics['roc_auc'] = None

    return metrics


def run_unsupervised(data, model_type, contamination=None):
    """Run unsupervised anomaly detection and return results."""
    X = data[NUMERIC_COLS]
    if X.empty:
        raise ValueError('No numerical data available for the model')

    contamination = contamination or estimate_contamination(data)
    y_true = data['class'].astype(int).values

    if model_type == 'isolation_forest':
        model = IsolationForest(contamination=contamination, random_state=RANDOM_STATE)
        model.fit(X)
        predictions = model.predict(X)
        fraud_pred = _anomaly_to_fraud(predictions)
        feature_importance = None
    elif model_type == 'local_outlier_factor':
        model = LocalOutlierFactor(
            n_neighbors=min(20, len(X) - 1),
            contamination=contamination,
            novelty=False,
        )
        predictions = model.fit_predict(X)
        fraud_pred = _anomaly_to_fraud(predictions)
        feature_importance = None
    else:
        raise ValueError(f'Unsupported unsupervised model: {model_type}')

    data = data.copy()
    data['Anomaly'] = predictions
    data['Predicted'] = fraud_pred

    metrics = _compute_metrics(y_true, fraud_pred)

    return {
        'data': data,
        'metrics': metrics,
        'model_type': model_type,
        'model_category': 'unsupervised',
        'contamination': contamination,
        'feature_importance': feature_importance,
        'test_metrics': None,
    }


def run_supervised(data, model_type):
    """Run supervised classification with train/test split."""
    X = data[NUMERIC_COLS]
    y = data['class'].astype(int)

    if len(y.unique()) < 2:
        raise ValueError('Supervised models require both fraud and non-fraud labels in the dataset')

    if len(data) < 10:
        raise ValueError('Dataset too small for supervised training (minimum 10 rows)')

    X_train, X_test, y_train, y_test, idx_train, idx_test = train_test_split(
        X, y, data.index,
        test_size=TEST_SIZE,
        random_state=RANDOM_STATE,
        stratify=y,
    )

    if model_type == 'random_forest':
        model = RandomForestClassifier(
            n_estimators=100,
            random_state=RANDOM_STATE,
            class_weight='balanced',
            n_jobs=-1,
        )
    elif model_type == 'xgboost':
        try:
            from xgboost import XGBClassifier
        except ImportError as exc:
            raise ValueError('XGBoost is not installed. Run: pip install xgboost') from exc

        scale_pos_weight = (y_train == 0).sum() / max((y_train == 1).sum(), 1)
        model = XGBClassifier(
            n_estimators=100,
            random_state=RANDOM_STATE,
            scale_pos_weight=scale_pos_weight,
            eval_metric='logloss',
        )
    else:
        raise ValueError(f'Unsupported supervised model: {model_type}')

    model.fit(X_train, y_train)
    test_pred = model.predict(X_test)
    test_metrics = _compute_metrics(y_test.values, test_pred)

    full_pred = model.predict(X)
    data = data.copy()
    data['Predicted'] = full_pred
    data['Anomaly'] = np.where(full_pred == 1, -1, 1)

    full_metrics = _compute_metrics(y.values, full_pred)

    if hasattr(model, 'feature_importances_'):
        importance = dict(zip(NUMERIC_COLS, model.feature_importances_.tolist()))
        top_features = sorted(importance.items(), key=lambda x: x[1], reverse=True)[:10]
        feature_importance = [
            {'feature': f, 'importance': float(round(v, 4))}
            for f, v in top_features
        ]
    else:
        feature_importance = None

    return {
        'data': data,
        'metrics': full_metrics,
        'model_type': model_type,
        'model_category': 'supervised',
        'contamination': None,
        'feature_importance': feature_importance,
        'test_metrics': test_metrics,
        'train_size': len(X_train),
        'test_size': len(X_test),
    }


def run_detection(data, model_type):
    """Dispatch to supervised or unsupervised detection."""
    if model_type not in ALL_MODELS:
        raise ValueError(f'Unsupported model type: {model_type}')

    if model_type in SUPERVISED_MODELS:
        return run_supervised(data, model_type)
    return run_unsupervised(data, model_type)
