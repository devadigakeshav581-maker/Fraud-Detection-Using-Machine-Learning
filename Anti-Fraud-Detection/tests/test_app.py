import io
import numpy as np
import pandas as pd
import pytest

from config import ESSENTIAL_COLUMNS, NUMERIC_COLS
from ml_models import run_detection
from preprocessing import compute_dataset_stats, load_and_preprocess


def make_sample_dataframe(n_rows=200, fraud_ratio=0.05, seed=42):
    """Generate synthetic credit-card-like data for testing."""
    rng = np.random.RandomState(seed)
    n_fraud = max(1, int(n_rows * fraud_ratio))

    data = {}
    data['class'] = np.zeros(n_rows, dtype=int)
    fraud_idx = rng.choice(n_rows, n_fraud, replace=False)
    data['class'][fraud_idx] = 1

    data['id'] = [f'TXN{i:06d}' for i in range(n_rows)]
    data['amount'] = rng.exponential(50, n_rows).round(2)

    for i in range(1, 29):
        col = f'v{i}'
        data[col] = rng.randn(n_rows)
        data[col][fraud_idx] += rng.randn(n_fraud) * 3

    return pd.DataFrame(data)


def dataframe_to_csv_bytes(df):
    return io.BytesIO(df.to_csv(index=False).encode('utf-8'))


@pytest.fixture
def sample_df():
    return make_sample_dataframe()


@pytest.fixture
def sample_csv():
    df = make_sample_dataframe()
    return dataframe_to_csv_bytes(df)


class TestPreprocessing:
    def test_load_and_preprocess_valid(self, sample_csv):
        df = load_and_preprocess(sample_csv)
        assert len(df) == 200
        for col in ESSENTIAL_COLUMNS:
            assert col in df.columns

    def test_missing_columns_raises(self):
        df = pd.DataFrame({'class': [0, 1], 'amount': [10, 20]})
        buf = io.BytesIO(df.to_csv(index=False).encode())
        with pytest.raises(ValueError, match='Missing essential columns'):
            load_and_preprocess(buf)

    def test_compute_dataset_stats(self, sample_df):
        stats = compute_dataset_stats(sample_df)
        assert 'class_distribution' in stats
        assert stats['labeled_fraud'] > 0
        assert stats['id_unique'] == 200


class TestModels:
    @pytest.mark.parametrize('model_type', [
        'isolation_forest',
        'local_outlier_factor',
        'random_forest',
    ])
    def test_run_detection(self, sample_df, model_type):
        result = run_detection(sample_df, model_type)
        assert 'data' in result
        assert 'metrics' in result
        assert result['metrics']['f1_score'] >= 0
        assert len(result['data']) == len(sample_df)

    def test_unsupported_model_raises(self, sample_df):
        with pytest.raises(ValueError, match='Unsupported model type'):
            run_detection(sample_df, 'invalid_model')

    def test_supervised_requires_both_classes(self):
        df = make_sample_dataframe(n_rows=50, fraud_ratio=0)
        df['class'] = 0
        with pytest.raises(ValueError, match='both fraud and non-fraud'):
            run_detection(df, 'random_forest')

    def test_isolation_forest_detects_some_fraud(self, sample_df):
        result = run_detection(sample_df, 'isolation_forest')
        assert result['data']['Predicted'].sum() > 0


class TestAPI:
    @pytest.fixture
    def client(self):
        from app import create_app
        app = create_app()
        app.config['TESTING'] = True
        return app.test_client()

    def test_index_page(self, client):
        response = client.get('/')
        assert response.status_code == 200
        assert b'Anti-Fraud Detection' in response.data

    def test_upload_no_file(self, client):
        response = client.post('/upload')
        assert response.status_code == 400
        assert b'No file uploaded' in response.data

    def test_upload_valid_csv(self, client, sample_csv):
        sample_csv.seek(0)
        response = client.post(
            '/upload',
            data={'file': (sample_csv, 'test.csv'), 'model_type': 'isolation_forest'},
            content_type='multipart/form-data',
        )
        assert response.status_code == 200
        data = response.get_json()
        assert 'fraudulent' in data
        assert 'metrics' in data
        assert 'top_correlations_with_class' in data

    def test_upload_invalid_model(self, client, sample_csv):
        sample_csv.seek(0)
        response = client.post(
            '/upload',
            data={'file': (sample_csv, 'test.csv'), 'model_type': 'bad_model'},
            content_type='multipart/form-data',
        )
        assert response.status_code == 400

    def test_upload_missing_columns(self, client):
        df = pd.DataFrame({'class': [0], 'amount': [10]})
        buf = dataframe_to_csv_bytes(df)
        response = client.post(
            '/upload',
            data={'file': (buf, 'bad.csv'), 'model_type': 'isolation_forest'},
            content_type='multipart/form-data',
        )
        assert response.status_code == 400
