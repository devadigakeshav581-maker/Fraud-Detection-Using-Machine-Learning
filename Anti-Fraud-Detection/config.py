import os

V_COLS = [f'v{i}' for i in range(1, 29)]
ESSENTIAL_COLUMNS = ['class', 'id', 'amount'] + V_COLS
NUMERIC_COLS = ['amount'] + V_COLS

MAX_CONTENT_LENGTH = 10 * 1024 * 1024
DEFAULT_CONTAMINATION = 0.05
TEST_SIZE = 0.2
RANDOM_STATE = 42

SECRET_KEY = os.environ.get('SECRET_KEY', 'dev-secret-change-in-production')
ADMIN_USERNAME = os.environ.get('ADMIN_USERNAME', 'admin')
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', 'admin')
AUTH_ENABLED = os.environ.get('AUTH_ENABLED', 'false').lower() == 'true'
