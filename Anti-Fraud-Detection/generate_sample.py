"""Generate a sample CSV dataset for testing and demo purposes."""

import argparse
import numpy as np
import pandas as pd


def generate_sample(n_rows=1000, fraud_ratio=0.05, seed=42, output='sample_transactions.csv'):
    rng = np.random.RandomState(seed)
    n_fraud = max(1, int(n_rows * fraud_ratio))

    data = {
        'Class': np.zeros(n_rows, dtype=int),
        'Id': [f'TXN{i:06d}' for i in range(n_rows)],
        'Amount': rng.exponential(50, n_rows).round(2),
    }

    fraud_idx = rng.choice(n_rows, n_fraud, replace=False)
    data['Class'][fraud_idx] = 1

    for i in range(1, 29):
        col = f'V{i}'
        data[col] = rng.randn(n_rows)
        data[col][fraud_idx] += rng.randn(n_fraud) * 3

    df = pd.DataFrame(data)
    df.to_csv(output, index=False)
    print(f'Generated {n_rows} rows ({n_fraud} fraud) -> {output}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Generate sample fraud detection CSV')
    parser.add_argument('-n', '--rows', type=int, default=1000)
    parser.add_argument('-r', '--fraud-ratio', type=float, default=0.05)
    parser.add_argument('-o', '--output', default='sample_transactions.csv')
    args = parser.parse_args()
    generate_sample(args.rows, args.fraud_ratio, output=args.output)
