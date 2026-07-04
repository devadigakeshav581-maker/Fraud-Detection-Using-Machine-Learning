import logging

from flask import Blueprint, jsonify, redirect, render_template, request, url_for
from flask_login import login_user, logout_user

from auth import auth_required, authenticate
from ml_models import ALL_MODELS, run_detection
from preprocessing import compute_correlation_data, compute_dataset_stats, load_and_preprocess

main_bp = Blueprint('main', __name__)
auth_bp = Blueprint('auth', __name__)


@main_bp.route('/')
def index():
    return render_template('index.html')


@main_bp.route('/upload', methods=['POST'])
@auth_required
def upload_file():
    if 'file' not in request.files:
        return jsonify({'error': 'No file uploaded'}), 400

    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400

    model_type = request.form.get('model_type', 'isolation_forest')
    if model_type not in ALL_MODELS:
        return jsonify({'error': f'Unsupported model type: {model_type}'}), 400

    try:
        data = load_and_preprocess(file)
        stats = compute_dataset_stats(data)
        result = run_detection(data, model_type)
        corr = compute_correlation_data(data)

        processed = result['data']
        fraud_data = processed[processed['Predicted'] == 1]
        non_fraud_data = processed[processed['Predicted'] == 0]

        response = {
            'y_true': processed['class'].tolist(),
            'y_prob': processed['prob'].tolist() if 'prob' in processed.columns else [],
            'all_ids': processed['id'].tolist(),
            'detected_fraud': len(fraud_data),
            'detected_legit': len(non_fraud_data),
            'fraudulent': len(fraud_data),
            'non_fraudulent': len(non_fraud_data),
            'fraud_ids': fraud_data['id'].tolist()[:100],
            'fraud_ids_total': len(fraud_data),
            'model_type': model_type,
            'model_category': result['model_category'],
            'contamination': result['contamination'],
            'metrics': result['metrics'],
            'test_metrics': result.get('test_metrics'),
            'train_size': result.get('train_size'),
            'test_size': result.get('test_size'),
            'feature_importance': result.get('feature_importance'),
            'fraudulent_csv': fraud_data.to_csv(index=False),
            'non_fraudulent_csv': non_fraud_data.to_csv(index=False),
            **stats,
            **corr,
        }
        return jsonify(response)

    except ValueError as e:
        logging.getLogger(__name__).error(str(e))
        return jsonify({'error': str(e)}), 400
    except Exception as e:
        logging.getLogger(__name__).exception('Upload processing failed')
        return jsonify({'error': f'Processing failed: {e}'}), 500


@auth_bp.route('/login', methods=['GET', 'POST'])
def login():
    from flask import current_app
    if not current_app.config.get('AUTH_ENABLED'):
        return redirect(url_for('main.index'))

    if request.method == 'POST':
        username = request.form.get('username', '')
        password = request.form.get('password', '')
        user = authenticate(username, password)
        if user:
            login_user(user)
            next_page = request.args.get('next') or url_for('main.index')
            return redirect(next_page)
        return render_template('login.html', error='Invalid credentials'), 401

    return render_template('login.html')


@auth_bp.route('/logout')
def logout():
    logout_user()
    return redirect(url_for('main.index'))
