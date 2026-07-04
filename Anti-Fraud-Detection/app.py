import logging
import os

from flask import Flask, jsonify

from auth import init_auth
from config import MAX_CONTENT_LENGTH
from routes import auth_bp, main_bp

logging.basicConfig(level=logging.INFO)


def create_app():
    app = Flask(__name__)
    app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'dev-secret-change-in-production')
    app.config['MAX_CONTENT_LENGTH'] = MAX_CONTENT_LENGTH

    init_auth(app)
    app.register_blueprint(main_bp)
    app.register_blueprint(auth_bp)

    @app.errorhandler(413)
    def request_entity_too_large(error):
        return jsonify({'error': 'File is too large. Maximum size allowed is 10MB.'}), 413

    return app


app = create_app()

if __name__ == '__main__':
    debug = os.environ.get('FLASK_DEBUG', 'false').lower() == 'true'
    port = int(os.environ.get('PORT', 5000))
    app.run(debug=debug, host='0.0.0.0', port=port)
