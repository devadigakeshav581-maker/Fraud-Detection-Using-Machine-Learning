import pandas as pd

from config import ESSENTIAL_COLUMNS, NUMERIC_COLS


def load_and_preprocess(file_obj):
    """Load CSV and return preprocessed DataFrame or raise ValueError."""
    data = pd.read_csv(file_obj)
    data.columns = [c.lower() for c in data.columns]

    missing_columns = [col for col in ESSENTIAL_COLUMNS if col not in data.columns]
    if missing_columns:
        raise ValueError(f'Missing essential columns: {missing_columns}')

    data.fillna(value={col: 0 for col in ESSENTIAL_COLUMNS}, inplace=True)

    for col in NUMERIC_COLS:
        data[col] = pd.to_numeric(data[col], errors='coerce')
    data['class'] = pd.to_numeric(data['class'], errors='coerce')

    data.dropna(subset=ESSENTIAL_COLUMNS, inplace=True)

    if data.empty:
        raise ValueError('No valid data after preprocessing')

    return data


def compute_dataset_stats(data):
    """Return summary statistics for the dataset."""
    class_summary = data['class'].describe().to_dict()
    id_summary = data['id'].describe().to_dict()
    amount_summary = data['amount'].describe().to_dict()
    class_distribution = {str(k): int(v) for k, v in data['class'].value_counts().to_dict().items()}
    id_unique = int(data['id'].nunique())
    id_pattern = {str(k): int(v) for k, v in data['id'].value_counts().head().to_dict().items()}

    return {
        'class_summary': class_summary,
        'id_summary': id_summary,
        'amount_summary': amount_summary,
        'class_distribution': class_distribution,
        'id_unique': id_unique,
        'id_pattern': id_pattern,
        'labeled_fraud': int((data['class'] == 1).sum()),
        'labeled_legit': int((data['class'] == 0).sum()),
    }


def compute_correlation_data(data):
    """Return formatted correlation matrix and top correlations with class."""
    corr_matrix = data[NUMERIC_COLS].corr()
    labels = corr_matrix.columns.tolist()
    formatted_corr = []
    for i, row_label in enumerate(labels):
        for j, col_label in enumerate(labels):
            formatted_corr.append({
                'x': col_label,
                'y': row_label,
                'v': float(round(corr_matrix.iloc[i, j], 2)),
            })

    corr_subset = data[NUMERIC_COLS + ['class']].dropna()
    class_correlations = corr_subset.corr(numeric_only=True)['class'].drop('class')
    top_10 = class_correlations.abs().nlargest(10)

    formatted_top = [
        {
            'feature': feature,
            'correlation': float(round(class_correlations[feature], 4)),
        }
        for feature in top_10.index
    ]

    return {
        'correlation_matrix': formatted_corr,
        'numeric_labels': labels,
        'top_correlations_with_class': formatted_top,
    }
